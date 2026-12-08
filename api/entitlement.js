const { session } = require('./_lib');
const license = require('./license');

function logins(name) {
  return String(process.env[name] || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const lic = license.read(req);

  const s = session(req);
  if (!s || !s.t) {
    res.statusCode = 200;
    res.end(JSON.stringify({
      signedIn: false,
      tier: lic ? 'pro' : 'free',
      owner: false,
      enforced: true,
      licence: lic || null,
    }));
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
    const allowed = pros.includes(login);
    const paid = !!lic;
    const tier = owner ? 'owner' : allowed || paid ? 'pro' : 'free';
    res.statusCode = 200;
    res.end(JSON.stringify({
      signedIn: true,
      login,
      tier,
      owner,
      paid,
      licence: lic || null,
      enforced: true,
    }));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({
      signedIn: false,
      tier: lic ? 'pro' : 'free',
      owner: false,
      enforced: false,
      licence: lic || null,
      error: e.message,
    }));
  }
};
