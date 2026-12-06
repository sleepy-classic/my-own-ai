'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const providerSource = fs.readFileSync(path.join(__dirname, '..', 'assets', 'providers.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'assets', 'app.js'), 'utf8');

function modelEvent(parts) {
  return { candidates: [{ content: { role: 'model', parts: parts }, finishReason: 'STOP' }] };
}

function createHarness(responses) {
  const requests = [];
  const C = {
    state: {
      cfg: {
        provider: 'google',
        model: 'gemini-4-hydrogen',
        key: 'test-key',
        keys: { google: 'test-key' },
        maxTokens: 4096
      }
    },
    keyFor: function () { return 'test-key'; },
    dataUrlParts: function () { return null; },
    modelInfo: function () { return null; },
    toast: function () {}
  };

  const context = {
    window: { C: C },
    URL: URL,
    URLSearchParams: URLSearchParams,
    TextDecoder: TextDecoder,
    Response: Response,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: async function (url, init) {
      requests.push(JSON.parse(init.body));
      const next = responses.shift();
      if (!next) throw new Error('No mocked Gemini response remains.');
      return new Response('data: ' + JSON.stringify(next) + '\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' }
      });
    }
  };

  vm.runInNewContext(providerSource, context, { filename: 'assets/providers.js' });
  return { C: C, requests: requests };
}

test('Gemini functionCall thoughtSignature is captured and replayed verbatim', async function () {
  const signature = 'opaque-gemini-thought-signature';
  const functionPart = {
    functionCall: {
      name: 'default_api:scaffold',
      args: { files: [{ path: 'index.html', content: '<h1>Hi</h1>' }] }
    },
    thoughtSignature: signature
  };
  const harness = createHarness([
    modelEvent([functionPart]),
    modelEvent([{ text: 'The scaffold is complete.' }])
  ]);

  const first = await harness.C.Providers.run({
    system: 'Build the requested project.',
    turns: [{ role: 'user', text: 'Build a small website.' }],
    tools: [{
      name: 'default_api:scaffold',
      desc: 'Create project files.',
      schema: { type: 'object', properties: {} }
    }]
  });

  assert.equal(first.calls.length, 1);
  assert.equal(first.calls[0].thoughtSignature, signature);
  assert.equal(first.googleParts[0].thoughtSignature, signature);

  const call = first.calls[0];
  const turns = [
    { role: 'user', text: 'Build a small website.' },
    {
      role: 'assistant',
      text: first.text,
      calls: first.calls,
      googleParts: first.googleParts
    },
    {
      role: 'tool',
      results: [{
        id: call.id,
        name: call.name,
        content: 'Created index.html.',
        isError: false
      }]
    }
  ];

  await harness.C.Providers.run({
    system: 'Continue the build.',
    turns: turns,
    tools: []
  });

  const contents = harness.requests[1].contents;
  const modelTurn = contents.find(function (entry) { return entry.role === 'model'; });
  const resultTurn = contents.find(function (entry) {
    return entry.role === 'user' && entry.parts.some(function (part) { return !!part.functionResponse; });
  });
  assert.ok(modelTurn, 'the previous Gemini model turn should be included');
  assert.equal(modelTurn.parts[0].thoughtSignature, signature);
  assert.deepEqual(modelTurn.parts[0].functionCall, functionPart.functionCall);
  assert.ok(resultTurn, 'the tool result should remain a functionResponse');
});

test('legacy saved tool calls without signatures are converted to text safely', async function () {
  const harness = createHarness([modelEvent([{ text: 'Continuing with the older project context.' }])]);

  await harness.C.Providers.run({
    system: 'Continue the previous conversation.',
    turns: [
      { role: 'user', text: 'Make a project.' },
      {
        role: 'assistant',
        text: '',
        calls: [{ id: 'old-call-1', name: 'default_api:scaffold', input: { files: [] } }]
      },
      {
        role: 'tool',
        results: [{
          id: 'old-call-1',
          name: 'default_api:scaffold',
          content: 'Created the original files.',
          isError: false
        }]
      }
    ],
    tools: []
  });

  const contents = harness.requests[0].contents;
  const modelTurn = contents.find(function (entry) { return entry.role === 'model'; });
  const legacyResult = contents.find(function (entry) {
    return entry.role === 'user' && entry.parts.some(function (part) {
      return typeof part.text === 'string' && part.text.indexOf('Result of earlier tool call') >= 0;
    });
  });
  assert.ok(modelTurn);
  assert.equal(modelTurn.parts.some(function (part) { return !!part.functionCall; }), false);
  assert.match(modelTurn.parts.map(function (part) { return part.text || ''; }).join(' '), /signature was not saved/);
  assert.ok(legacyResult);
  assert.equal(legacyResult.parts.some(function (part) { return !!part.functionResponse; }), false);
});

test('assistant turn storage keeps Google-native parts and their signatures', function () {
  assert.match(appSource, /googleParts:\s*Array\.isArray\(res\.googleParts\)/);
  assert.match(appSource, /savedCall\.thoughtSignature\s*=\s*signature/);
});
