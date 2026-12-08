const crypto = require('crypto');
const { seal, setCookie, cookies } = require('./_lib');

const COOKIE = 'myai_pro';

function secret() {
  const s = process.env.LICENSE_SECRET || process.env.SESSION_SECRET || '';
  return s.length >= 16 ? s : null;
}

function sign(payload) {
  const k = secret();
  if (!k) return null;
  return crypto.createHmac('sha256', k).update(payload).digest('base64url').slice(0, 32);
}

function giftValid(code) {
  const m = /^PRO-([A-Za-z0-9]{6,24})-([A-Za-z0-9_-]{32})$/.exec(String(code || '').trim());
  if (!m) return null;
  const expect = sign('gift:' + m[1]);
  if (!expect || expect !== m[2]) return null;
  return { kind: 'gift', id: m[1] };
}

async function stripePaid(sessionId) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { ok: false, error: 'Stripe is not configured on this server' };
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
    headers: { Authorization: 'Bearer ' + key },
  });
  if (!r.ok) return { ok: false, error: 'Stripe rejected the session lookup (' + r.status + ')' };
  const j = await r.json();
  if (j.payment_status !== 'paid') return { ok: false, error: 'That checkout has not been paid' };
  return { ok: true, kind: 'purchase', id: j.id };
}

function read(req) {
  const raw = cookies(req)[COOKIE];
  if (!raw) return null;
  try {
    const body = Buffer.from(raw, 'base64url').toString('utf8');
    const cut = body.lastIndexOf('.');
    if (cut < 0) return null;
    const payload = body.slice(0, cut);
    if (sign(payload) !== body.slice(cut + 1)) return null;
    const data = JSON.parse(payload);
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function grant(res, kind, id, days) {
  const exp = Date.now() + days * 86400000;
  const payload = JSON.stringify({ kind, id, exp });
  const s = sign(payload);
  if (!s) return false;
  setCookie(res, COOKIE, Buffer.from(payload + '.' + s, 'utf8').toString('base64url'), days * 86400);
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const cur = read(req);
    res.statusCode = 200;
    res.end(JSON.stringify({ pro: !!cur, licence: cur || null, stripe: !!process.env.STRIPE_SECRET_KEY }));
    return;
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Use GET or POST' }));
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};

  if (!secret()) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'LICENSE_SECRET is not set on this server' }));
    return;
  }

  if (body.code) {
    const g = giftValid(body.code);
    if (!g) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'That licence code is not valid' }));
      return;
    }
    if (!grant(res, g.kind, g.id, 3650)) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'Could not issue the licence' }));
      return;
    }
    res.statusCode = 200;
    res.end(JSON.stringify({ pro: true, kind: 'gift' }));
    return;
  }

  if (body.session_id) {
    const check = await stripePaid(body.session_id);
    if (!check.ok) {
      res.statusCode = 402;
      res.end(JSON.stringify({ error: check.error }));
      return;
    }
    if (!grant(res, 'purchase', check.id, 400)) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'Could not issue the licence' }));
      return;
    }
    res.statusCode = 200;
    res.end(JSON.stringify({ pro: true, kind: 'purchase' }));
    return;
  }

  res.statusCode = 400;
  res.end(JSON.stringify({ error: 'Send a licence code or a Stripe session id' }));
};

module.exports.sign = sign;
module.exports.read = read;
module.exports.giftValid = giftValid;
module.exports.mint = function (id) {
  const s = sign('gift:' + id);
  return s ? 'PRO-' + id + '-' + s : null;
};
