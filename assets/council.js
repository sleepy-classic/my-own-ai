(function (C) {
  'use strict';

  var MAX_MODELS = 4;

  function connected() {
    var out = [];
    var cfg = C.state.cfg;
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom') return;
      var p = C.PROVIDERS[k];
      if (p.oauth) return;
      var key = C.keyFor({ provider: k, key: cfg.key, keys: cfg.keys });
      if (!key) return;
      (p.models || []).forEach(function (m) {
        if (m && m.id) out.push({ provider: k, model: m.id, name: m.name, label: p.label });
      });
    });
    return out;
  }

  function pickModels(wanted) {
    var all = connected();
    if (!Array.isArray(wanted) || !wanted.length) {
      var seen = {};
      var uniq = [];
      all.forEach(function (m) {
        if (seen[m.provider]) return;
        seen[m.provider] = 1;
        uniq.push(m);
      });
      return uniq.slice(0, MAX_MODELS);
    }
    var out = [];
    wanted.forEach(function (w) {
      var q = String(w || '').toLowerCase().trim();
      if (!q) return;
      var hit = all.filter(function (m) {
        return m.name.toLowerCase().indexOf(q) >= 0 ||
          m.model.toLowerCase().indexOf(q) >= 0 ||
          m.provider.indexOf(q) >= 0;
      })[0];
      if (hit && out.indexOf(hit) < 0) out.push(hit);
    });
    return out.slice(0, MAX_MODELS);
  }

  function one(m, question) {
    var cfg = {
      provider: m.provider,
      model: m.model,
      key: C.state.cfg.key,
      keys: C.state.cfg.keys,
      base: '',
      temp: 0.7,
      maxTokens: 1200
    };
    return C.Providers.run({
      cfg: cfg,
      system: 'You are ' + m.name + ', one independent model engine supporting Classic. Give your best independent answer using the same Classic shared context as the other selected models. Be concrete and specific. No preamble, no mention of other models.\n\n' +
        (C.Brain && C.Brain.sharedContext
          ? C.Brain.sharedContext({ includeTurns: true, includeWorkspace: true })
          : 'No saved shared context is available.'),
      turns: [{ role: 'user', text: 'Answer this question using the shared context where relevant:\n' + question }],
      tools: [],
      onText: null
    }).then(function (res) {
      return { name: m.name, label: m.label, text: String((res && res.text) || '').trim() };
    }).catch(function (e) {
      return { name: m.name, label: m.label, error: String((e && e.message) || 'failed') };
    });
  }

  function ask(input) {
    var question = String((input && input.question) || '').trim();
    if (!question) return { content: 'No question was given.', isError: true };
    var models = pickModels(input && input.models);
    if (!models.length) {
      return {
        content: 'No other model has a key yet. Add a key for a second provider in Setup, then this tool can ask several models at once.',
        isError: true
      };
    }
    if (models.length === 1) {
      return {
        content: 'Only one model has a key (' + models[0].name + '), so there was nobody else to ask. Add another provider key in Setup.',
        isError: true
      };
    }

    var host = C.$('#thread');
    var card = C.el('div', 'council-card');
    card.appendChild(C.el('div', 'council-head', 'Asking ' + models.length + ' models, each on its own'));
    var list = C.el('div', 'council-list');
    card.appendChild(list);
    var rows = {};
    models.forEach(function (m) {
      var row = C.el('div', 'council-row');
      row.appendChild(C.el('b', null, m.name));
      var st = C.el('span', 'council-state', 'working…');
      row.appendChild(st);
      list.appendChild(row);
      rows[m.provider] = { row: row, state: st };
    });
    if (host) { host.appendChild(card); try { host.scrollTop = host.scrollHeight; } catch (e) { } }

    return Promise.all(models.map(function (m) {
      return one(m, question).then(function (r) {
        var ref = rows[m.provider];
        if (ref) {
          ref.row.classList.add(r.error ? 'bad' : 'ok');
          ref.state.textContent = r.error ? r.error.slice(0, 60) : (r.text.length + ' chars');
        }
        return r;
      });
    })).then(function (results) {
      var ok = results.filter(function (r) { return !r.error && r.text; });
      var bad = results.filter(function (r) { return r.error; });
      var parts = results.map(function (r) {
        if (r.error) return '### ' + r.name + '\nFailed: ' + r.error;
        return '### ' + r.name + '\n' + r.text.slice(0, 3000);
      });
      var body = 'Independent answers to: "' + question + '"\n\n' + parts.join('\n\n');
      if (bad.length) body += '\n\n(' + bad.length + ' model(s) failed and are listed above with their error.)';
      if (!ok.length) {
        return { content: body, isError: true };
      }
      body += '\n\nUse these as separate opinions: say where they agree, where they differ, and which one you would follow and why. Do not invent a consensus that is not there.';
      return { content: body, isError: false };
    });
  }

  function init() {
    if (!C.Tools || !Array.isArray(C.Tools.builtins)) return;
    if (C.Tools.builtins.some(function (t) { return t.name === 'ask_council'; })) return;
    C.Tools.builtins.push({
      name: 'ask_council',
      icon: 'brain',
      label: 'Ask several models',
      desc: 'Send the same question to several connected models at once. Each model gets the same Classic shared memory, relevant recent conversation, standing instructions and workspace metadata, then returns an independent opinion for comparison. Use it when a decision matters or you are unsure.',
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'The question, stated fully and standalone' },
          models: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional: provider or model names to ask, such as "anthropic", "google", "gpt". Omit to ask one model from each connected provider.'
          }
        },
        required: ['question']
      },
      run: function (input) { return ask(input); }
    });
  }

  C.Council = { ask: ask, init: init, connected: connected };
  init();
})(window.C);
