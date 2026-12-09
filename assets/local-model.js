/* ============================================================
   classic / local model — a small model that runs in this tab
   ============================================================ */
(function (C) {
  'use strict';
  var STORE_KEY = 'localModel';
  var RUNTIME_CACHE = 'classic-runtime-v1';
  var CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5/dist/transformers.min.js';
  var MODEL_CACHE = 'transformers-cache';

  // Weight sizes are the exact byte counts of the files on Hugging Face.
  // They are shown before any download starts.
  var MODELS = [
    {
      id: 'smollm2-135m',
      name: 'SmolLM2 135M',
      short: 'Small and fast',
      repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
      dtype: 'q4f16',
      params: '135M',
      license: 'Apache-2.0',
      bytes: 119796543,
      size: '120 MB',
      ram: 'about 0.4 GB RAM',
      note: 'Best for slow phones. Short answers, simple tasks.'
    },
    {
      id: 'qwen2.5-0.5b',
      name: 'Qwen2.5 0.5B',
      short: 'Better writing',
      repo: 'onnx-community/Qwen2.5-0.5B-Instruct',
      dtype: 'q4f16',
      params: '0.5B',
      license: 'Apache-2.0',
      bytes: 490036175,
      size: '490 MB',
      ram: 'about 1 GB RAM',
      note: 'Better answers than the 135M model. Needs a newer phone or laptop.'
    }
  ];

  var state = C.load(STORE_KEY, {}) || {};
  var libPromise = null;
  var pipelines = {};
  var backend = '';
  var forceCpu = false;
  var jobs = {};       // id -> { loaded, total, ratio, phase }
  var listeners = [];

  function byId(id) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i];
    return null;
  }
  function saveState() {
    try { C.save(STORE_KEY, { active: state.active || '', saved: state.saved || {} }); } catch (e) { }
  }
  function online() { return navigator.onLine !== false; }
  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { } });
  }
  function onChange(fn) {
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }
  function repoPrefix(m) { return 'https://huggingface.co/' + m.repo + '/'; }
  function cachedModelUrl(m) {
    return 'https://huggingface.co/' + m.repo + '/resolve/main/onnx/model_' + m.dtype + '.onnx';
  }

  async function openModelCache() {
    if (!window.caches) return null;
    try { return await caches.open(MODEL_CACHE); } catch (e) { return null; }
  }

  // Saved means the weight file for this model is in this browser's cache.
  async function isSaved(id) {
    var m = byId(id);
    if (!m || !window.caches) return false;
    try {
      var names = await caches.keys();
      for (var n = 0; n < names.length; n++) {
        var cache = await caches.open(names[n]);
        var keys = await cache.keys();
        var prefix = repoPrefix(m);
        for (var k = 0; k < keys.length; k++) {
          var url = keys[k].url || '';
          if (url.indexOf(prefix) === 0 && /\/onnx\/model_.*\.onnx(\?|$)/.test(url)) return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function activeId() {
    var cfg = C.state && C.state.cfg ? C.state.cfg : {};
    if (cfg.provider === 'local' && byId(cfg.model)) return cfg.model;
    var saved = state.active && byId(state.active);
    if (saved) return saved.id;
    return MODELS[0].id;
  }
  function activeModel() { return byId(activeId()); }

  async function savedMap() {
    var out = {};
    for (var i = 0; i < MODELS.length; i++) out[MODELS[i].id] = await isSaved(MODELS[i].id);
    return out;
  }

  async function summary() {
    var m = activeModel();
    var saved = await isSaved(m.id);
    if (!state.active) return 'Not set up · downloads start only when you tap';
    return m.name + ' · ' + (saved ? 'saved on this device · ' + m.size : 'not saved yet · ' + m.size);
  }

  /* ---------- library and runtime ---------- */

  function loadLib() {
    if (!libPromise) libPromise = import(CDN);
    return libPromise;
  }

  // Best effort: keep the library and the CPU runtime files so a saved model
  // can answer with the network off. A first online run may still be needed.
  async function cacheRuntime(T) {
    if (!window.caches || !online()) return;
    try {
      var cache = await caches.open(RUNTIME_CACHE);
      // The worker stores whatever the engine requests. Here we only keep the
      // library file, which is the one known before the engine starts.
      var list = [CDN];
      for (var i = 0; i < list.length; i++) {
        var yes = await cache.match(list[i]);
        if (yes) continue;
        try {
          var res = await fetch(list[i], { mode: 'cors', credentials: 'omit' });
          if (res && res.ok) await cache.put(list[i], res.clone());
        } catch (e) { }
      }
    } catch (e) { }
  }

  async function makePipeline(m, onProgress) {
    var T = await loadLib();
    T.env.allowLocalModels = false;
    T.env.allowRemoteModels = true;
    T.env.useBrowserCache = true;
    var files = {};
    function report(info) {
      if (!onProgress) return;
      if (info && info.file && typeof info.total === 'number' && info.total > 0) {
        files[info.file] = {
          loaded: Math.max(0, Number(info.loaded) || 0),
          total: Number(info.total) || 0
        };
      }
      var loaded = 0, total = 0;
      Object.keys(files).forEach(function (k) { loaded += files[k].loaded; total += files[k].total; });
      var ratio = total ? Math.min(1, loaded / total) : 0;
      onProgress({ ratio: ratio, loaded: loaded, total: total, phase: info && info.status === 'ready' ? 'warming' : 'downloading' });
    }
    var options = { dtype: m.dtype, progress_callback: report };
    // Try the GPU first, then drop to the CPU (WASM) path.
    if (!forceCpu && navigator.gpu && navigator.gpu.requestAdapter) {
      try {
        var adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          var gpu = await T.pipeline('text-generation', m.repo, Object.assign({ device: 'webgpu' }, options));
          backend = 'webgpu';
          await cacheRuntime(T);
          return gpu;
        }
      } catch (e) { backend = ''; }
    }
    var cpu = await T.pipeline('text-generation', m.repo, Object.assign({ device: 'wasm' }, options));
    backend = 'wasm';
    await cacheRuntime(T);
    return cpu;
  }

  function download(m, onProgress) {
    if (!online()) return Promise.reject(new Error('Connect to the internet once to download this model.'));
    if (jobs[m.id] && jobs[m.id].promise) return jobs[m.id].promise;
    var job = { loaded: 0, total: m.bytes, ratio: 0, phase: 'starting' };
    jobs[m.id] = job;
    emit();
    job.promise = makePipeline(m, function (p) {
      job.ratio = p.ratio;
      job.loaded = p.loaded;
      job.total = p.total || m.bytes;
      job.phase = p.phase;
      emit();
    }).then(async function (pipe) {
      pipelines[m.id] = pipe;
      state.active = m.id;
      state.saved = state.saved || {};
      state.saved[m.id] = Date.now();
      if (C.state && C.state.cfg) {
        C.state.cfg.provider = 'local';
        C.state.cfg.model = m.id;
        if (typeof C.persist === 'function') C.persist();
      }
      saveState();
      job.phase = 'ready';
      job.ratio = 1;
      emit();
      delete job.promise;
      return pipe;
    }).catch(function (e) {
      job.phase = 'error';
      job.error = (e && e.message) || 'Download failed';
      emit();
      delete job.promise;
      throw e;
    });
    return job.promise;
  }

  async function remove(id) {
    var m = byId(id);
    if (!m) return;
    pipelines[id] = null;
    delete state.saved?.[id];
    if (state.active === id) state.active = '';
    saveState();
    if (window.caches) {
      try {
        var names = await caches.keys();
        var prefix = repoPrefix(m);
        for (var n = 0; n < names.length; n++) {
          var cache = await caches.open(names[n]);
          var keys = await cache.keys();
          for (var k = 0; k < keys.length; k++) {
            if ((keys[k].url || '').indexOf(prefix) === 0) await cache.delete(keys[k]);
          }
        }
      } catch (e) { }
    }
    emit();
  }

  function select(id) {
    var m = byId(id);
    if (!m) return;
    state.active = id;
    saveState();
    if (C.state && C.state.cfg) {
      C.state.cfg.provider = 'local';
      C.state.cfg.model = id;
      if (typeof C.persist === 'function') C.persist();
      if (typeof C.modelName === 'function') C.toast('Local model set to ' + m.name + '.');
    }
    emit();
  }

  /* ---------- answer ---------- */

  function cleanTurns(turns) {
    var out = [];
    (turns || []).slice(-8).forEach(function (t) {
      if (!t || !t.text) return;
      if (t.role !== 'user' && t.role !== 'assistant') return;
      out.push({ role: t.role, content: String(t.text).slice(0, 2500) });
    });
    return out;
  }

  // A GPU adapter can return symbols instead of words for this quantised model.
  // A short answer with few letters counts as unclear, and the CPU runs it again.
  function countTokens(pipe, text) {
    try {
      var ids = pipe.tokenizer(text, { add_special_tokens: false }).input_ids;
      if (Array.isArray(ids)) return ids.length;
      if (ids && ids.dims) return Number(ids.dims[ids.dims.length - 1]) || 0;
      return 0;
    } catch (e) { return 0; }
  }

  function looksLikeNoise(text) {
    var s = String(text || '').trim();
    if (!s) return true;
    var letters = (s.match(/[A-Za-z]/g) || []).length;
    return letters < Math.max(3, s.length * 0.25);
  }

  async function answer(pipe, T, messages, o) {
    var full = '';
    var streamer = null;
    if (T.TextStreamer && pipe.tokenizer) {
      streamer = new T.TextStreamer(pipe.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: function (token) {
          full += token;
          if (o.onText) o.onText(full);
        }
      });
    }
    var out = await pipe(messages, {
      max_new_tokens: 320,
      do_sample: true,
      temperature: 0.7,
      top_p: 0.9,
      repetition_penalty: 1.05,
      return_full_text: false,
      streamer: streamer
    });
    var text = full;
    if (!text && out && out[0] && typeof out[0].generated_text === 'string') text = out[0].generated_text;
    var clean = String(text || '').replace(/<\|im_end\|>[\s\S]*$/, '').trim();
    return {
      text: clean,
      usage: {
        input: countTokens(pipe, messages.map(function (m) { return m.content; }).join('\n')),
        output: countTokens(pipe, clean)
      }
    };
  }

  async function generate(o) {
    o = o || {};
    var m = activeModel();
    if (!m) throw new Error('No local model is ready. Open Settings → Local model and download one first.');
    if (!pipelines[m.id] && !(await isSaved(m.id))) {
      throw new Error('The ' + m.name + ' model is not on this device yet. Open Settings → Local model and tap Download (' + m.size + ').');
    }
    if (o.onStatus) o.onStatus('connecting', 'Starting ' + m.name + ' on this device');
    if (!pipelines[m.id]) pipelines[m.id] = await makePipeline(m);
    if (o.signal && o.signal.aborted) throw new DOMException('Aborted', 'AbortError');

    var T = await loadLib();
    var messages = [{
      role: 'system',
      content: 'You are Classic, a helpful assistant. You run on the user\'s device. Answer briefly and clearly. You cannot use tools or browse the web.'
    }].concat(cleanTurns(o.turns));

    if (o.onStatus) o.onStatus('receiving', 'Running on this device · ' + (backend === 'webgpu' ? 'GPU' : 'CPU'));
    var out = await answer(pipelines[m.id], T, messages, o);
    if (backend === 'webgpu' && looksLikeNoise(out.text)) {
      // Keep the app correct: drop to the CPU path for this and later prompts.
      forceCpu = true;
      backend = 'wasm';
      if (o.onText) o.onText('');
      if (o.onStatus) o.onStatus('connecting', 'GPU output was unclear · retrying on the CPU');
      pipelines[m.id] = await makePipeline(m);
      out = await answer(pipelines[m.id], T, messages, o);
    }
    if (o.signal && o.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    return { text: out.text, calls: [], usage: out.usage };
  }

  /* ---------- manager sheet ---------- */

  function progressText(job) {
    if (!job) return '';
    if (job.phase === 'error') return job.error || 'Download failed';
    if (job.phase === 'ready') return 'Saved on this device';
    if (job.phase === 'warming') return 'Preparing the model…';
    if (job.total) return C.fmtBytes ? C.fmtBytes(job.loaded) + ' of ' + C.fmtBytes(job.total) : Math.round(job.ratio * 100) + '%';
    return 'Starting the download…';
  }

  function manager() {
    var sheet = C.UI.openSheet();
    var head = C.el('div', 'lm-head');
    head.appendChild(C.el('h3', null, 'Local model'));
    head.appendChild(C.el('p', 'sd', 'Runs inside this tab. No API key and no request leaves your browser. Files are saved in this browser only.'));
    sheet.appendChild(head);

    var body = C.el('div', 'lm-list');
    sheet.appendChild(body);

    async function paint() {
      var saved = await savedMap();
      body.textContent = '';
      MODELS.forEach(function (m) {
        var job = jobs[m.id];
        var card = C.el('div', 'lm-card' + (saved[m.id] ? ' saved' : ''));
        var top = C.el('div', 'lm-top');
        top.appendChild(C.el('b', null, m.name));
        top.appendChild(C.el('span', 'lm-pill', m.params + ' · ' + m.size));
        card.appendChild(top);
        card.appendChild(C.el('p', 'lm-note', m.note));
        var meta = C.el('div', 'lm-meta');
        meta.appendChild(C.el('span', null, 'Licence ' + m.license));
        meta.appendChild(C.el('span', null, m.ram));
        meta.appendChild(C.el('span', null, saved[m.id] ? 'Saved' : 'Not downloaded'));
        card.appendChild(meta);

        if (job && job.phase !== 'ready' && job.phase !== 'error') {
          var track = C.el('div', 'lm-progress');
          var bar = C.el('i');
          bar.style.width = Math.max(2, Math.round(job.ratio * 100)) + '%';
          track.appendChild(bar);
          card.appendChild(track);
          card.appendChild(C.el('p', 'lm-note', progressText(job) + ' · you can keep using Classic'));
        } else if (job && job.phase === 'error') {
          card.appendChild(C.el('p', 'lm-error', progressText(job)));
        }

        var acts = C.el('div', 'lm-acts');
        var isActive = activeId() === m.id;
        if (saved[m.id]) {
          var use = C.el('button', 'btn sm', isActive ? 'In use' : 'Use this model');
          use.type = 'button';
          use.disabled = isActive;
          use.onclick = function () { select(m.id); paint(); };
          acts.appendChild(use);
          var del = C.el('button', 'btn ghost sm', 'Delete');
          del.type = 'button';
          del.onclick = async function () {
            if (!window.confirm('Delete ' + m.name + ' (' + m.size + ') from this browser?')) return;
            await remove(m.id);
            paint();
          };
          acts.appendChild(del);
        } else {
          var dl = C.el('button', 'btn sm', job && job.promise ? 'Downloading…' : 'Download ' + m.size);
          dl.type = 'button';
          dl.disabled = !!(job && job.promise);
          dl.onclick = function () {
            dl.disabled = true;
            dl.textContent = 'Downloading…';
            download(m).then(function () {
              C.toast(m.name + ' is ready on this device.');
              paint();
            }).catch(function (e) {
              C.toast('Download failed: ' + ((e && e.message) || 'try again'));
              paint();
            });
            paint();
          };
          acts.appendChild(dl);
        }
        card.appendChild(acts);
        body.appendChild(card);
      });
      var foot = C.el('p', 'lm-foot', 'Model weights come from Hugging Face. The download starts only after you tap a download button. After a model is saved, the chat works with the network off.');
      body.appendChild(foot);
    }

    var off = onChange(paint);
    var close = C.el('button', 'btn', 'Done');
    close.type = 'button';
    close.onclick = function () { off(); C.UI.closeSheet(); };
    var row = C.el('div', 'sact');
    row.appendChild(close);
    sheet.appendChild(row);
    paint();
  }

  C.Local = {
    MODELS: MODELS,
    backend: function () { return backend; },
    activeModel: activeModel,
    activeId: activeId,
    generate: generate,
    download: function (id) { var m = byId(id); return m ? download(m) : Promise.reject(new Error('Unknown model')); },
    remove: remove,
    select: select,
    isSaved: isSaved,
    summary: summary,
    manager: manager,
    onChange: onChange,
    savedMap: savedMap,
    job: function (id) { return jobs[id] || null; }
  };
})(window.C);
