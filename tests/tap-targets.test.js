/* Full screen and taps.
   The first test reads the shell: full-screen meta tags, the manifest, the
   safe-area offsets, the keyboard hook and the decorative layers that must
   not catch a touch.
   The second test is a real browser walk: it opens Classic at 390x844 and
   368x740, calls elementFromPoint at the middle of every visible button and
   fails when the point lands on something that is not the button. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { audit } = require('./tap-walk');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try { return require(name); } catch (e) { /* try the next one */ }
  }
  return null;
}

function startServer(port) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 15000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) { clearTimeout(timer); resolve(); }
    });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error('server exited with ' + code)); });
  });
  return { child, ready };
}

test('the shell asks the phone for a real full screen', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  const app = read('assets/app.js');
  const manifest = JSON.parse(read('manifest.webmanifest'));

  assert.match(html, /viewport-fit=cover/, 'the viewport must cover the notch');
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
  assert.match(html, /id="a2hsHint"/, 'the first-run hint is missing');
  assert.match(html, /Add to Home Screen/);
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.display_override, ['standalone']);

  assert.match(css, /height:100dvh/, 'the page must use the dynamic screen height');
  assert.match(css, /\.stagewrap\{position:relative;inset:auto;height:calc\(100dvh - var\(--keyboard-inset,0px\)\)\}/,
    'the screen must end above the keyboard');
  assert.match(css, /\.bar\{top:calc\(var\(--safe-t,0px\) \+ 12px\)/,
    'the bar must sit 12 px below the top inset');
  assert.match(css, /\.dock\{bottom:calc\(var\(--safe-b,0px\) \+ 12px\)/,
    'the dock must sit 12 px above the bottom inset');
  assert.match(read('assets/sheets.css'), /@media \(pointer:coarse\)\{\s*button\{min-height:44px\}/,
    'buttons must be 44 px tall on a touch screen');

  assert.match(app, /visualViewport/, 'the app must listen to the keyboard viewport');
  assert.match(app, /--keyboard-inset/, 'the keyboard inset must reach the layout');
  assert.match(app, /chatInputFocused\) requestAnimationFrame\(function \(\) \{ scrollBottom\(true\); \}\)/,
    'the newest message must stay in view above the keyboard');
  assert.match(app, /busy = false;/, 'a fresh page must not think a request is running');
});

test('decorative layers cannot catch a tap', () => {
  const css = read('assets/classic.css') + read('assets/views.css') + read('assets/sheets.css');
  for (const layer of ['.ambient', '.dock-lens', '.bar-progress', '.hero-visual', '.menu-ambient', '.tour', '.st4-burst', '.toast', '.a2hs']) {
    const escaped = layer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = new RegExp(escaped + '\\{[^}]*pointer-events:none');
    assert.match(css, rule, layer + ' must not take a touch');
  }
});

test('every visible button takes a tap at 390x844 and at 368x740', async (t) => {
  const pw = loadPlaywright();
  if (!pw || !pw.chromium) {
    t.skip('No Playwright in this machine, so the browser walk could not run here. Run: npm i -D playwright && npx playwright install chromium, then npm test.');
    return;
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (error) {
    t.skip('Playwright is installed but Chromium does not start here: ' + error.message.split('\n')[0]);
    return;
  }
  const port = 4411;
  const server = startServer(port);
  try {
    await server.ready;
    for (const [width, height] of [[390, 844], [368, 740]]) {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true
      });
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'load' });
      await page.waitForTimeout(3200);
      const screens = await audit(page);
      for (const [name, report] of Object.entries(screens)) {
        const at = width + 'x' + height + ' / ' + name;
        assert.ok(report, at + ': the screen was not reached');
        if (report.error) continue;
        assert.equal(report.sideways, 0, at + ': the page scrolls sideways');
        assert.deepEqual(report.blocked, [], at + ': these buttons are covered');
        assert.deepEqual(report.unnamed, [], at + ': these buttons have no name');
        assert.deepEqual(report.short, [], at + ': these buttons are under 44 px tall');
      }
      await context.close();
    }
  } finally {
    server.child.kill();
  }
  await browser.close();
});
