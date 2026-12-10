/* The old copy must never come back.
   The owner's phone showed the chat screen with old styles after a deploy: the
   stylesheets were still cached under a stamp that did not change. These tests
   check that every shipped stylesheet and script carries the build version,
   that the service worker cache is named after that version, and that an old
   cache is thrown away. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const version = JSON.parse(read('version.json')).version;
const suffix = '?v=' + version;

/* Every src="..." and href="..." value in a file. */
function attributeUrls(text) {
  const out = [];
  for (const name of ['src="', 'href="']) {
    let from = 0;
    while (true) {
      const at = text.indexOf(name, from);
      if (at < 0) break;
      const start = at + name.length;
      const end = text.indexOf('"', start);
      if (end < 0) break;
      out.push(text.slice(start, end));
      from = end + 1;
    }
  }
  return out;
}

function isStyleOrScript(url) {
  const bare = url.split('?')[0];
  return bare.endsWith('.css') || bare.endsWith('.js');
}

test('every stylesheet and script the page loads carries the version', () => {
  const html = read('index.html');
  const refs = attributeUrls(html).filter((url) => isStyleOrScript(url) && !url.startsWith('http'));
  assert.ok(refs.length >= 30, 'the page must load its own files: found ' + refs.length);
  for (const url of refs) {
    assert.ok(url.endsWith(suffix), url + ' must carry ' + suffix);
  }
  assert.ok(html.indexOf('id="pageFootVer">' + version + '<') > 0, 'the end line must show the build version');
});

test('the version string is the same in every place', () => {
  const core = read('assets/core.js');
  assert.ok(core.includes("C.VERSION = '" + version + "'"), 'core.js must hold the build version');
  assert.ok(read('notify-sw.js').includes("var VERSION = '" + version + "'"), 'the worker must hold the build version');
});

test('the worker cache name is tied to the version', () => {
  const worker = read('notify-sw.js');
  assert.ok(worker.includes("var CACHE_PREFIX = 'classic-shell-'"));
  assert.ok(worker.includes('var CACHE_NAME = CACHE_PREFIX + VERSION'));
  // A new worker takes over at once.
  assert.ok(worker.includes('self.skipWaiting()'));
  assert.ok(worker.includes('self.clients.claim()'));
  // Every cache that is not this build's cache is deleted.
  assert.ok(worker.includes('if (key !== CACHE_NAME) return caches.delete(key)'));
  // A page comes from the network first, with the browser cache skipped.
  assert.ok(worker.includes("return fetch(request, { cache: 'no-store' })"),
    'a page must be network first, without the browser cache');
  const nav = worker.slice(worker.indexOf('function navigation(request)'), worker.indexOf('function asset('));
  assert.ok(nav.length > 100, 'the worker needs its navigation handler');
  assert.ok(nav.indexOf('caches.match') < 0, 'a page must not come from the cache first');
  // The worker saves no stylesheet or script by itself: it saves the page's
  // own stamped request, so an old copy can never answer a new build.
  const shellStart = worker.indexOf('var SHELL = [');
  const shellEnd = worker.indexOf('];', shellStart);
  assert.ok(shellStart > 0 && shellEnd > shellStart, 'the worker needs its shell list');
  const shell = worker.slice(shellStart, shellEnd);
  for (const name of ['classic.css', 'views.css', 'sheets.css', 'app.js', 'core.js', 'notify.js']) {
    assert.ok(!shell.includes(name), 'the worker must not save ' + name + ' without the page stamp');
  }
});

test('the update pill is small, clear and at least 44 px tall', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  const js = read('assets/notify.js');
  assert.ok(html.includes('class="update-pill hide" id="updatePill"'));
  assert.ok(html.includes('id="updateReload"'));
  assert.ok(html.includes('aria-label="New version ready. Reload Classic."'));
  assert.ok(html.includes('id="updateDismiss"'));
  assert.ok(html.includes('aria-label="Dismiss the new version notice"'));
  assert.ok(html.includes('New version ready'));
  assert.ok(html.includes('Reload'));
  assert.ok(css.includes('.update-pill{'), 'the pill needs its own style');
  assert.ok(css.includes('--update-lift,0px'), 'the pill must lift above the message box');
  const goStart = css.indexOf('.update-go{');
  const go = css.slice(goStart, css.indexOf('}', goStart));
  assert.ok(go.includes('min-height:44px'), 'the pill must be 44 px tall');
  assert.ok(js.includes('registration.waiting') && js.includes('showUpdatePill'), 'a waiting worker must show the pill');
  assert.ok(js.includes("addEventListener('controllerchange'"));
  assert.ok(js.includes('location.reload()'), 'the pill must reload the page');
  assert.ok(js.includes('updateDismiss'), 'the pill must be dismissible');
});

test('no script loads an app file without the version', () => {
  // The app's own files live under assets/. Files such as style.css and app.js
  // inside templates.js are parts of the pages Classic makes for the owner,
  // not app files, so they are skipped.
  const files = fs.readdirSync(path.join(root, 'assets'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => 'assets/' + name)
    .concat(['index.html', 'offline.html']);
  const bad = [];
  for (const file of files) {
    for (const url of attributeUrls(read(file))) {
      if (!url.startsWith('assets/') || !isStyleOrScript(url)) continue;
      if (url.indexOf('?v=') < 0) bad.push(file + ': ' + url);
    }
  }
  assert.deepEqual(bad, [], 'these app files are loaded without ' + suffix);
});
