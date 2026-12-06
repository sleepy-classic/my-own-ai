const { COOKIE, setCookie } = require('../_lib');

// Disconnect: forget the token on this browser.
// (To fully revoke, the person can also remove the app at github.com/settings/installations.)
module.exports = (req, res) => {
  setCookie(res, COOKIE, '', 0);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end('{"ok":true}');
};
