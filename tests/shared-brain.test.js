'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'assets', 'brain.js'), 'utf8');

function createBrain(state, knowledge) {
  const C = {
    state: state,
    PROVIDERS: { google: {}, openrouter: {} },
    load: function (key, fallback) {
      return key === 'studioKnowledge' ? knowledge : fallback;
    }
  };
  vm.runInNewContext(source, { window: { C: C } }, { filename: 'assets/brain.js' });
  return C.Brain;
}

test('the shared brain gives models the same saved memory, instructions and recent conversation', function () {
  const brain = createBrain({
    mem: ['Prefers direct answers'],
    lessons: ['Verify changes before reporting'],
    instr: 'Keep Classic mobile-first',
    mode: 'website',
    proj: 'Classic',
    files: { 'index.html': '<h1>Classic</h1>' },
    turns: [
      { role: 'user', text: 'Build a shared brain' },
      { role: 'assistant', text: 'I will use one context packet.' }
    ]
  }, [{ id: 'n1', title: 'Architecture', body: 'Static browser app with a shared provider layer.' }]);

  const context = brain.sharedContext();
  assert.match(context, /Prefers direct answers/);
  assert.match(context, /Verify changes before reporting/);
  assert.match(context, /Keep Classic mobile-first/);
  assert.match(context, /ACTIVE PROJECT: Classic/);
  assert.match(context, /index\.html/);
  assert.match(context, /Build a shared brain/);
  assert.match(context, /Architecture/);
  assert.match(context, /shared provider layer/);
});

test('the shared brain excludes provider configuration and redacts common credential formats', function () {
  const brain = createBrain({
    cfg: { key: 'sk-test-secret-that-must-never-be-shared' },
    mem: ['Use this token sk-123456789012345678901234'],
    lessons: [],
    instr: '',
    turns: [{ role: 'user', text: 'My key is Bearer abcdefghijklmnopqrstuvwxyz0123456789' }]
  }, []);

  const context = brain.sharedContext();
  assert.doesNotMatch(context, /sk-test-secret-that-must-never-be-shared/);
  assert.doesNotMatch(context, /sk-123456789012345678901234/);
  assert.doesNotMatch(context, /Bearer abcdefghijklmnopqrstuvwxyz0123456789/);
  assert.match(context, /redacted credential/);
});

test('main-model context can omit conversation and workspace sections to avoid duplicate history', function () {
  const brain = createBrain({
    mem: ['One saved fact'],
    lessons: [],
    instr: '',
    files: { 'app.js': 'secret file content is not included' },
    turns: [{ role: 'user', text: 'A prior turn' }]
  }, []);

  const context = brain.sharedContext({
    includeTurns: false,
    includeWorkspace: false,
    includeKnowledge: false,
    includeMode: false,
    includeProject: false
  });
  assert.match(context, /One saved fact/);
  assert.doesNotMatch(context, /A prior turn/);
  assert.doesNotMatch(context, /app\.js/);
  assert.doesNotMatch(context, /secret file content/);
});

test('shared context clips long conversations to its configured budget and keeps the newest turns', function () {
  const brain = createBrain({
    mem: [],
    lessons: [],
    instr: '',
    turns: Array.from({ length: 20 }, function (_, i) {
      return { role: 'user', text: 'Turn ' + i + ' ' + 'x'.repeat(2400) };
    })
  }, []);

  const context = brain.sharedContext({ maxChars: 6000, turnLimit: 20 });
  assert.ok(context.length <= 6000);
  assert.match(context, /CLASSIC SHARED BRAIN/);
  assert.match(context, /Turn 19/);
});

const appSource = fs.readFileSync(path.join(__dirname, '..', 'assets', 'app.js'), 'utf8');
const toolsSource = fs.readFileSync(path.join(__dirname, '..', 'assets', 'tools.js'), 'utf8');
const councilSource = fs.readFileSync(path.join(__dirname, '..', 'assets', 'council.js'), 'utf8');
const htmlSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('the app loads the shared brain before all consumers', function () {
  const brain = htmlSource.indexOf('src="assets/brain.js');
  const providers = htmlSource.indexOf('src="assets/providers.js');
  const tools = htmlSource.indexOf('src="assets/tools.js');
  const app = htmlSource.indexOf('src="assets/app.js');
  const council = htmlSource.indexOf('src="assets/council.js');
  assert.ok(brain >= 0);
  assert.ok(brain < providers && providers < tools && tools < app && app < council);
});

test('main chat, configured specialists and council use the shared context helper', function () {
  assert.match(appSource, /C\.Brain && C\.Brain\.sharedContext/);
  assert.match(toolsSource, /C\.Brain && C\.Brain\.sharedContext/);
  assert.match(councilSource, /C\.Brain && C\.Brain\.sharedContext/);
  assert.match(toolsSource, /includeTurns:\s*true/);
  assert.match(councilSource, /includeTurns:\s*true/);
});
