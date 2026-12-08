'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('Classic exposes one centralized Settings destination', () => {
  const html = read('index.html');
  const app = read('assets/app.js');
  const settings = read('assets/settings.js');
  const shell = read('assets/shell.js');
  const plus = read('assets/plus.js');

  assert.match(html, /id="v-settings"/);
  assert.match(html, /data-view="settings"/);
  assert.match(html, /src="assets\/settings\.js\?/);
  assert.match(html, /id="settingsContent"/);
  assert.match(html, /id="backgroundModeBtn"/);
  assert.doesNotMatch(html, /id="themeBtn"/);
  assert.doesNotMatch(html, /data-act="settings"/);
  assert.match(app, /'settings'\]\.forEach/);
  assert.match(app, /C\.Settings\.open\('ai'\)/);
  assert.match(shell, /C\.Settings \? C\.Settings\.open\('appearance'\)/);
  assert.match(plus, /C\.Settings\.open\('general'\)/);
});

test('central settings provides more than twenty real controls and actions', () => {
  const settings = read('assets/settings.js');
  const toggles = (settings.match(/addToggle\(s,/g) || []).length;
  const actions = (settings.match(/addAction\(s,/g) || []).length;
  const selects = (settings.match(/addSelect\(s,/g) || []).length;

  assert.ok(toggles >= 12, 'expected at least twelve functional preference toggles');
  assert.ok(actions >= 10, 'expected at least ten functional settings actions');
  assert.ok(selects >= 1, 'expected a persisted default start-page selector');
  assert.match(settings, /C\.save\('uiSettings', prefs\)/);
  assert.match(settings, /function apply\(\)/);
  assert.match(settings, /function privacyOverview\(\)/);
  assert.match(settings, /C\.Background\.openSettings/);
  assert.match(settings, /C\.Plus\.exportData/);
  assert.match(settings, /data-settings-pref/);
  assert.match(settings, /data-settings-action/);
  assert.match(settings, /function navigateSection/);
  assert.match(settings, /GitHub sign-in/);
  assert.match(settings, /notifyCompletion: true/);
});

test('chat preferences are connected to actual chat behavior', () => {
  const app = read('assets/app.js');
  const settings = read('assets/settings.js');
  const css = read('assets/classic.css');

  assert.match(app, /C\.Settings\.get\('autoScroll'\)/);
  assert.match(app, /C\.Settings\.get\('enterToSend'\)/);
  assert.match(app, /C\.Settings\.get\('focusComposer'\)/);
  assert.match(settings, /settings-hide-modelbar/);
  assert.match(settings, /queueInChat/);
  assert.match(settings, /C\.state\.speak = speak/);
  assert.match(css, /\.settings-no-smooth-scroll/);
  assert.match(css, /prefers-reduced-motion/);
});

test('the background control remains inside the central Settings screen', () => {
  const html = read('index.html');
  const settings = read('assets/settings.js');
  const bg = read('assets/background.js');

  assert.match(html, /settingsBackgroundButtonSource/);
  assert.match(settings, /var backgroundButton = \$\('#backgroundModeBtn'\)/);
  assert.match(settings, /C\.Background\.bindButton\(\)/);
  assert.match(bg, /bindBackgroundButton/);
  assert.match(bg, /jobs: function \(\) \{ return latestJobs\.slice\(\); \}/);
});

test('central settings styles remain responsive and respect motion preferences', () => {
  const css = read('assets/classic.css');
  assert.match(css, /\.settings-shell/);
  assert.match(css, /@media \(max-width:760px\)/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /settings-reduce-motion/);
  assert.match(css, /settings-high-contrast/);
  assert.match(css, /settings-queue-hidden/);
  assert.match(css, /Settings usability pass/);
  assert.match(css, /padding-bottom:calc\(30px \+ env\(safe-area-inset-bottom/);
  assert.match(css, /touch-action:manipulation/);
});

test('Classic completion notifications are opt-in for devices and wired to finished work', () => {
  const html = read('index.html');
  const notify = read('assets/notify.js');
  assert.match(html, /data-settings-target="reminders"/);
  const worker = read('notify-sw.js');
  const app = read('assets/app.js');
  const background = read('assets/background.js');

  assert.match(html, /assets\/notify\.js/);
  assert.match(notify, /Notification\.requestPermission/);
  assert.match(notify, /registration\.showNotification/);
  assert.match(worker, /notificationclick/);
  assert.match(app, /C\.Notify\.completed\('Classic finished your work'/);
  assert.match(background, /C\.Notify\.completed\('Background work is finished'/);
});


test('existing Classic accounts have a visible login path and GitHub uses the configured OAuth origin', () => {
  const html = read('index.html');
  const auth = read('assets/auth.js');
  const css = read('assets/classic.css');

  assert.match(html, /id="authExistingLogin"[^>]*>Already have an account\? Log in/);
  assert.match(auth, /existingLogin\.addEventListener\('click'/);
  assert.match(auth, /hideGate\(\);\s*showAuth\('login'\)/);
  assert.match(auth, /window\.GH\.login\(\)/);
  assert.doesNotMatch(auth, /location\.href = '\/api\/auth\/login'/);
  assert.match(css, /\.auth-gate\.checking \.auth-gate-login\{display:flex\}/);
});
