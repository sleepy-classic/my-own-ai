'use strict';

const crypto = require('node:crypto');

const SUPABASE_URL = 'https://lwxtgbleoysggleccprd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
const CODE_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 30;

// Short-lived process memory only. Codes are one-time, expire quickly, and are
// never placed in URLs or application logs. A restart safely invalidates them.
const pending = new Map();
const attempts = new Map();

const ALLOWED_ORIGINS = new Set([
  'https://sleepy-classic.github.io',
  'https://classic-ai-wzjy.onrender.com'
]);

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (!origin) return true;
  if (!ALLOWED_ORIGINS.has(origin)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  return true;
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

function purge(now) {
  for (const [code, entry] of pending) {
    if (entry.expiresAt <= now) pending.delete(code);
  }
  for (const [ip, entry] of attempts) {
    if (now - entry.startedAt > RATE_WINDOW_MS) attempts.delete(ip);
  }
}

function allowed(req, now) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket.remoteAddress || 'unknown';
  let entry = attempts.get(ip);
  if (!entry || now - entry.startedAt > RATE_WINDOW_MS) {
    entry = { startedAt: now, count: 0 };
    attempts.set(ip, entry);
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT;
}

module.exports = async function handoff(req, res) {
  if (!applyCors(req, res)) return json(res, 403, { error: 'This origin is not allowed to use device pairing.' });
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Cache-Control', 'no-store');
    return res.end();
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });

  const now = Date.now();
  purge(now);
  if (!allowed(req, now)) return json(res, 429, { error: 'Too many device connection attempts. Try again in a few minutes.' });

  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  if (body.action === 'create') {
    const accessToken = typeof body.access_token === 'string' ? body.access_token : '';
    const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token : '';
    if (accessToken.length < 40 || accessToken.length > 12000 || refreshToken.length < 20 || refreshToken.length > 4000) {
      return json(res, 400, { error: 'The current account session is incomplete. Sign in again and retry.' });
    }

    try {
      // Validate that the browser really holds a current Supabase session
      // before a pairing code is allowed to represent it.
      const verified = await fetch(SUPABASE_URL + '/auth/v1/user', {
        method: 'GET',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + accessToken
        }
      });
      if (!verified.ok) return json(res, 401, { error: 'Your browser session could not be verified. Sign in again.' });
      const account = await verified.json();
      if (!account || !account.id) return json(res, 401, { error: 'Your browser session could not be verified.' });

      // Validate and rotate the refresh token too; an access token must not be
      // paired with an unrelated refresh token supplied in the same request.
      const rotatedResponse = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      const rotated = await rotatedResponse.json().catch(() => ({}));
      if (!rotatedResponse.ok || !rotated.access_token || !rotated.refresh_token || !rotated.user || rotated.user.id !== account.id) {
        return json(res, 401, { error: 'The current account session could not be safely connected. Sign in again and retry.' });
      }

      // Keep at most one active pairing code per account. Creating a replacement
      // rotates the refresh token, so an older pending code must not survive.
      for (const [oldCode, oldEntry] of pending) {
        if (oldEntry.user_id === account.id) pending.delete(oldCode);
      }

      let code = '';
      do { code = crypto.randomBytes(8).toString('hex').toUpperCase(); }
      while (pending.has(code));

      pending.set(code, {
        access_token: rotated.access_token,
        refresh_token: rotated.refresh_token,
        user_id: account.id,
        expiresAt: now + CODE_TTL_MS
      });
      return json(res, 200, {
        code: code,
        expires_in: Math.floor(CODE_TTL_MS / 1000),
        browser_session: { access_token: rotated.access_token, refresh_token: rotated.refresh_token }
      });
    } catch (error) {
      return json(res, 503, { error: 'The account service is temporarily unavailable. Try again.' });
    }
  }

  if (body.action === 'redeem') {
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!/^[A-F0-9]{16}$/.test(code)) return json(res, 400, { error: 'Enter the complete 16-character code.' });
    const entry = pending.get(code);
    if (!entry) return json(res, 404, { error: 'That code is invalid, already used, or has expired. Create a fresh code on the signed-in device.' });

    // Delete before returning credentials so a repeated request cannot reuse it.
    pending.delete(code);
    if (entry.expiresAt <= now) return json(res, 410, { error: 'That code has expired. Create a fresh one.' });
    return json(res, 200, {
      access_token: entry.access_token,
      refresh_token: entry.refresh_token
    });
  }

  return json(res, 400, { error: 'Unsupported device handoff action.' });
};
