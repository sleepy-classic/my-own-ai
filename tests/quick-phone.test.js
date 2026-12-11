/* Three small things that make the phone quick:
   the twelve starter cards in English and German, voice input
   with a fake recognizer, and find in chat. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function fakeEl(tag) {
  return {
    tagName: tag,
    children: [],
    attrs: {},
    className: '',
    textContent: '',
    parentNode: null,
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    setAttribute(key, value) { this.attrs[key] = value; },
    classList: { add() {}, remove() {}, toggle() {} },
    querySelector() { return null; }
  };
}

function loadStarter(options) {
  const opt = options || {};
  const store = {};
  const calls = { setText: [], send: 0 };
  const C = {
    load: (key, fallback) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : fallback),
    save: (key, value) => { store[key] = value; return true; },
    el: (tag, cls, text) => {
      const el = fakeEl(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    },
    Composer: {
      setText: (value) => { calls.setText.push(value); },
      send: () => { calls.send++; }
    }
  };
  const sandbox = {
    window: { C: C },
    document: { querySelector: () => null, getElementById: () => null },
    navigator: { language: opt.language || 'en-US' },
    setTimeout: () => 0
  };
  vm.runInNewContext(read('assets/starter.js'), sandbox, { filename: 'assets/starter.js' });
  return { Starter: C.Starter, calls, store };
}

test('the starter shelf has twelve cards in English and in German', () => {
  const { Starter } = loadStarter();
  const en = Starter.TEMPLATES.en;
  const de = Starter.TEMPLATES.de;
  assert.equal(en.length, 12);
  assert.equal(de.length, 12);
  assert.deepEqual(en.map((t) => t.id), de.map((t) => t.id), 'the same twelve jobs in both languages');
  for (const list of [en, de]) {
    for (const card of list) {
      assert.ok(card.name && card.name.length > 2, 'a card needs a short name');
      assert.ok(card.line && card.line.length > 2, 'a card needs one plain line');
      assert.ok(card.prompt && card.prompt.length > 20, 'a card needs a ready prompt');
    }
  }
  for (let i = 0; i < en.length; i++) {
    assert.notEqual(en[i].name, de[i].name, 'the German card is written in German');
    assert.notEqual(en[i].prompt, de[i].prompt);
  }
  assert.match(de[0].prompt, /E-Mail/);
});

test('the shelf follows the language switch and a tap fills the box without sending', () => {
  const { Starter, calls, store } = loadStarter();
  assert.equal(Starter.lang(), 'en');
  const host = fakeEl('div');
  const shelf = Starter.render(host);
  assert.ok(shelf, 'the shelf is drawn');
  const grid = shelf.children[1];
  assert.equal(grid.children.length, 12, 'twelve cards on screen');
  assert.equal(grid.className, 'starter-grid');

  assert.equal(Starter.fill('email'), true);
  assert.equal(calls.setText.length, 1);
  assert.match(calls.setText[0], /Write a short email/);
  assert.equal(calls.send, 0, 'a tap must never send');

  assert.equal(Starter.setLang('de'), 'de');
  assert.equal(store.lang, 'de');
  assert.equal(Starter.lang(), 'de');
  assert.equal(Starter.fill('email'), true);
  assert.match(calls.setText[1], /Schreibe eine kurze E-Mail/);
  assert.equal(calls.send, 0);
});

test('a German phone starts on German cards', () => {
  const { Starter } = loadStarter({ language: 'de-DE' });
  assert.equal(Starter.lang(), 'de');
  assert.match(Starter.list('de')[0].name, /E-Mail/);
});

function loadVoice(options) {
  const opt = options || {};
  const states = [];
  const C = {
    load: (key, fallback) => fallback,
    save: () => true,
    el: (tag, cls, text) => {
      const el = fakeEl(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    },
    toast: () => {}
  };
  const sandbox = {
    window: { C: C, addEventListener: () => {} },
    document: { body: { appendChild: () => {} }, addEventListener: () => {} },
    navigator: { language: 'en-US' },
    setTimeout: () => 0
  };
  if (!opt.unsupported) {
    sandbox.window.SpeechRecognition = class FakeRecognition {
      constructor() { FakeRecognition.last = this; this.started = false; this.stopped = false; }
      start() { this.started = true; }
      stop() { this.stopped = true; if (this.onend) this.onend(); }
    };
  }
  vm.runInNewContext(read('assets/voice.js'), sandbox, { filename: 'assets/voice.js' });
  return { Voice: C.Voice, states, Fake: sandbox.window.SpeechRecognition };
}

test('voice input starts, takes words as they come, and stops on a second tap', () => {
  const { Voice, Fake } = loadVoice();
  const states = [];
  const heard = [];
  const ok = Voice.dictate({
    onState: (s) => states.push(s),
    onText: (t) => heard.push(t)
  });
  assert.equal(ok, true);
  assert.equal(Voice.dictating(), true);
  assert.deepEqual(states, ['listening']);
  const rec = Fake.last;
  assert.equal(rec.started, true);
  assert.equal(rec.interimResults, true);

  rec.onresult({ results: [[{ transcript: 'make a ' }], [{ transcript: 'plan' }]] });
  assert.deepEqual(heard, ['make a plan']);

  Voice.stopDictation();
  assert.equal(Voice.dictating(), false);
  assert.equal(rec.stopped, true);
  assert.deepEqual(states, ['listening', 'idle']);
});

test('a refused microphone says so, and a browser without speech is unsupported', () => {
  const { Voice, Fake } = loadVoice();
  const states = [];
  let denied = 0;
  Voice.dictate({ onState: (s) => states.push(s), onDenied: () => { denied++; } });
  Fake.last.onerror({ error: 'not-allowed' });
  assert.equal(denied, 1);
  assert.equal(Voice.dictating(), false);
  assert.deepEqual(states, ['listening', 'idle']);

  const plain = loadVoice({ unsupported: true });
  const plainStates = [];
  const started = plain.Voice.dictate({ onState: (s) => plainStates.push(s) });
  assert.equal(started, false);
  assert.deepEqual(plainStates, ['unsupported']);
});

test('voice input never sends and the button is hidden without speech support', () => {
  const app = read('assets/app.js');
  const start = app.indexOf("var micBtn = $('#mic')");
  const end = app.indexOf("var cam = $('#cam')");
  assert.ok(start > 0 && end > start, 'the mic handler is in app.js');
  const block = app.slice(start, end);
  assert.ok(!/send\s*\(/.test(block), 'the mic must never send by itself');
  assert.ok(block.includes('stopDictation'), 'a second tap stops');
  assert.ok(block.includes('Listening…'), 'one calm line while it listens');
  assert.ok(block.includes('Microphone is off. Turn it on in your phone settings.'));
  assert.ok(app.includes("if (!SR) $('#mic').classList.add('hide')"), 'no speech support means no button');
  const css = read('assets/aurora.css');
  assert.ok(css.includes('#mic.listening'), 'the button shows a calm ring');
  assert.match(css.slice(css.indexOf('#mic.listening{'), css.indexOf('}', css.indexOf('#mic.listening{'))), /--warn/);
});

function loadFind() {
  const C = {
    $$: () => [],
    el: (tag, cls, text) => {
      const el = fakeEl(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    },
    iconHTML: () => '<svg></svg>'
  };
  const sandbox = {
    window: { C: C, scrollTo: () => {} },
    document: { getElementById: () => null, addEventListener: () => {}, removeEventListener: () => {} },
    setTimeout: () => 0
  };
  vm.runInNewContext(read('assets/find.js'), sandbox, { filename: 'assets/find.js' });
  return C.Find;
}

test('find in chat counts the matches and steps through them', () => {
  const Find = loadFind();
  const list = [
    { textContent: 'The launch plan is ready' },
    { textContent: 'A short note' },
    { textContent: 'Plan the launch date' },
    { textContent: 'Nothing here' }
  ];
  const found = Find.matches(list, 'plan');
  assert.equal(found.length, 2);
  assert.equal(Find.countText(0, 2), '1 of 2');
  assert.equal(Find.countText(2, 12), '3 of 12');
  assert.equal(Find.countText(0, 0), '0 of 0');
  assert.equal(Find.stepIndex(0, 3, 1), 1);
  assert.equal(Find.stepIndex(2, 3, 1), 0, 'the last match wraps to the first');
  assert.equal(Find.stepIndex(0, 3, -1), 2, 'the first match wraps to the last');
  assert.equal(Find.matches(list, '   ').length, 0);
});

test('find closes on Escape and returns to the last place', () => {
  const js = read('assets/find.js');
  assert.ok(js.includes("e.key === 'Escape'"), 'Escape closes the bar');
  assert.ok(js.includes('document.addEventListener(\'keydown\', onKey)'));
  assert.ok(js.includes('document.removeEventListener(\'keydown\', onKey)'));
  assert.ok(js.includes('thread.scrollTop = savedTop'), 'the last place comes back');
  assert.ok(js.includes('window.scrollTo(0, savedPage)'));
  assert.ok(js.includes("shut.setAttribute('aria-label', 'Close find')"));
  const css = read('assets/aurora.css');
  const bar = css.slice(css.indexOf('.find-bar{'), css.indexOf('}', css.indexOf('.find-bar{')));
  assert.match(bar, /position:fixed/);
  assert.match(bar, /top:calc\(var\(--safe-t\) \+ 70px\)/, 'the bar sits under the top bar');
  const btn = css.slice(css.indexOf('.find-btn{'), css.indexOf('}', css.indexOf('.find-btn{')));
  assert.match(btn, /width:44px/);
  assert.match(btn, /height:44px/);
});

test('the page loads the starter shelf and find before the app', () => {
  const html = read('index.html');
  const starter = html.indexOf('src="assets/starter.js');
  const find = html.indexOf('src="assets/find.js');
  const app = html.indexOf('src="assets/app.js');
  assert.ok(starter > 0 && find > 0 && app > 0);
  assert.ok(starter < app && find < app, 'both load before the app starts');
  assert.ok(html.includes('id="voiceLine"'), 'one line for the voice state');
  assert.ok(html.includes('aria-label="Voice input"'), 'the mic has a name for a screen reader');
  const css = read('assets/aurora.css');
  assert.match(css.slice(css.indexOf('.starter-grid{'), css.indexOf('}', css.indexOf('.starter-grid{'))), /repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css.slice(css.indexOf('.starter-card{'), css.indexOf('}', css.indexOf('.starter-card{'))), /min-height:64px/);
  assert.ok(css.includes('#mic{width:44px;height:44px}'), 'the mic takes a 44 px tap on a phone');
});
