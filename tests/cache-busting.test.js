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
const escaped = version.replace(/\./g, '\\.');
const stamp = new RegExp('\\?v=' + escaped + '(?:$|[&#\"])');

function localRefs(html) {
  const out = [];
  for (const match of html.matchAll(/(?:src|href)=\"([^\"]+)\"/g)) {
    const url = match[1];
    if (!/\\.(?:css|js)(?:\\?[^\"]*)?$/.test(url)) continue;
    if (/^(?:https?:)?\\/\\//.test(url)) continue;
    out.push(url);
  }
  return out;
}

test('every stylesheet and script the page loads carries the version', () => {
  const html = read('index.html');
  const refs = localRefs(html);
  assert.ok(refs.length >= 30, 'expected the page to load its files: found ' + refs.length);
  for (const url of refs) {
    assert.match(url, stamp, url + ' must carry ?v=' + version);
  }
  // The footer shows the same string.
  assert.ok(html.indexOf('id=\"pageFootVer\">' + version + '<') > 0, 'the end line must show the build version');
});

test('the version string is the same in every place', () => {
  const core = read('assets/core.js');
  const worker = read('notify-sw.js');
  assert.match(core, new RegExp(\"C\\\\.VERSION = '\" + escaped + \"'\"), 'core.js must hold the build version');
  assert.match(worker, new RegExp(\"var VERSION = '\" + escaped + \"'\"), 'the worker must hold the build version');
});

test('the worker cache name is tied to the version', () => {
  const worker = read('notify-sw.js');
  assert.match(worker, /var CACHE_NAME = CACHE_PREFIX \\+ VERSION/);
  assert.match(worker, /var CACHE_PREFIX = 'classic-shell-'/);
  // A new worker takes over at once.
  assert.match(worker, /self\\.skipWaiting\\(\\)/);
  assert.match(worker, /self\\.clients\\.claim\\(\\)/);
  // Every cache that is not this build's cache is deleted.
  assert.match(worker, /if \\(key !== CACHE_NAME\\) return caches\\.delete\\(key\\)/);
  // A page is asked of the network first, not the cache first.
  assert.match(worker, /function navigation\\(request\\) \\{[\\s\\S]{0,600}?return fetch\\(request, \\{ cache: 'no-store' \\}\\)/,
    'a page must be network first, with the browser cache skipped');
  assert.doesNotMatch(worker, /function navigation\\(request\\) \\{[\\s\\S]{0,200}?caches\\.match/,
    'a page must not be read from the cache before the network');
  // The worker saves no stylesheet or script by itself: it saves the page's
  // own stamped request, so an old copy can never answer a new build.
  const shell = worker.match(/var SHELL = \\[([\\s\\S]*?)\\];/);
  assert.ok(shell, 'the worker needs its shell list');
  assert.doesNotMatch(shell[1], /\\.(?:css|js)'/, 'the worker must not save a stylesheet or script without the page stamp');
});

test('the update pill is small, clear and at least 44 px tall', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  const js = read('assets/notify.js');
  assert.match(html, /class=\"update-pill hide\" id=\"updatePill\"/);
  assert.match(html, /id=\"updateReload\"[^>]*aria-label=\"New version ready\\. Reload Classic\\.\"/);
  assert.match(html, /id=\"updateDismiss\"[^>]*aria-label=\"Dismiss the new version notice\"/);
  assert.match(html, />New version ready</);
  assert.match(html, />Reload</);
  assert.match(css, /\\.update-pill\\{[\\s\\S]{0,400}?bottom:calc\\(var\\(--safe-b,0px\\) \\+ 12px \\+ 66px \\+ 12px \\+ var\\(--update-lift,0px\\)\\)/,
    'the pill sits above the tab bar');
  assert.match(css, /\\.update-go\\{[\\s\\S]{0,300}?min-height:44px/, 'the pill must be 44 px tall');
  assert.match(js, /registration\\.waiting[\\s\\S]{0,200}showUpdatePill/);
  assert.match(js, /addEventListener\\('controllerchange'/);
  assert.match(js, /location\\.reload\\(\\)/);
  assert.match(js, /updateDismiss/);
});

test('no script loads an app file without the version', () => {
  // The app's own files live under assets/ (or at the root as a worker).
  // Files such as style.css and app.js inside templates.js are parts of the
  // pages Classic makes for the owner, not app files, so they are skipped.
  const files = fs.readdirSync(path.join(root, 'assets'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => 'assets/' + name)
    .concat(['index.html', 'offline.html']);
  const isAppFile = (url) => /^(?:\\.\\/)?assets\\//.test(url) || /^(?:\\/)?(?:notify-sw|github-connect)\\.js$/.test(url);
  const bad = [];
  for (const file of files) {
    const text = read(file);
    for (const match of text.matchAll(/(?:src|href)\\s*=\\s*[\"']([^\"'?]+\\.(?:css|js))[\"']/g)) {
      if (isAppFile(match[1])) bad.push(file + ': ' + match[1]);
    }
    for (const match of text.matchAll(/new URL\\(\\s*[\"']([^\"']+\\.(?:css|js))[\"']/g)) {
      if (isAppFile(match[1])) bad.push(file + ': ' + match[1]);
    }
  }
  assert.deepEqual(bad, [], 'these app files are loaded without ?v=');
});
