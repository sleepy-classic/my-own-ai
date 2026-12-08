const { session } = require('./_lib');

function logins(name) {
  return String(process.env[name] || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const s = session(req);
  if (!s || !s.t) {
    res.statusCode = 200;
    res.end(JSON.stringify({ signedIn: false, tier: 'free', owner: false, enforced: true }));
    return;
  }

  try {
    const r = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${s.t}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'classic-entitlement',
      },
    });
    if (!r.ok) throw new Error(`GitHub ${r.status}`);
    const me = await r.json();
    const login = String(me.login || '').toLowerCase();
    const owners = logins('OWNER_LOGIN');
    const pros = logins('PRO_LOGINS');
    const owner = owners.includes(login);
    const tier = owner ? 'owner' : pros.includes(login) ? 'pro' : 'free';
    res.statusCode = 200;
    res.end(JSON.stringify({ signedIn: true, login, tier, owner, enforced: true }));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ signedIn: false, tier: 'free', owner: false, enforced: false, error: e.message }));
  }
};
