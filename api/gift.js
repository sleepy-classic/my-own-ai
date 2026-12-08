const { session } = require('./_lib');
const license = require('./license');

function owners() {
  return String(process.env.OWNER_LOGIN || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const s = session(req);
  if (!s || !s.t) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'Sign in with GitHub first' }));
    return;
  }

  let login = '';
  try {
    const r = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${s.t}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'classic-owner',
      },
    });
    if (!r.ok) throw new Error('GitHub ' + r.status);
    const me = await r.json();
    login = String(me.login || '').toLowerCase();
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'Could not verify the account: ' + e.message }));
    return;
  }

  const list = owners();
  if (!list.length) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'OWNER_LOGIN is not set on this server, so nobody is the owner' }));
    return;
  }
  if (list.indexOf(login) < 0) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Only the owner can create gift codes' }));
    return;
  }

  if (!process.env.LICENSE_SECRET && !process.env.SESSION_SECRET) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'LICENSE_SECRET is not set on this server' }));
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};
  const id = String(body.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24) || Math.random().toString(36).slice(2, 10);
  const code = license.mint(id);
  if (!code) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Could not create the code' }));
    return;
  }
  res.statusCode = 200;
  res.end(JSON.stringify({ code, owner: login }));
};
