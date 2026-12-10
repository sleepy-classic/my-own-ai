/* The page itself scrolls, not only the views.
   On an iPhone in Safari the page must be taller than the screen, so a finger
   swipe scrolls the page and Safari drops its own top and bottom bars.
   The static test reads the shell and the styles. The browser test (skipped
   when Playwright is absent) measures both phone sizes. */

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

test('the page is taller than the screen and the views clear the tab bar', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  const app = read('assets/app.js');

  assert.match(html, /<footer class="page-foot" id="pageFoot">/, 'the page needs a last line');
  const version = JSON.parse(read('version.json')).version;
  assert.ok(html.indexOf('id="pageFootVer">' + version + '<') > 0, 'the end line must show the build version');
  assert.match(css, /body\{height:auto;min-height:100dvh;overflow-x:hidden;overflow-y:auto/,
    'the body must scroll up and down');
  assert.match(css, /\.app\{position:relative;inset:auto;min-height:calc\(100dvh - var\(--keyboard-inset,0px\)\);overflow:visible\}/,
    'the app must sit in the page flow');
  assert.doesNotMatch(css, /\.app\{position:fixed/, 'the app must not be pinned to the screen');
  assert.match(css, /\.stagewrap\{position:relative;inset:auto;height:calc\(100dvh - var\(--keyboard-inset,0px\)\)\}/);
  // the footer line and its space add at least 120 px below one screen
  assert.match(css, /\.page-foot\{[\s\S]{0,400}?padding:18px 16px calc\(66px \+ var\(--safe-b,0px\) \+ 30px\)/,
    'the page needs 66 + inset + 30 px of real space under the last line');
  // every view ends above the tab bar
  assert.match(css, /#v-menu>\.menu-scroll,#v-build>\.buildgrid,[\s\S]{0,400}?padding-bottom:max\(112px,calc\(66px \+ var\(--safe-b,0px\) \+ 24px\)\)/,
    'every view needs 66 + inset + 24 px of bottom padding');
  // the page starts at the top when the view changes
  assert.match(app, /window\.scrollTo\(0, 0\)/);
});

test('the last buttons on Start are 44 px tall', () => {
  const css = read('assets/classic.css');
  const sheets = read('assets/sheets.css');
  assert.match(css, /\.account-chip\{min-height:44px/, 'the bar Sign in must be 44 px');
  assert.match(css, /\.auth-gate-login\{[^}]*min-height:44px/, 'the card Sign in must be 44 px');
  assert.match(css, /\.auth-gate-skip\{[^}]*min-height:44px/, 'the no-account link must be 44 px');
  assert.match(sheets, /\.cbtns \.iconbtn,\.send\{width:44px;height:44px;min-height:44px\}/,
    'the message keys must be 44 px');
  assert.match(sheets, /\.btn,\.btn\.sm,\.btn\.ghost/);
});

test('the page scrolls at 390x844 and at 368x740', async (t) => {
  const pw = loadPlaywright();
  if (!pw || !pw.chromium) {
    t.skip('No Playwright in this machine, so the page check could not run here. Run: npm i -D playwright && npx playwright install chromium, then npm test.');
    return;
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (error) {
    t.skip('Playwright is installed but Chromium does not start here: ' + error.message.split('\n')[0]);
    return;
  }
  const port = 4412;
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
      await page.evaluate(() => {
        const skip = document.querySelector('#intro .btn.ghost');
        if (skip) skip.click();
      });
      await page.waitForTimeout(500);
      for (const name of ['menu', 'chat', 'build', 'workflows']) {
        await page.evaluate((view) => {
          const b = document.querySelector('.dockbtn[data-view="' + view + '"]');
          if (b) b.click();
        }, name);
        await page.waitForTimeout(600);
        const info = await page.evaluate(() => {
          const view = document.querySelector('.view:not(.hide)');
          const dockTop = document.querySelector('.dock').getBoundingClientRect().top;
          // scroll the page to its end, then read the last line of the view
          window.scrollTo(0, document.documentElement.scrollHeight);
          const root = view || document;
          let last = null;
          for (const el of root.querySelectorAll('*')) {
            if (el.children.length || !el.getClientRects().length) continue;
            const text = (el.textContent || '').trim();
            if (!text) continue;
            const box = el.getBoundingClientRect();
            if (!last || box.bottom > last.bottom) last = { bottom: box.bottom, top: box.top, text: text.slice(0, 40) };
          }
          return {
            pageH: document.documentElement.scrollHeight,
            viewH: innerHeight,
            pageW: document.documentElement.scrollWidth,
            viewW: innerWidth,
            lastLine: last ? { top: Math.round(last.top), bottom: Math.round(last.bottom), text: last.text } : null,
            dockTop: Math.round(dockTop)
          };
        });
        const at = width + 'x' + height + ' / ' + name;
        assert.ok(info.pageH - info.viewH >= 120, at + ': the page is only ' + (info.pageH - info.viewH) + ' px taller than the screen');
        assert.equal(info.pageW, info.viewW, at + ': the page scrolls sideways');
        assert.ok(info.lastLine, at + ': the view has no last line');
        if (info.lastLine.bottom <= info.dockTop + 1) {
          assert.ok(true);
        } else {
          assert.fail(at + ': the last line "' + info.lastLine.text + '" ends at ' + info.lastLine.bottom + ', under the tab bar at ' + info.dockTop);
        }
      }
      const screens = await audit(page);
      for (const [name, report] of Object.entries(screens)) {
        if (!report || report.error) continue;
        assert.deepEqual(report.short, [], width + 'x' + height + ' / ' + name + ': buttons under 44 px');
        assert.deepEqual(report.blocked, [], width + 'x' + height + ' / ' + name + ': buttons that do not take a tap');
      }
      await context.close();
    }
  } finally {
    server.child.kill();
  }
  await browser.close();
});
