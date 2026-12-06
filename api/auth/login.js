const crypto = require('crypto');
const { setCookie, base } = require('../_lib');

// Step 1: send the person to GitHub to sign in.
module.exports = (req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  setCookie(res, 'myai_state', state, 600);
  const q = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID || '',
    redirect_uri: base(req) + '/api/auth/callback',
    state,
  });
  res.statusCode = 302;
  res.setHeader('Location', 'https://github.com/login/oauth/authorize?' + q.toString());
  res.end();
};
