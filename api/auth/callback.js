const { COOKIE, cookies, setCookie, seal, base } = require('../_lib');

// Step 2: GitHub sends the person back here with a one-time code.
// We swap it for a token (this needs the client secret, so it must run on the server)
// and store the token in an encrypted, HttpOnly cookie.
module.exports = async (req, res) => {
  const fail = (msg) => {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain');
    res.end(msg);
  };
  try {
    const url = new URL(req.url, base(req));
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state || state !== cookies(req).myai_state) return fail('Login failed (bad state). Go back and try again.');
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: base(req) + '/api/auth/callback',
      }),
    });
    const j = await r.json();
    if (!j.access_token) return fail('Login failed: ' + (j.error_description || j.error || 'no token'));
    const ttl = Math.min(j.expires_in || 28800, 28800);
    setCookie(res, COOKIE, seal({ t: j.access_token, exp: Date.now() + ttl * 1000 }), ttl);
    setCookie(res, 'myai_state', '', 0);
    res.statusCode = 302;
    res.setHeader('Location', '/?github=connected');
    res.end();
  } catch (e) {
    fail('Login failed: ' + e.message);
  }
};
