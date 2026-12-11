/* ============================================================
   classic / core — state, storage, icons, markdown
   ============================================================ */
window.C = window.C || {};
(function (C) {
  'use strict';

  /* ---------- tiny dom helpers ---------- */
  C.$ = function (s, r) { return (r || document).querySelector(s); };
  C.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  C.el = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  C.uid = function (p) {
    return (p || 'x') + Math.random().toString(36).slice(2, 9);
  };
  C.now = function () { return Date.now(); };
  /* The one version string of this build. It must equal version.json; the
     tests check it. Every asset URL and the service worker cache use it. */
  C.VERSION = '2026.12.12.2';

  /* ---------- storage ---------- */
  var PRE = 'classic2_';
  C.load = function (k, d) {
    try {
      var v = localStorage.getItem(PRE + k);
      return v === null ? d : JSON.parse(v);
    } catch (e) { return d; }
  };
  C.save = function (k, v) {
    try { localStorage.setItem(PRE + k, JSON.stringify(v)); return true; }
    catch (e) { return false; }
  };

  /* ---------- icons ---------- */
  var P = {
    chat: '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4z"/>',
    code: '<path d="M8 8 4 12l4 4M16 8l4 4-4 4M13.5 6l-3 12"/>',
    plug: '<path d="M9 3v6M15 3v6M6 9h12v3a6 6 0 0 1-12 0zM12 18v3"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8V16a3 3 0 0 0 4 2.8V4z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8V16a3 3 0 0 1-4 2.8V4z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    clip: '<path d="M20 11.5 12.3 19a4.5 4.5 0 0 1-6.4-6.4l7.8-7.8a3.2 3.2 0 0 1 4.5 4.5l-7.8 7.8a1.8 1.8 0 0 1-2.6-2.6l7-7"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    up: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 4v15M6 13l6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4h-4"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 13 4.5 4.5L19 7"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h.5"/>',
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 4 3 3-2 4 4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M17 6l2 2M15 8l2 2"/>',
    box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v6h7V4M8 14h8v6H8z"/>',
    warn: '<path d="M12 3 2 21h20z"/><path d="M12 9v5M12 17v.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 14h.5M14.5 14h.5M9 17h6"/>',
    game: '<path d="M7 8h10a5 5 0 0 1 4.5 7.2l-.8 1.8A3 3 0 0 1 16 17l-1-1h-6l-1 1a3 3 0 0 1-4.7 0l-.8-1.8A5 5 0 0 1 7 8z"/><path d="M7.5 12h2M8.5 11v2M15 12h.5M16.5 13.5h.5"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15" cy="8" r="1.2"/>',
    expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    collapse: '<path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M21 16h-3a2 2 0 0 0-2 2v3M3 16h3a2 2 0 0 1 2 2v3"/>',
    list: '<path d="M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    offline: '<path d="M4 4l16 16"/><path d="M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.4M19 12a10 10 0 0 0-6.5-2.9M12 19h.01"/>',
    tag: '<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.5" cy="8.5" r="1.2"/>',
    pencil: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13 5l3-3 4 4-3 3"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 14h.01M9.5 14h5M16.5 14h.01"/>',
    pin: '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 14v7"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'
  };
  C.iconHTML = function (n) {
    var d = P[n] || P.spark;
    // width/height keep every icon at one em of text, so no icon can fall
    // back to the 300x150 default and overflow its row.
    return '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  };
  C.icon = function (n) {
    var s = C.el('span', 'ic');
    s.innerHTML = C.iconHTML(n);
    return s;
  };
  C.paintIcons = function (root) {
    C.$$('[data-ic]', root || document).forEach(function (e) {
      if (e.dataset.painted) return;
      e.innerHTML = C.iconHTML(e.dataset.ic);
      e.dataset.painted = '1';
    });
  };

  /* ---------- themes: black and grey first, then colour ---------- */
  C.THEMES = [
    { id: 'graphite', name: 'Obsidian', note: 'deep ink and mint · default', swatch: ['#05070b', '#5ff4cf'] },
    { id: 'midnight', name: 'Midnight', note: 'deep blue', swatch: ['#05070b', '#7aa2ff'] },
    { id: 'crimson', name: 'Crimson', note: 'red', swatch: ['#05070b', '#ff8095'] },
    { id: 'ember', name: 'Ember', note: 'orange', swatch: ['#05070b', '#ffa66b'] },
    { id: 'solar', name: 'Solar', note: 'yellow', swatch: ['#05070b', '#ffd76a'] },
    { id: 'emerald', name: 'Emerald', note: 'green', swatch: ['#05070b', '#5fe39a'] },
    { id: 'glacier', name: 'Glacier', note: 'cyan ice', swatch: ['#05070b', '#6be8ff'] },
    { id: 'amethyst', name: 'Amethyst', note: 'purple', swatch: ['#05070b', '#b79cff'] },
    { id: 'sakura', name: 'Sakura', note: 'pink', swatch: ['#05070b', '#ff9ecb'] },
    { id: 'moss', name: 'Moss', note: 'olive green', swatch: ['#05070b', '#a8d16a'] },
    { id: 'clay', name: 'Clay', note: 'warm terracotta', swatch: ['#05070b', '#e8a58a'] },
    { id: 'cobalt', name: 'Cobalt', note: 'strong blue', swatch: ['#05070b', '#4f7bff'] },
    { id: 'pearl', name: 'Pearl', note: 'white, light mode', swatch: ['#eef1f5', '#0f7c66'] }
  ];
  /* ---------- motion preference: phone setting plus an in-app override ---------- */
  C.Motion = (function () {
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function pref() {
      var s = C.load('uiSettings', {}) || {};
      return !!s.reduceMotion;
    }
    function reduced() { return pref() || !!(mq && mq.matches); }
    function apply() {
      var root = document.documentElement;
      if (!root) return;
      root.setAttribute('data-motion', reduced() ? 'reduced' : 'full');
      root.classList.toggle('reduce-motion', reduced());
    }
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', apply);
      else if (mq.addListener) mq.addListener(apply);
    }
    apply();
    return { reduced: reduced, apply: apply, system: function () { return !!(mq && mq.matches); } };
  })();

  C.setTheme = function (id, animate) {
    var ok = C.THEMES.some(function (t) { return t.id === id; });
    id = ok ? id : 'graphite';
    var meta = document.querySelector('meta[name="theme-color"]');
    var t = C.THEMES.filter(function (x) { return x.id === id; })[0];
    var apply = function () {
      document.documentElement.setAttribute('data-theme', id);
      if (meta && t) meta.setAttribute('content', t.swatch[0]);
      C.state && (C.state.theme = id);
      C.save('theme', id);
    };
    if (!animate || C.Motion.reduced()) { apply(); return; }
    if (document.startViewTransition) {
      document.startViewTransition(apply);
      return;
    }
    var root = document.documentElement;
    root.classList.add('theme-fade');
    void root.offsetWidth;
    apply();
    setTimeout(function () { root.classList.remove('theme-fade'); }, 420);
  };
  C.getTheme = function () { return C.load('theme', 'graphite'); };
  C.toggleLightDark = function () {
    var current = C.getTheme();
    if (current === 'pearl') {
      C.setTheme(C.load('themeDark', 'graphite'), true);
    } else {
      C.save('themeDark', current);
      C.setTheme('pearl', true);
    }
    return C.getTheme();
  };

  /* ---------- model catalog ---------- */
  C.PROVIDERS = {
    anthropic: {
      label: 'Anthropic',
      base: 'https://api.anthropic.com',
      keys: 'https://console.anthropic.com/settings/keys',
      hint: 'Claude key, sk-ant-…',
      models: [
        { id: 'claude-fable-5-2', name: 'Fable 5.2', note: 'paid key · frontier reasoning · $8/$40 per Mtok', tools: true },
        { id: 'claude-opus-5-5', name: 'Opus 5.5', note: 'paid key · agentic coding · $4/$20', tools: true },
        { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: 'paid key · best speed-to-smarts · $2/$10', tools: true },
        { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: 'paid key · fast and cheap · $0.10/$0.50', tools: true }
      ]
    },
    openai: {
      label: 'OpenAI',
      base: 'https://api.openai.com/v1',
      keys: 'https://platform.openai.com/api-keys',
      hint: 'OpenAI key, sk-…',
      models: [
        { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra', note: 'paid key · flagship reasoning and coding · $8/$40', tools: true },
        { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', note: 'paid key · everyday workhorse · $2/$10', tools: true },
        { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', note: 'paid key · fast visual reasoning · $1/$5', tools: true },
        { id: 'gpt-6-luna', name: 'GPT-6 Luna', note: 'paid key · cheapest · $0.10/$0.50', tools: true }
      ]
    },
    google: {
      label: 'Google',
      base: 'https://generativelanguage.googleapis.com/v1beta/openai',
      keys: 'https://aistudio.google.com/api-keys',
      hint: 'free Gemini key, AIza…',
      models: [
        { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', note: 'free tier · 1M context · best free Gemini', free: true, tools: true },
        { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', note: 'free tier · strong agentic Flash', free: true, tools: true },
        { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', note: 'free tier · balanced all-round model', free: true, tools: true },
        { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', note: 'free tier · high daily limit · default', free: true, tools: true },
        { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', note: 'free tier · light and fast', free: true, tools: true },
        { id: 'gemini-4-argon', name: 'Gemini 4 Argon', note: 'paid key · $4/$20 per Mtok', tools: true },
        { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', note: 'paid key · advanced reasoning', tools: true },
        { id: 'gemini-4-neon', name: 'Gemini 4 Neon', note: 'paid key · advanced model', tools: true }
      ]
    },
    instant: {
      label: 'Pollinations',
      base: 'https://gen.pollinations.ai/v1',
      keys: 'https://enter.pollinations.ai',
      hint: 'Connect your Pollinations account',
      oauth: true,
      models: [
        { id: 'openai/gpt-5.4-nano', name: 'GPT-5.4 Nano', note: 'fast general-purpose model' }
      ]
    },
    local: {
      label: 'On this device',
      base: '',
      keys: '',
      hint: 'Runs in your browser. No key.',
      keyless: true,
      local: true,
      models: [
        { id: 'smollm2-135m', name: 'SmolLM2 135M', note: 'on-device · 120 MB · for slow phones', free: true },
        { id: 'qwen2.5-0.5b', name: 'Qwen2.5 0.5B', note: 'on-device · 490 MB · better writing', free: true }
      ]
    },
    groq: {
      label: 'Groq',
      base: 'https://api.groq.com/openai/v1',
      keys: 'https://console.groq.com/keys',
      hint: 'Groq key, gsk_…',
      models: [
        { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', note: 'free plan, then $0.15/$0.71 · very fast', tools: true },
        { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', note: 'free plan, then $0.075/$0.36 · cheapest', tools: true },
        { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', note: 'free plan, then $0.80/$4.00 · strong coder', tools: true }
      ]
    },
    deepseek: {
      label: 'DeepSeek',
      base: 'https://api.deepseek.com',
      keys: 'https://platform.deepseek.com/api_keys',
      hint: 'DeepSeek key, sk-…',
      models: [
        { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash', note: 'paid key · $0.15/$0.60 off-peak · vision', tools: true },
        { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', note: 'paid key · strong coder · $0.66/$1.98 off-peak', tools: true }
      ]
    },
    openrouter: {
      label: 'OpenRouter',
      // The free router selects an eligible free model per request.
      // Live :free model variants are loaded by discover_free_models.
      base: 'https://openrouter.ai/api/v1',
      keys: 'https://openrouter.ai/keys',
      hint: 'OpenRouter key, sk-or-v1-…',
      // Verified against the live OpenRouter /models catalog. The discover_free_models
      // tool refreshes this set again from OpenRouter for each visitor.
      models: [
        { id: 'openrouter/free', name: 'OpenRouter Free Router', note: 'free · routes to an eligible free model; tool support varies', free: true },
        { id: 'meta/muse-ember-1.1:free', name: 'Muse Ember 1.1', note: 'free · 1M context · text, image and audio input', free: true, tools: true },
        { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra', note: 'free · reasoning and agent workflows', free: true, tools: true },
        { id: 'nvidia/nemotron-3.5-super-vl:free', name: 'Nemotron 3.5 Super VL', note: 'free · text, image and video input', free: true, tools: true },
        { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', note: 'free · fast general model', free: true, tools: true },
        { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', name: 'Nemotron 3 Nano Omni', note: 'free · small omni-modal reasoner', free: true, tools: true },
        { id: 'google/gemma-4-31b-it:free', name: 'Gemma 4 31B', note: 'free · open weights · 262K context', free: true, tools: true },
        { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B A4B', note: 'free · lighter Gemma 4 · 262K context', free: true, tools: true },
        { id: 'recursive/flint-v1.1:free', name: 'Flint 1.1', note: 'free · coding agent with multi-step tool use', free: true, tools: true },
        { id: '~recursive/flint-latest:free', name: 'Flint Latest', note: 'free · newest Flint coding agent', free: true, tools: true },
        { id: 'particle-ai/particle-1:free', name: 'Particle-1', note: 'free · agentic coding · 1M context', free: true, tools: true },
        { id: 'scaledown/toolcall:free', name: 'ScaleDown Toolcall', note: 'free · tool-call focused model', free: true, tools: true },
        { id: 'liquid/lfm-3-1.7b:free', name: 'LFM3 1.7B', note: 'free · small and fast · 262K context', free: true, tools: true }
      ]
    },
    custom: {
      label: 'Other',
      base: '',
      keys: '',
      hint: 'any OpenAI-compatible key',
      models: [
        { id: 'llama3.1', name: 'Ollama / local', note: 'base URL http://localhost:11434/v1' }
      ]
    }
  };

  C.keyFor = function (cfg) {
    // Pollinations issues a user-authorized secret key. Keep it in this tab only.
    if (cfg.provider === 'instant') {
      try {
        var expiry = Number(sessionStorage.getItem('classic2_pollinations_expiry') || 0);
        if (expiry && Date.now() >= expiry) {
          sessionStorage.removeItem('classic2_pollinations_token');
          sessionStorage.removeItem('classic2_pollinations_expiry');
          return '';
        }
        return sessionStorage.getItem('classic2_pollinations_token') || '';
      } catch (e) { return ''; }
    }
    if (cfg.keys && cfg.keys[cfg.provider]) return cfg.keys[cfg.provider];
    return cfg.key || '';
  };
  C.setKey = function (cfg, provider, value) {
    cfg.keys = cfg.keys || {};
    if (value) cfg.keys[provider] = value;
    else delete cfg.keys[provider];
    if (cfg.provider === provider) cfg.key = value || '';
  };
  C.modelName = function (cfg) {
    var p = C.PROVIDERS[cfg.provider] || C.PROVIDERS.anthropic;
    var m = (p.models || []).filter(function (x) { return x.id === cfg.model; })[0];
    return m ? m.name : (cfg.model || 'no model');
  };
  C.modelInfo = function (cfg) {
    var p = C.PROVIDERS[cfg.provider] || {};
    return (p.models || []).filter(function (x) { return x.id === cfg.model; })[0] || null;
  };
  C.isFree = function (cfg) {
    var p = C.PROVIDERS[cfg.provider] || {};
    if (p.keyless) return true;
    var m = C.modelInfo(cfg);
    return !!(m && m.free);
  };
  C.keyless = function (cfg) {
    return !!(C.PROVIDERS[cfg.provider] || {}).keyless;
  };
  C.defaultModel = function (provider) {
    var p = C.PROVIDERS[provider] || C.PROVIDERS.anthropic;
    return p.models[0].id;
  };

  /* ---------- sound: tiny Web Audio cues, off by default ---------- */
  C.Sound = (function () {
    var ctx = null;
    function on() {
      var s = C.load('uiSettings', {}) || {};
      return !!s.sound;
    }
    function ensure() {
      if (!on()) return null;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
      return ctx;
    }
    function tone(freq, dur, gain, type) {
      var c = ensure();
      if (!c) return;
      try {
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = type || 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, c.currentTime);
        g.gain.exponentialRampToValueAtTime(gain || 0.03, c.currentTime + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
        o.connect(g); g.connect(c.destination);
        o.start(); o.stop(c.currentTime + dur + 0.02);
      } catch (e) { }
    }
    function play(name) {
      if (!on()) return;
      if (name === 'send') tone(520, 0.07, 0.022);
      else if (name === 'done') { tone(660, 0.08, 0.026); setTimeout(function () { tone(880, 0.1, 0.022); }, 70); }
      else if (name === 'error') tone(220, 0.14, 0.028, 'triangle');
    }
    function set(value) {
      var s = C.load('uiSettings', {}) || {};
      s.sound = !!value;
      C.save('uiSettings', s);
      if (value) play('done');
      return !!value;
    }
    return { on: on, set: set, toggle: function () { return set(!on()); }, play: play };
  })();

  /* ---------- haptics: only where the browser exposes vibration ---------- */
  C.Haptics = (function () {
    function allowed() {
      var s = C.load('uiSettings', {}) || {};
      return !!s.haptics;
    }
    function supported() { return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'; }
    function tap(pattern) {
      if (!allowed() || !supported()) return false;
      try { return navigator.vibrate(pattern || 8); } catch (e) { return false; }
    }
    return { tap: tap, supported: supported, allowed: allowed };
  })();

  /* ---------- background tint that follows the local hour ---------- */
  C.Daylight = (function () {
    var STOPS = {
      dawn: { a: '#f59e0b', b: '#7c3aed', o: 0.16 },
      day: { a: '#38bdf8', b: '#22d3ee', o: 0.10 },
      dusk: { a: '#fb7185', b: '#f97316', o: 0.16 },
      night: { a: '#6366f1', b: '#0ea5e9', o: 0.10 }
    };
    function phase(hour) {
      if (hour >= 5 && hour < 8) return 'dawn';
      if (hour >= 8 && hour < 17) return 'day';
      if (hour >= 17 && hour < 20) return 'dusk';
      return 'night';
    }
    function apply() {
      var p = phase(new Date().getHours());
      var s = STOPS[p];
      var root = document.documentElement;
      if (!root) return p;
      root.setAttribute('data-daypart', p);
      root.style.setProperty('--day-a', s.a);
      root.style.setProperty('--day-b', s.b);
      root.style.setProperty('--day-o', String(s.o));
      return p;
    }
    apply();
    setInterval(apply, 300000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(); });
    return { apply: apply, phase: function () { return phase(new Date().getHours()); } };
  })();

  /* ---------- state ---------- */
  C.state = {
    cfg: Object.assign({
      provider: 'google',
      key: '',
      base: '',
      pollinationsAppKey: '',
      model: 'gemini-3.5-flash-lite',
      temp: 0.7,
      maxTokens: 8000,
      speak: false
    }, C.load('cfg', {})),
    turns: C.load('turns', []),
    files: C.load('files', {}),
    mem: C.load('mem', []),
    lessons: C.load('lessons', []),
    instr: C.load('instr', ''),
    mcp: C.load('mcp', []),
    proj: C.load('proj', ''),
    mode: C.load('mode', 'auto'),
    seen: C.load('seen', false)
  };
  C.state.mcp.forEach(function (s) { s.status = 'off'; s.tools = []; s.sessionId = ''; s._rid = 0; });

  // one key per provider, migrated from the single-key version
  C.state.cfg.keys = C.state.cfg.keys || {};
  if (C.state.cfg.key && !C.state.cfg.keys[C.state.cfg.provider]) {
    C.state.cfg.keys[C.state.cfg.provider] = C.state.cfg.key;
  }
  C.state.cfg.lists = C.state.cfg.lists || {};

  // Replace the retired no-key Pollinations endpoint/model saved by older builds.
  if (C.state.cfg.provider === 'instant' && C.state.cfg.model === 'openai-fast') {
    C.state.cfg.model = 'openai/gpt-5.4-nano';
  }
  if (String(C.state.cfg.base || '').indexOf('text.pollinations.ai') >= 0) C.state.cfg.base = '';

  // anyone who never connected a key lands on the free path, not a paid default
  if (!C.state.cfg.key && C.state.cfg.provider === 'anthropic' && C.state.cfg.model === 'claude-fable-5-2') {
    C.state.cfg.provider = 'google';
    C.state.cfg.model = 'gemini-3.8-flash';
    C.save('cfg', C.state.cfg);
  }

  C.persist = function () {
    C.save('cfg', C.state.cfg);
    C.save('turns', C.state.turns.slice(-60));
    C.save('files', C.state.files);
    C.save('mem', C.state.mem);
    C.save('lessons', C.state.lessons);
    C.save('instr', C.state.instr);
    C.save('proj', C.state.proj);
    C.save('mode', C.state.mode);
    C.save('seen', C.state.seen);
    C.save('mcp', C.state.mcp.map(function (s) {
      return { id: s.id, name: s.name, url: s.url, headers: s.headers || {}, status: 'off' };
    }));
  };

  C.slug = function (s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
  };
  C.fmtBytes = function (n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' K';
    return (n / 1048576).toFixed(1) + ' M';
  };

  /* ---------- toast ---------- */
  var toastT = null;
  C.toast = function (msg) {
    var t = C.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('show'); }, 2600);
  };

  C.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { C.toast('Copied'); }, function () { C.toast('Copy blocked'); });
    } else {
      var ta = C.el('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); C.toast('Copied'); } catch (e) { C.toast('Copy blocked'); }
      ta.remove();
    }
  };

  /* ---------- inline markdown ---------- */
  var INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(~~[^~\n]+~~)|(\[[^\]\n]+\]\([^)\s]+\))|\b(https?:\/\/[^\s<>"')]+)/g;

  function inline(parent, str) {
    // A fresh regex for every call: this function recurses for bold, italic and
    // code spans. One shared global regex would rewind the outer loop and hang.
    var re = new RegExp(INLINE.source, 'g');
    var last = 0, m;
    while ((m = re.exec(str))) {
      if (m.index > last) parent.appendChild(document.createTextNode(str.slice(last, m.index)));
      var tok = m[0];
      if (tok.charAt(0) === '`') {
        parent.appendChild(C.el('code', null, tok.slice(1, -1)));
      } else if (tok.slice(0, 2) === '**') {
        var b = C.el('strong'); inline(b, tok.slice(2, -2)); parent.appendChild(b);
      } else if (tok.charAt(0) === '*') {
        var i = C.el('em'); inline(i, tok.slice(1, -1)); parent.appendChild(i);
      } else if (tok.slice(0, 2) === '~~') {
        var s = C.el('s'); inline(s, tok.slice(2, -2)); parent.appendChild(s);
      } else if (tok.charAt(0) === '[') {
        var cut = tok.indexOf('](');
        var label = tok.slice(1, cut), href = tok.slice(cut + 2, -1);
        if (/^https?:\/\//i.test(href)) {
          var a = C.el('a', null, label);
          a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(label));
        }
      } else {
        var link = C.el('a', null, tok);
        link.href = tok; link.target = '_blank'; link.rel = 'noopener noreferrer';
        parent.appendChild(link);
      }
      last = m.index + tok.length;
    }
    if (last < str.length) parent.appendChild(document.createTextNode(str.slice(last)));
  }
  C.inline = inline;

  /* ---------- code block widget ---------- */
  C.codeBlock = function (lang, code) {
    var wrap = C.el('div', 'code');
    var head = C.el('div', 'chead');
    head.appendChild(C.el('span', 'lang', lang || 'code'));
    var act = C.el('div', 'cact');

    function mk(label, fn, icon) {
      var b = C.el('button', 'chip');
      if (icon) b.appendChild(C.icon(icon));
      b.appendChild(document.createTextNode(label));
      b.onclick = fn;
      return b;
    }

    var copyBtn = mk('Copy', function () {
      C.copy(code);
      copyBtn.lastChild.textContent = 'Copied';
      setTimeout(function () { copyBtn.lastChild.textContent = 'Copy'; }, 1300);
    }, 'copy');
    act.appendChild(copyBtn);

    var looksHtml = /^(html|svg|xml)$/i.test(lang || '') ||
      /^\s*(<!doctype html|<html|<svg)/i.test(code);

    if (looksHtml) {
      act.appendChild(mk('Run', function () { C.runInBlock(wrap, code); }, 'play'));
      act.appendChild(mk('Save', function () {
        var name = 'preview-' + C.state.turns.length + '.html';
        C.Workspace.write(name, code);
        C.toast('Saved ' + name + ' to the workspace');
      }, 'save'));
    }
    head.appendChild(act);

    var pre = C.el('pre');
    pre.textContent = code;
    wrap.appendChild(head);
    wrap.appendChild(pre);
    return wrap;
  };

  C.runInBlock = function (wrap, code) {
    var old = wrap.querySelector('iframe');
    if (old) { old.remove(); return; }
    var f = C.el('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-modals allow-forms allow-popups');
    f.srcdoc = code;
    wrap.appendChild(f);
    f.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  /* ---------- markdown renderer ---------- */
  C.md = function (text) {
    var root = C.el('div', 'md');
    var src = String(text || '').replace(/\r\n/g, '\n');
    var lines = src.split('\n');
    var i = 0;

    function isFence(l) { return /^\s*```/.test(l); }

    while (i < lines.length) {
      var line = lines[i];

      if (isFence(line)) {
        var lang = line.trim().slice(3).trim().split(/\s+/)[0] || '';
        var buf = [];
        i++;
        while (i < lines.length && !isFence(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        root.appendChild(C.codeBlock(lang, buf.join('\n')));
        continue;
      }

      if (!line.trim()) { i++; continue; }

      var h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        var el = C.el('h' + Math.min(h[1].length + 1, 5));
        inline(el, h[2].trim());
        root.appendChild(el);
        i++; continue;
      }

      if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
        root.appendChild(C.el('hr'));
        i++; continue;
      }

      if (/^\s*>\s?/.test(line)) {
        var q = C.el('blockquote');
        var qb = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qb.push(lines[i].replace(/^\s*>\s?/, '')); i++;
        }
        var qp = C.el('p'); inline(qp, qb.join(' ')); q.appendChild(qp);
        root.appendChild(q);
        continue;
      }

      var li = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
      if (li) {
        var ordered = /\d/.test(li[1]);
        var list = C.el(ordered ? 'ol' : 'ul');
        while (i < lines.length) {
          var m2 = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
          if (!m2) {
            if (lines[i].trim() && /^\s{2,}/.test(lines[i])) {
              list.lastChild.appendChild(document.createTextNode(' ' + lines[i].trim()));
              i++; continue;
            }
            break;
          }
          var item = C.el('li'); inline(item, m2[2]); list.appendChild(item);
          i++;
        }
        root.appendChild(list);
        continue;
      }

      // paragraph
      var para = [];
      while (i < lines.length) {
        var l = lines[i];
        if (!l.trim() || isFence(l) || /^(#{1,6})\s/.test(l) ||
          /^\s*>\s?/.test(l) || /^\s*([-*+]|\d+[.)])\s+/.test(l) ||
          /^\s*(---|\*\*\*|___)\s*$/.test(l)) break;
        para.push(l.trim()); i++;
      }
      if (!para.length) { i++; continue; }
      var p = C.el('p');
      inline(p, para.join(' '));
      root.appendChild(p);
    }
    return root;
  };

  /* ---------- image data url helpers ---------- */
  C.dataUrlParts = function (u) {
    var m = /^data:([^;]+);base64,(.*)$/.exec(u || '');
    return m ? { media_type: m[1], data: m[2] } : null;
  };

  C.humanTime = function (ts) {
    var d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    return Math.floor(d / 86400) + 'd ago';
  };
})(window.C);


(function (C) {
  'use strict';
  if (!C.keyFor || !C.setKey) return;
  var readKey = C.keyFor;
  var writeKey = C.setKey;
  function map() {
    var m = C.load('keymap', null);
    return m && typeof m === 'object' ? m : {};
  }
  C.keyFor = function (cfg) {
    var v = readKey.apply(this, arguments);
    if (v) return v;
    return map()[(cfg && cfg.provider) || ''] || '';
  };
  C.setKey = function (cfg, provider, value) {
    writeKey.apply(this, arguments);
    var m = map();
    if (value) m[provider] = value;
    else delete m[provider];
    C.save('keymap', m);
  };
})(window.C);


(function (C) {
  'use strict';
  if (!C.THEMES) return;
  var have = {};
  C.THEMES.forEach(function (t) { have[t.id] = 1; });
  [
    { id: 'forest', name: 'Forest', note: 'deep green', swatch: ['#020604', '#4ade80'] },
    { id: 'ocean', name: 'Ocean', note: 'deep blue', swatch: ['#020508', '#38bdf8'] },
    { id: 'sand', name: 'Sand', note: 'warm tan', swatch: ['#080604', '#d6a45c'] },
    { id: 'rose', name: 'Rose', note: 'soft red', swatch: ['#080205', '#fb7185'] },
    { id: 'mono', name: 'Mono', note: 'pure black and white', swatch: ['#000000', '#fafafa'] }
  ].forEach(function (t) { if (!have[t.id]) C.THEMES.push(t); });
})(window.C);
