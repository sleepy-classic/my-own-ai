/* ============================================================
   classic / tools — built-in plugins + remote MCP connectors
   ============================================================ */
(function (C) {
  'use strict';

  var T = C.Tools = { builtins: [] };

  var SPECIALISTS = {
    design: 'You are a senior product designer with taste. Reply with a concrete, implementable design spec: layout and section order, spacing scale, colour tokens as hex values, type scale, component states, and the real copy. No preamble, no praise.',
    code: 'You are a senior engineer. Reply with complete, working code for exactly what was asked. Put each file in its own fenced block, with its file path on the line directly above the block. No placeholders, no pseudo-code.',
    review: 'You are a strict code and product reviewer. List concrete bugs, missing states, accessibility and mobile problems, and security risks. For each, give the exact fix. No praise and no summary of what is fine.'
  };

  function ok(content) { return { content: content, isError: false }; }
  function bad(content) { return { content: content, isError: true }; }
  function cut(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '\n\n…[truncated ' + (s.length - n) + ' chars]' : s;
  }
  function safePath(p) {
    var s = String(p || '').trim().replace(/^\/+/, '').replace(/\\/g, '/');
    if (!s || s.indexOf('..') >= 0) return '';
    return s.replace(/[^A-Za-z0-9._\-\/ ]+/g, '-').slice(0, 120);
  }

  /* ---------------- local helpers: no API key, no server ---------------- */
  function fmtNum(v) {
    if (!Number.isFinite(v)) return String(v);
    var a = Math.abs(v);
    if (a !== 0 && (a < 1e-7 || a >= 1e15)) return v.toExponential(6);
    var p = Math.pow(10, 10);
    var r = Math.round(v * p) / p;
    return String(Object.is(r, -0) ? 0 : r);
  }

  /* Arithmetic parsed here, never with eval, so a model cannot run code. */
  function evalMath(input) {
    var src = String(input == null ? '' : input).replace(/\s+/g, '').toLowerCase();
    if (!src) throw new Error('Enter an arithmetic expression.');
    if (src.length > 500) throw new Error('The expression is longer than 500 characters.');
    if (!/^[0-9a-z+\-*/%^().,]+$/.test(src)) {
      throw new Error('Use numbers, + - * / % ^, parentheses and the functions sqrt, cbrt, abs, round, floor, ceil, min, max, pow, log, ln, exp, sin, cos, tan.');
    }
    var FUNCS = {
      sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round,
      floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max,
      pow: Math.pow, log: Math.log10, ln: Math.log, exp: Math.exp,
      sin: Math.sin, cos: Math.cos, tan: Math.tan
    };
    var CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
    var i = 0;
    function fail(msg) { throw new Error(msg + ' (at position ' + (i + 1) + ').'); }
    function expr() {
      var v = term();
      for (;;) {
        if (src.charAt(i) === '+') { i++; v += term(); }
        else if (src.charAt(i) === '-') { i++; v -= term(); }
        else return v;
      }
    }
    function term() {
      var v = unary();
      for (;;) {
        var c = src.charAt(i);
        if (c === '*') { i++; v *= unary(); }
        else if (c === '/') { i++; v /= unary(); }
        else if (c === '%') { i++; v = v % unary(); }
        else return v;
      }
    }
    function unary() {
      if (src.charAt(i) === '+') { i++; return unary(); }
      if (src.charAt(i) === '-') { i++; return -unary(); }
      return power();
    }
    function power() {
      var base = atom();
      if (src.charAt(i) === '^') { i++; return Math.pow(base, unary()); }
      return base;
    }
    function atom() {
      var c = src.charAt(i);
      if (c === '(') {
        i++;
        var v = expr();
        if (src.charAt(i) !== ')') fail('Expected a closing parenthesis');
        i++;
        return v;
      }
      var n = /^[0-9]*\.?[0-9]+/.exec(src.slice(i));
      if (n) { i += n[0].length; return Number(n[0]); }
      var name = /^[a-z]+/.exec(src.slice(i));
      if (!name) fail('The expression is incomplete');
      name = name[0];
      i += name.length;
      if (Object.prototype.hasOwnProperty.call(CONSTS, name)) return CONSTS[name];
      if (!Object.prototype.hasOwnProperty.call(FUNCS, name)) fail('Unknown name "' + name + '"');
      if (src.charAt(i) !== '(') fail('Expected "(" after ' + name);
      i++;
      var args = [];
      if (src.charAt(i) !== ')') {
        args.push(expr());
        while (src.charAt(i) === ',') { i++; args.push(expr()); }
      }
      if (src.charAt(i) !== ')') fail('Expected a closing parenthesis');
      i++;
      if (!args.length) fail(name + '() needs at least one number');
      return FUNCS[name].apply(null, args);
    }
    var out = expr();
    if (i < src.length) fail('Unexpected "' + src.charAt(i) + '"');
    if (!Number.isFinite(out)) throw new Error('The result is not a finite number (check for division by zero or a huge power).');
    return out;
  }

  var UNITS = {
    length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254, nmi: 1852 },
    mass: { kg: 1, g: 0.001, mg: 0.000001, t: 1000, lb: 0.45359237, oz: 0.028349523125, st: 6.35029318 },
    volume: { l: 1, ml: 0.001, m3: 1000, gal: 3.785411784, qt: 0.946352946, pt: 0.473176473, cup: 0.2365882365, floz: 0.0295735295625, tbsp: 0.01478676478125, tsp: 0.00492892159375 },
    area: { m2: 1, km2: 1000000, ha: 10000, acre: 4046.8564224, ft2: 0.09290304, mi2: 2589988.110336 },
    data: { byte: 1, kb: 1000, mb: 1000000, gb: 1000000000, tb: 1000000000000, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 },
    speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
    time: { ms: 0.001, s: 1, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 }
  };
  var UNIT_ALIASES = {
    meter: 'm', metre: 'm', meters: 'm', metres: 'm', m: 'm',
    kilometer: 'km', kilometre: 'km', kilometers: 'km', kilometres: 'km', km: 'km',
    centimeter: 'cm', centimetre: 'cm', centimeters: 'cm', centimetres: 'cm', cm: 'cm',
    millimeter: 'mm', millimetre: 'mm', millimeters: 'mm', millimetres: 'mm', mm: 'mm',
    mile: 'mi', miles: 'mi', mi: 'mi', yard: 'yd', yards: 'yd', yd: 'yd',
    foot: 'ft', feet: 'ft', ft: 'ft', inch: 'in', inches: 'in', in: 'in',
    'nautical mile': 'nmi', 'nautical miles': 'nmi', nmi: 'nmi',
    kilogram: 'kg', kilograms: 'kg', kg: 'kg', gram: 'g', grams: 'g', g: 'g',
    milligram: 'mg', milligrams: 'mg', mg: 'mg', tonne: 't', tonnes: 't', ton: 't', tons: 't', t: 't',
    pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', oz: 'oz',
    stone: 'st', stones: 'st', st: 'st',
    liter: 'l', litre: 'l', liters: 'l', litres: 'l', l: 'l',
    milliliter: 'ml', millilitre: 'ml', milliliters: 'ml', millilitres: 'ml', ml: 'ml',
    'cubic meter': 'm3', 'cubic metre': 'm3', m3: 'm3',
    gallon: 'gal', gallons: 'gal', gal: 'gal', quart: 'qt', quarts: 'qt', qt: 'qt',
    pint: 'pt', pints: 'pt', pt: 'pt', cup: 'cup', cups: 'cup',
    'fluid ounce': 'floz', 'fluid ounces': 'floz', floz: 'floz',
    tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp',
    'square meter': 'm2', 'square metre': 'm2', m2: 'm2',
    'square kilometer': 'km2', 'square kilometre': 'km2', km2: 'km2',
    hectare: 'ha', hectares: 'ha', ha: 'ha', acre: 'acre', acres: 'acre',
    'square foot': 'ft2', 'square feet': 'ft2', ft2: 'ft2',
    'square mile': 'mi2', 'square miles': 'mi2', mi2: 'mi2',
    byte: 'byte', bytes: 'byte', b: 'byte', kb: 'kb', kilobyte: 'kb', kilobytes: 'kb',
    mb: 'mb', megabyte: 'mb', megabytes: 'mb', gb: 'gb', gigabyte: 'gb', gigabytes: 'gb',
    tb: 'tb', terabyte: 'tb', terabytes: 'tb', kib: 'kib', mib: 'mib', gib: 'gib', tib: 'tib',
    'm/s': 'm/s', mps: 'm/s', 'km/h': 'km/h', kph: 'km/h', mph: 'mph', knot: 'knot', knots: 'knot',
    millisecond: 'ms', milliseconds: 'ms', ms: 'ms', second: 's', seconds: 's', s: 's',
    minute: 'min', minutes: 'min', min: 'min', hour: 'h', hours: 'h', hr: 'h', hrs: 'h', h: 'h',
    day: 'day', days: 'day', week: 'week', weeks: 'week', year: 'year', years: 'year'
  };
  var TEMP = { c: 'c', celsius: 'c', '°c': 'c', degc: 'c', f: 'f', fahrenheit: 'f', '°f': 'f', degf: 'f', k: 'k', kelvin: 'k' };

  function unitOf(raw) {
    var s = String(raw || '').trim().toLowerCase().replace(/\.$/, '').replace(/\s+/g, ' ');
    return s ? (UNIT_ALIASES[s] || s) : '';
  }
  function convertTemp(v, from, to) {
    var c = from === 'c' ? v : from === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
    if (to === 'c') return c;
    if (to === 'f') return c * 9 / 5 + 32;
    return c + 273.15;
  }

  function parseCsv(text, delimiter) {
    var d = delimiter || ',';
    var rows = [], row = [], field = '', quoted = false, i = 0;
    text = String(text || '').replace(/\r\n?/g, '\n');
    while (i < text.length) {
      var ch = text.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          quoted = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { quoted = true; i++; continue; }
      if (ch === d) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    row.push(field);
    rows.push(row);
    if (rows.length && rows[rows.length - 1].every(function (c) { return c === ''; })) rows.pop();
    return rows;
  }
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function jsonToCsv(value) {
    var rows = Array.isArray(value) ? value : [value];
    if (!rows.length) return '';
    if (rows.some(function (r) { return !r || typeof r !== 'object' || Array.isArray(r); })) {
      throw new Error('JSON to CSV needs an array of objects, or one object.');
    }
    var keys = [];
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    });
    var lines = [keys.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push(keys.map(function (k) {
        var v = r[k];
        if (v != null && typeof v === 'object') v = JSON.stringify(v);
        return csvCell(v);
      }).join(','));
    });
    return lines.join('\n');
  }
  function jsonSummary(v) {
    var t = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
    var n = Array.isArray(v) ? v.length : t === 'object' ? Object.keys(v).length : 0;
    var extra = Array.isArray(v) ? n + (n === 1 ? ' item' : ' items') : t === 'object' ? n + (n === 1 ? ' key' : ' keys') : '';
    return t + (extra ? ' · ' + extra : '');
  }

  function parseColor(raw) {
    var s = String(raw || '').trim().toLowerCase();
    var m = /^#?([0-9a-f]{3})$/.exec(s);
    if (m) return [0, 1, 2].map(function (i) { return parseInt(m[1].charAt(i) + m[1].charAt(i), 16); });
    m = /^#?([0-9a-f]{6})$/.exec(s);
    if (m) return [0, 2, 4].map(function (i) { return parseInt(m[1].slice(i, i + 2), 16); });
    m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(s);
    if (m) {
      var rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (rgb.every(function (n) { return n >= 0 && n <= 255; })) return rgb;
    }
    var named = { white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], grey: [128, 128, 128], gray: [128, 128, 128], orange: [255, 165, 0], yellow: [255, 255, 0], purple: [128, 0, 128], pink: [255, 192, 203] };
    return named[s] || null;
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(function (n) {
      var v = Math.max(0, Math.min(255, Math.round(n)));
      return (v < 16 ? '0' : '') + v.toString(16);
    }).join('');
  }
  function rgbToHsl(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2, d = max - min;
    if (d) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var p = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return p.map(function (n) { return Math.round((n + m) * 255); });
  }
  function relLum(rgb) {
    var c = rgb.map(function (n) {
      var s = n / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    var l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function wcag(ratio) {
    if (ratio >= 7) return 'AAA';
    if (ratio >= 4.5) return 'AA';
    if (ratio >= 3) return 'AA large text only';
    return 'fails WCAG AA';
  }
  function mix(rgb, target, amount) {
    return rgb.map(function (n, i) { return n + (target[i] - n) * amount; });
  }

  /* ---------------- built-ins ---------------- */
  T.builtins = [
    {
      name: 'run_workspace_tests',
      icon: 'check',
      label: 'Test workspace',
      desc: 'Check the current build for JavaScript syntax errors, missing local HTML assets and unbalanced CSS braces. This is a static validation pass; it does not execute the app.',
      schema: { type: 'object', properties: {} },
      run: function () {
        var result = C.Workspace.test();
        if (result.ok) return ok('Workspace checks passed. Checked ' + result.checked + ' JavaScript/CSS files and local asset references.');
        return bad('Workspace checks found issues:\n- ' + result.issues.join('\n- '));
      }
    },
    {
      name: 'inspect_preview_runtime',
      icon: 'activity',
      label: 'Inspect preview runtime',
      desc: 'Read JavaScript runtime errors and unhandled promise rejections reported by the live workspace preview.',
      schema: { type: 'object', properties: {} },
      run: async function () {
        await new Promise(function (resolve) { setTimeout(resolve, 350); });
        var report = C.Studio && C.Studio.runtimeReport ? C.Studio.runtimeReport() : '';
        if (!report) return ok('No runtime errors have been reported by the current preview. This is not a full end-to-end test.');
        return bad('Preview runtime errors to repair:\n' + report);
      }
    },
    {
      name: 'write_file',
      icon: 'file',
      label: 'Write files',
      desc: 'Create or overwrite a file in the user\'s workspace. Use it for every file you build: HTML, CSS, JS, Python, JSON, README, .env.example.',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path, e.g. index.html or src/game.js' },
          content: { type: 'string', description: 'The complete file content.' }
        },
        required: ['path', 'content']
      },
      run: function (a) {
        var p = safePath(a.path);
        if (!p) return bad('Invalid path.');
        C.Workspace.write(p, String(a.content == null ? '' : a.content));
        return ok('Wrote ' + p + ' (' + C.state.files[p].length + ' bytes). Workspace now holds: ' +
          Object.keys(C.state.files).join(', '));
      }
    },
    {
      name: 'read_file',
      icon: 'file',
      label: 'Read files',
      desc: 'Read a file back from the workspace.',
      schema: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path']
      },
      run: function (a) {
        var p = safePath(a.path);
        var f = C.state.files[p];
        if (f == null) return bad('No file at ' + p + '. Files: ' + Object.keys(C.state.files).join(', '));
        return ok(cut(f, 40000));
      }
    },
    {
      name: 'list_files',
      icon: 'grid',
      label: 'List workspace',
      desc: 'List the files in the workspace with their sizes.',
      schema: { type: 'object', properties: {} },
      run: function () {
        var keys = Object.keys(C.state.files);
        if (!keys.length) return ok('The workspace is empty.');
        return ok(keys.map(function (k) {
          return k + ' — ' + C.state.files[k].length + ' bytes';
        }).join('\n'));
      }
    },
    {
      name: 'delete_file',
      icon: 'trash',
      label: 'Delete files',
      desc: 'Delete a file from the workspace.',
      schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      run: function (a) {
        var p = safePath(a.path);
        if (!C.state.files[p]) return bad('No file at ' + p);
        C.Workspace.remove(p);
        return ok('Deleted ' + p);
      }
    },
    {
      name: 'fetch_url',
      icon: 'globe',
      label: 'Read the web',
      desc: 'Fetch a web page or API and return it as readable text. Use it for docs, references and anything the user links.',
      schema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Full https URL' } },
        required: ['url']
      },
      run: async function (a) {
        var url = String(a.url || '').trim();
        if (!/^https?:\/\//i.test(url)) return bad('Only http(s) URLs.');
        try {
          var r = await fetch('https://r.jina.ai/' + url, { headers: { accept: 'text/plain' } });
          if (!r.ok) return bad('Could not read that page (' + r.status + ').');
          return ok(cut(await r.text(), 24000));
        } catch (e) {
          return bad('Could not read ' + url + ': ' + e.message);
        }
      }
    },
    {
      name: 'web_search',
      icon: 'search',
      label: 'Web search',
      desc: 'Search the web for current information. Returns titles, links and snippets.',
      schema: {
        type: 'object',
        properties: { query: { type: 'string' } },
        required: ['query']
      },
      run: async function (a) {
        var q = String(a.query || '').trim();
        if (!q) return bad('Empty query.');
        var sk = C.state.search || {};
        try {
          if (sk.provider === 'firecrawl') {
            var firecrawlHeaders = { 'Content-Type': 'application/json' };
            if (sk.key) firecrawlHeaders.Authorization = 'Bearer ' + sk.key;
            var fc = await fetch('https://api.firecrawl.dev/v2/search', {
              method: 'POST',
              headers: firecrawlHeaders,
              body: JSON.stringify({ query: q, limit: 6, sources: [{ type: 'web' }] })
            });
            var fcData = await fc.json().catch(function () { return {}; });
            if (!fc.ok || fcData.success === false) return bad('Firecrawl Search returned HTTP ' + fc.status + ': ' + (fcData.error || fcData.message || 'Request failed. If you are using keyless access, check its allowance; otherwise verify the API key and account limits.'));
            var fcRows = fcData.data && fcData.data.web || [];
            return ok(fcRows.map(function (row) {
              return '### ' + (row.title || 'Untitled result') + '\\n' + (row.url || '') + '\\n' + (row.description || '');
            }).join('\\n\\n') || 'Firecrawl returned no web results.');
          }
          if (sk.provider === 'tavily' && sk.key) {
            var tr = await fetch('https://api.tavily.com/search', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ api_key: sk.key, query: q, max_results: 6, search_depth: 'basic' })
            });
            if (!tr.ok) return bad('Tavily said ' + tr.status + '.');
            var tj = await tr.json();
            return ok((tj.results || []).map(function (r) {
              return '### ' + r.title + '\n' + r.url + '\n' + (r.content || '').slice(0, 500);
            }).join('\n\n') || 'No results.');
          }
          if (sk.provider === 'brave' && sk.key) {
            var br = await fetch('https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(q) + '&count=6', {
              headers: { accept: 'application/json', 'x-subscription-token': sk.key }
            });
            if (!br.ok) return bad('Brave said ' + br.status + '.');
            var bj = await br.json();
            return ok(((bj.web && bj.web.results) || []).map(function (r) {
              return '### ' + r.title + '\n' + r.url + '\n' + (r.description || '');
            }).join('\n\n') || 'No results.');
          }
          // free fallback: wikipedia index
          var u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
            '&generator=search&gsrlimit=6&prop=extracts&exintro=1&explaintext=1&gsrsearch=' +
            encodeURIComponent(q);
          var r = await fetch(u);
          if (!r.ok) return bad('Search failed (' + r.status + ').');
          var j = await r.json();
          var pages = (j.query && j.query.pages) ? Object.keys(j.query.pages).map(function (k) { return j.query.pages[k]; }) : [];
          if (!pages.length) return bad('No results. Add a Tavily or Brave key in Setup for full-web search.');
          return ok(pages.map(function (p) {
            return '### ' + p.title + '\nhttps://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')) +
              '\n' + (p.extract || '').slice(0, 600);
          }).join('\n\n'));
        } catch (e) {
          return bad('Search failed: ' + e.message);
        }
      }
    },
    {
      name: 'generate_image',
      icon: 'image',
      label: 'Image generation',
      desc: 'Generate a picture from a text prompt and get back a URL you can put straight into HTML or markdown.',
      schema: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          style: { type: 'string', description: 'optional look, e.g. neon cyberpunk, clean product shot' }
        },
        required: ['prompt']
      },
      run: function (a) {
        var p = String(a.prompt || '').trim();
        if (!p) return bad('Empty prompt.');
        var full = p + (a.style ? ', ' + a.style : '') + ', high detail';
        var url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(full) +
          '?width=1024&height=1024&nologo=true&seed=' + Math.floor(Math.random() * 1e6);
        return ok('Image URL (hot-linked, generated on demand — it may take a few seconds to appear):\n' + url +
          '\n\nUse it directly: <img src="' + url + '" alt="' + p.replace(/"/g, '') + '">');
      }
    },
    {
      name: 'scaffold',
      icon: 'box',
      label: 'Project scaffolds',
      desc: 'Start a new project in the workspace with a working skeleton: a website, a browser game, or a Discord bot.',
      schema: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['website', 'game', 'discordbot'] },
          name: { type: 'string' }
        },
        required: ['kind']
      },
      run: function (a) {
        var r = C.Workspace.scaffold(a.kind, a.name);
        return r.error ? bad(r.error) : ok(r.message);
      }
    },
    {
      name: 'date_time',
      icon: 'refresh',
      label: 'Date and time',
      desc: 'Get the current date and time in any IANA time zone, with ISO 8601, weekday, UTC offset and Unix time. Add or subtract whole days for deadlines and schedules. Uses the device clock; no API key.',
      schema: {
        type: 'object',
        properties: {
          timeZone: { type: 'string', description: 'IANA time zone, e.g. Europe/Berlin or America/New_York. Default UTC.' },
          offsetDays: { type: 'number', description: 'Optional whole days to add (7) or subtract (-3).' }
        }
      },
      run: function (a) {
        var zone = String(a.timeZone || 'UTC').trim() || 'UTC';
        var offset = Number(a.offsetDays || 0);
        if (!Number.isFinite(offset)) return bad('offsetDays must be a number.');
        if (Math.abs(offset) > 3650) return bad('offsetDays must be between -3650 and 3650.');
        offset = Math.round(offset);
        var t = Date.now() + offset * 86400000;
        var date = new Date(t);
        var dateFmt, timeFmt, offsetFmt;
        try {
          dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
          timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
          offsetFmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
        } catch (e) {
          return bad('Unknown time zone "' + zone + '". Use an IANA name such as Europe/London.');
        }
        var zoneLabel = '';
        offsetFmt.formatToParts(date).forEach(function (p) { if (p.type === 'timeZoneName') zoneLabel = p.value; });
        return ok([
          'Time zone: ' + zone + (offset ? ' · ' + offset + ' day(s) from now' : ''),
          'ISO 8601 (UTC): ' + date.toISOString(),
          'Local date: ' + dateFmt.format(date),
          'Local time: ' + timeFmt.format(date),
          'UTC offset: ' + (zoneLabel || 'unknown'),
          'Unix seconds: ' + Math.floor(t / 1000)
        ].join('\n'));
      }
    },
    {
      name: 'calculate',
      icon: 'code',
      label: 'Calculator',
      desc: 'Evaluate an arithmetic expression exactly. Supports + - * / % ^, parentheses, pi, e, tau and the functions sqrt, cbrt, abs, round, floor, ceil, min, max, pow, log, ln, exp, sin, cos, tan. It parses the input and never runs JavaScript.',
      schema: {
        type: 'object',
        properties: { expression: { type: 'string', description: 'Expression such as (1200 * 1.19) / 3 or sqrt(2) * 10^3' } },
        required: ['expression']
      },
      run: function (a) {
        var src = String(a.expression || '').trim();
        if (!src) return bad('Enter an expression.');
        try { return ok(src + ' = ' + fmtNum(evalMath(src))); }
        catch (e) { return bad(e.message); }
      }
    },
    {
      name: 'convert_units',
      icon: 'arrow',
      label: 'Unit converter',
      desc: 'Convert a value between units of length, mass, volume, area, data size, speed, time or temperature. Example: 10 km to mi, 2 lb to kg, 72 f to c, 500 mb to gib.',
      schema: {
        type: 'object',
        properties: {
          value: { type: 'number', description: 'The number to convert.' },
          from: { type: 'string', description: 'Unit to convert from, e.g. km, lb, f, gib' },
          to: { type: 'string', description: 'Unit to convert to, e.g. mi, kg, c, mb' }
        },
        required: ['value', 'from', 'to']
      },
      run: function (a) {
        var v = Number(a.value);
        if (a.value == null || a.value === '' || !Number.isFinite(v)) return bad('Enter a numeric value to convert.');
        var fromRaw = String(a.from || '').trim().toLowerCase().replace(/\s+/g, ' ');
        var toRaw = String(a.to || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!fromRaw || !toRaw) return bad('Give both a from unit and a to unit, for example km and mi.');
        var fromTemp = TEMP[fromRaw], toTemp = TEMP[toRaw];
        var out, label;
        if (fromTemp || toTemp) {
          if (!fromTemp || !toTemp) return bad('Temperature units are c, f and k. Use the same kind of unit on both sides.');
          out = convertTemp(v, fromTemp, toTemp);
          label = 'temperature';
        } else {
          var from = unitOf(fromRaw), to = unitOf(toRaw);
          var category = '', factor = 0;
          Object.keys(UNITS).some(function (k) {
            if (UNITS[k][from] != null && UNITS[k][to] != null) {
              category = k; factor = UNITS[k][from] / UNITS[k][to]; return true;
            }
            return false;
          });
          if (!category) {
            return bad('I cannot convert "' + a.from + '" to "' + a.to + '". Use length, mass, volume, area, data, speed, time or temperature units.');
          }
          out = v * factor;
          label = category;
        }
        return ok(fmtNum(v) + ' ' + fromRaw + ' = ' + fmtNum(out) + ' ' + toRaw + '\nCategory: ' + label);
      }
    },
    {
      name: 'format_data',
      icon: 'file',
      label: 'JSON and CSV',
      desc: 'Validate, pretty-print or minify JSON, convert a JSON array of objects to CSV, or convert CSV to JSON. CSV parsing handles quoted fields, escaped quotes and comma, semicolon or tab separators. Values stay as text so leading zeros survive.',
      schema: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['validate', 'pretty', 'minify', 'json_to_csv', 'csv_to_json'], description: 'What to do with the text.' },
          text: { type: 'string', description: 'The JSON or CSV content.' }
        },
        required: ['mode', 'text']
      },
      run: function (a) {
        var mode = String(a.mode || 'validate');
        var text = String(a.text == null ? '' : a.text);
        if (!text.trim()) return bad('Paste some JSON or CSV first.');
        if (text.length > 200000) return bad('Keep the input under 200,000 characters.');
        try {
          if (mode === 'json_to_csv') {
            var value = JSON.parse(text);
            var csv = jsonToCsv(value);
            return ok(cut(csv || '(empty result)', 30000));
          }
          if (mode === 'csv_to_json') {
            var firstLine = text.replace(/\r\n?/g, '\n').split('\n')[0];
            function countOutside(line, d) {
              var n = 0, q = false;
              for (var i = 0; i < line.length; i++) {
                var ch = line.charAt(i);
                if (ch === '"') {
                  if (q && line.charAt(i + 1) === '"') { i++; continue; }
                  q = !q; continue;
                }
                if (!q && ch === d) n++;
              }
              return n;
            }
            var counts = [',', ';', '\t'].map(function (d) { return { d: d, n: countOutside(firstLine, d) }; });
            counts.sort(function (x, y) { return y.n - x.n; });
            var rows = parseCsv(text, counts[0].d);
            if (rows.length < 2) return bad('CSV needs a header row and at least one data row.');
            if (rows.length > 5001) return bad('Keep the CSV under 5,000 data rows.');
            var header = rows[0].map(function (h, i) { return h.trim() || ('column_' + (i + 1)); });
            var objs = rows.slice(1).map(function (r) {
              var o = {};
              header.forEach(function (h, i) { o[h] = r[i] == null ? '' : r[i]; });
              return o;
            });
            return ok(cut(JSON.stringify(objs, null, 2), 30000));
          }
          var parsed = JSON.parse(text);
          if (mode === 'pretty') return ok(cut(JSON.stringify(parsed, null, 2), 30000));
          if (mode === 'minify') return ok(cut(JSON.stringify(parsed), 30000));
          return ok('Valid JSON · ' + jsonSummary(parsed) + ' · ' + text.length + ' characters.');
        } catch (e) {
          return bad('Could not parse the ' + (mode === 'csv_to_json' ? 'CSV' : 'JSON') + ': ' + e.message);
        }
      }
    },
    {
      name: 'color_helper',
      icon: 'palette',
      label: 'Colour helper',
      desc: 'Read a colour as hex, RGB and HSL, check WCAG contrast against black and white, compare two colours, or build a palette of tints, shades and the complementary colour. Accepts #rgb, #rrggbb, rgb(...) and common colour names.',
      schema: {
        type: 'object',
        properties: {
          color: { type: 'string', description: 'Base colour, e.g. #3b82f6 or rgb(59,130,246)' },
          mode: { type: 'string', enum: ['info', 'palette', 'contrast'], description: 'info (default), palette, or contrast with color2.' },
          color2: { type: 'string', description: 'Second colour for contrast mode.' }
        },
        required: ['color']
      },
      run: function (a) {
        var rgb = parseColor(a.color);
        if (!rgb) return bad('Enter a colour as #rgb, #rrggbb, rgb(r,g,b) or a common name.');
        var mode = String(a.mode || 'info');
        var hex = rgbToHex(rgb);
        var hsl = rgbToHsl(rgb);
        var base = 'Base ' + hex + ' · rgb(' + rgb.join(', ') + ') · hsl(' + hsl[0] + ', ' + hsl[1] + '%, ' + hsl[2] + '%)';
        if (mode === 'contrast') {
          var other = parseColor(a.color2);
          if (!other) return bad('Contrast mode needs a second colour in color2.');
          var ratio = contrastRatio(rgb, other);
          return ok(base + '\nAgainst ' + rgbToHex(other) + ': ' + fmtNum(Math.round(ratio * 100) / 100) + ':1 · ' + wcag(ratio));
        }
        if (mode === 'palette') {
          var white = [255, 255, 255], black = [0, 0, 0];
          var rows = [];
          [0.2, 0.4, 0.6, 0.8].forEach(function (n) { rows.push('tint ' + Math.round(n * 100) + '%  ' + rgbToHex(mix(rgb, white, n))); });
          [0.2, 0.4, 0.6, 0.8].forEach(function (n) { rows.push('shade ' + Math.round(n * 100) + '% ' + rgbToHex(mix(rgb, black, n))); });
          rows.push('complement  ' + rgbToHex(hslToRgb(hsl[0] + 180, hsl[1], hsl[2])));
          rows.push('complement tint 20% ' + rgbToHex(mix(hslToRgb(hsl[0] + 180, hsl[1], hsl[2]), white, 0.2)));
          return ok(base + '\n\n' + rows.join('\n') + '\n\nCSS:\n--color-base: ' + hex + ';\n--color-tint-40: ' + rgbToHex(mix(rgb, white, 0.4)) + ';\n--color-shade-40: ' + rgbToHex(mix(rgb, black, 0.4)) + ';\n--color-complement: ' + rgbToHex(hslToRgb(hsl[0] + 180, hsl[1], hsl[2])) + ';');
        }
        var blackRatio = contrastRatio(rgb, [0, 0, 0]);
        var whiteRatio = contrastRatio(rgb, [255, 255, 255]);
        return ok(base + '\n' +
          'Relative luminance: ' + fmtNum(Math.round(relLum(rgb) * 1000) / 1000) + '\n' +
          'Contrast with black: ' + fmtNum(Math.round(blackRatio * 100) / 100) + ':1 · ' + wcag(blackRatio) + '\n' +
          'Contrast with white: ' + fmtNum(Math.round(whiteRatio * 100) / 100) + ':1 · ' + wcag(whiteRatio));
      }
    },
    {
      name: 'discover_free_models',
      icon: 'grid',
      label: 'Discover free models',
      desc: 'Fetch the live OpenRouter text-chat catalog using the saved OpenRouter API key, find each currently available :free model, and add the models to Classic model picker.',
      schema: { type: 'object', properties: {} },
      run: async function () {
        try {
          var savedKey = C.keyFor({ provider: 'openrouter', keys: C.state.cfg.keys || {} });
          if (!savedKey) return bad('Connect your own OpenRouter API key in Settings first. The model catalog and model requests are provider services; Classic does not supply a shared key.');
          var res = await fetch('https://openrouter.ai/api/v1/models?output_modalities=text', {
            headers: { accept: 'application/json', authorization: 'Bearer ' + savedKey },
            cache: 'no-store'
          });
          if (!res.ok) return bad('OpenRouter model catalog returned HTTP ' + res.status + '.');
          var json = await res.json();
          var all = Array.isArray(json.data) ? json.data : [];
          var free = all.filter(function (m) {
            var id = String(m && m.id || '');
            var price = m && m.pricing || {};
            var zero = Number(price.prompt) === 0 && Number(price.completion) === 0;
            var textOutput = !m.architecture || !Array.isArray(m.architecture.output_modalities) ||
              m.architecture.output_modalities.indexOf('text') >= 0;
            var chat = !Array.isArray(m.endpoints) || m.endpoints.indexOf('/api/v1/chat/completions') >= 0;
            return id.endsWith(':free') && zero && textOutput && chat;
          });
          var unique = {};
          free.forEach(function (m) { unique[m.id] = m; });
          var models = Object.keys(unique).sort().map(function (id) { return unique[id]; });
          if (!models.length) return bad('The live catalog returned no free text chat models. Try again later.');
          C.state.cfg.lists = C.state.cfg.lists || {};
          C.state.cfg.modelDetails = C.state.cfg.modelDetails || {};
          C.state.cfg.lists.openrouter = models.map(function (m) { return m.id; });
          C.state.cfg.modelDetails.openrouter = {};
          models.forEach(function (m) {
            var supportsTools = Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
            var context = Number(m.context_length) || 0;
            C.state.cfg.modelDetails.openrouter[m.id] = {
              name: String(m.name || m.id).slice(0, 100),
              note: 'free · ' + (context ? Math.round(context / 1000) + 'K context · ' : '') +
                (supportsTools ? 'tool calling supported' : 'tool support not listed'),
              contextLength: context,
              tools: supportsTools,
              free: true
            };
          });
          C.state.cfg.freeModelsUpdatedAt = Date.now();
          C.persist();
          if (C.onModelsChanged) C.onModelsChanged();
          var toolCount = models.filter(function (m) {
            return Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
          }).length;
          var lines = models.slice(0, 100).map(function (m) {
            var supportsTools = Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
            return '- ' + (m.name || m.id) + ' — ' + m.id + (supportsTools ? ' · tools' : ' · no documented tool support');
          });
          return ok('Added ' + models.length + ' live free OpenRouter text-chat models to Classic\'s model picker (' +
            toolCount + ' advertise tool calling). Refreshed: ' + new Date(C.state.cfg.freeModelsUpdatedAt).toISOString() +
            '. A user-owned OpenRouter API key is required to send requests. Free endpoints have provider availability and rate limits; :free models are not guaranteed uptime.\n\n' +
            lines.join('\n') + (models.length > 100 ? '\n…' + (models.length - 100) + ' more are available in the picker.' : ''));
        } catch (e) {
          return bad('Could not refresh the OpenRouter catalog: ' + (e.message || 'network error') +
            '. The catalog is public, but this browser may be blocking the request.');
        }
      }
    },
    {
      name: 'inspect_public_api',
      icon: 'globe',
      label: 'Inspect public API',
      desc: 'Make a read-only HTTPS GET request to a public API endpoint and return its status, content type and a bounded response sample. No credentials or write methods are accepted.',
      schema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Public HTTPS API endpoint' } },
        required: ['url']
      },
      run: async function (a) {
        var raw = String(a.url || '').trim();
        var parsed;
        try { parsed = new URL(raw); } catch (e) { return bad('Enter a valid public HTTPS URL.'); }
        var sensitiveQuery = false;
        parsed.searchParams.forEach(function (value, key) {
          if (/(key|token|secret|auth|password)/i.test(key)) sensitiveQuery = true;
        });
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || sensitiveQuery ||
            /^(localhost|.*\.local|.*\.localhost)$/i.test(parsed.hostname) ||
            /^(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.|169\.254\.)/.test(parsed.hostname) ||
            parsed.hostname === '::1' || parsed.hostname === '[::1]' ||
            /^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname) || parsed.hostname.indexOf(':') >= 0) {
          return bad('Only public HTTPS endpoints are allowed. Private/local hosts, embedded credentials and secret query parameters are blocked.');
        }
        try {
          var res = await fetch(parsed.href, {
            method: 'GET',
            headers: { accept: 'application/json, text/plain, */*' },
            cache: 'no-store',
            redirect: 'error'
          });
          var type = res.headers.get('content-type') || 'unknown';
          var body = await res.text();
          return ok('HTTP ' + res.status + ' ' + res.statusText + '\nContent-Type: ' + type +
            '\nEndpoint: ' + parsed.origin + parsed.pathname + '\n\n' + cut(body, 12000));
        } catch (e) {
          return bad('Public API request failed: ' + e.message +
            '. The API may block browser CORS requests; use its official docs and implement the call through an appropriate server-side backend if needed.');
        }
      }
    },
    {
      name: 'consult_specialist',
      icon: 'spark',
      label: 'Model team',
      desc: 'Ask a specialist model from the user\'s model team for one focused sub-task. Roles: design (layout, look, copy), code (writing or fixing code) or review (finding bugs, gaps and risks). It returns text only. You still write the files yourself with write_file.',
      schema: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['design', 'code', 'review'] },
          task: { type: 'string', description: 'Everything the specialist needs: the goal, constraints, and any code or spec it must work from.' }
        },
        required: ['role', 'task']
      },
      run: async function (a) {
        var role = String(a.role || '');
        if (!SPECIALISTS[role]) return bad('Unknown role. Use design, code or review.');
        var task = String(a.task || '').trim();
        if (!task) return bad('Empty task.');
        var pick = ((C.state.cfg.team || {})[role]) || null;
        if (!pick || !pick.provider) return bad('No ' + role + ' specialist is set in Setup. Do this part yourself.');
        var main = C.state.cfg;
        var prov = C.PROVIDERS[pick.provider] || {};
        var keyFromSaved = C.keyFor({ provider: pick.provider, keys: main.keys || {}, key: '' });
        if (!prov.keyless && !prov.oauth && !keyFromSaved) {
          return bad('The ' + role + ' specialist (' + (prov.label || pick.provider) + ') has no key yet. Add one in Setup, or do this part yourself.');
        }
        var cfg = {
          provider: pick.provider,
          model: pick.model,
          keys: main.keys || {},
          key: '',
          base: pick.provider === main.provider ? main.base : '',
          pollinationsAppKey: main.pollinationsAppKey,
          maxTokens: main.maxTokens,
          temp: main.temp
        };
        try {
          var res = await C.Providers.run({
            cfg: cfg,
            system: SPECIALISTS[role] + '\n\n' + (C.Brain && C.Brain.sharedContext
              ? C.Brain.sharedContext({ includeTurns: true, includeWorkspace: true })
              : 'No saved shared context is available.'),
            turns: [{ role: 'user', text: 'Focused ' + role + ' task:\n' + task }],
            tools: []
          });
          var text = String(res.text || '').trim();
          if (!text) return bad('The ' + role + ' specialist returned no text.');
          return ok('[' + role + ' · ' + C.modelName(cfg) + ']\n\n' + cut(text, 30000));
        } catch (e) {
          return bad('The ' + role + ' specialist failed: ' + (e.message || 'error'));
        }
      }
    }
  ];
 
  var builtinMap = {};
  T.builtins.forEach(function (b) { builtinMap[b.name] = b; });

  /* ---------------- MCP client ---------------- */
  function serverById(id) {
    return C.state.mcp.filter(function (s) { return s.id === id; })[0];
  }

  async function rpc(server, method, params, notify) {
    var body = { jsonrpc: '2.0', method: method };
    if (!notify) body.id = ++server._rid;
    if (params !== undefined) body.params = params;

    var headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream'
    };
    Object.keys(server.headers || {}).forEach(function (k) {
      if (server.headers[k]) headers[k] = server.headers[k];
    });
    if (server.sessionId) headers['mcp-session-id'] = server.sessionId;

    var res = await fetch(server.url, {
      method: 'POST', headers: headers, body: JSON.stringify(body)
    });
    var sid = res.headers.get('mcp-session-id');
    if (sid) server.sessionId = sid;

    if (notify) return null;
    if (!res.ok) {
      var t = '';
      try { t = await res.text(); } catch (e) { }
      throw new Error('Server said ' + res.status + (t ? ' — ' + t.slice(0, 160) : ''));
    }

    var ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.indexOf('text/event-stream') >= 0) {
      var raw = await res.text();
      var want = body.id;
      var found = null;
      raw.replace(/\r/g, '').split('\n\n').forEach(function (chunk) {
        var data = chunk.split('\n').filter(function (l) { return l.slice(0, 5) === 'data:'; })
          .map(function (l) { return l.slice(5).trim(); }).join('\n');
        if (!data) return;
        try {
          var j = JSON.parse(data);
          if (j && j.id === want) found = j;
        } catch (e) { }
      });
      if (!found) throw new Error('The server returned no matching response.');
      if (found.error) throw new Error(found.error.message || 'MCP error');
      return found.result;
    }

    var json = await res.json();
    if (json.error) throw new Error(json.error.message || 'MCP error');
    return json.result;
  }

  T.connect = async function (server) {
    server.status = 'connecting';
    try {
      var init = await rpc(server, 'initialize', {
        protocolVersion: '2025-06-18',
        capabilities: { tools: {} },
        clientInfo: { name: 'Classic', version: '2.0' }
      });
      rpc(server, 'notifications/initialized', undefined, true).catch(function () { });
      var list = await rpc(server, 'tools/list', {});
      var tools = (list && list.tools) || [];
      server.tools = tools.map(function (t) {
        var raw = t.name;
        var safe = ('mcp_' + C.slug(server.name || 'srv') + '_' + String(raw).replace(/[^A-Za-z0-9_]/g, '_')).slice(0, 64);
        return {
          name: safe,
          raw: raw,
          desc: (t.description || raw) + ' (from the ' + (server.name || 'MCP') + ' connector)',
          schema: t.inputSchema && t.inputSchema.type ? t.inputSchema : { type: 'object', properties: {} }
        };
      });
      server.status = 'on';
      server.info = (init && init.serverInfo) ? init.serverInfo : null;
      server.error = '';
    } catch (e) {
      server.status = 'error';
      server.error = /Failed to fetch|NetworkError|Load failed/i.test(e.message)
        ? 'The browser could not reach it — usually CORS. The server must allow requests from this page.'
        : e.message;
      server.tools = [];
      throw e;
    }
    C.persist();
    return server.tools.length;
  };

  T.mcpTools = function () {
    var out = [];
    C.state.mcp.forEach(function (s) {
      if (s.status !== 'on') return;
      (s.tools || []).forEach(function (t) {
        out.push({
          name: t.name,
          desc: t.desc,
          schema: t.schema,
          run: async function (args) {
            var r = await rpc(s, 'tools/call', { name: t.raw, arguments: args || {} });
            var parts = ((r && r.content) || []).map(function (c) {
              if (c.type === 'text') return c.text;
              if (c.type === 'image') return '[image: ' + (c.mimeType || 'image') + ']';
              return '[' + (c.type || 'part') + ']';
            });
            return { content: cut(parts.join('\n') || 'Done.', 30000), isError: !!(r && r.isError) };
          }
        });
      });
    });
    return out;
  };

  function githubTools() {
    if (!window.GH || !GH.on || typeof GH.tools !== 'function') return [];
    try {
      return GH.tools(function (note) { if (note) C.toast(note); }).map(function (tool) {
        return {
          name: tool.name,
          desc: tool.description,
          schema: tool.inputSchema || { type: 'object', properties: {} },
          run: async function (args) {
            try { return ok(cut(await tool.execute(args || {}), 30000)); }
            catch (error) { return bad('GitHub connector: ' + (error.message || 'request failed')); }
          }
        };
      });
    } catch (error) {
      return [];
    }
  }

  T.all = function () {
    return T.builtins.concat(T.mcpTools(), githubTools());
  };

  T.call = async function (name, input) {
    var b = builtinMap[name];
    if (b) return await b.run(input || {});
    var mcp = T.mcpTools().filter(function (t) { return t.name === name; })[0];
    if (mcp) {
      try { return await mcp.run(input || {}); }
      catch (e) { return bad('Connector error: ' + e.message); }
    }
    var gh = githubTools().filter(function (t) { return t.name === name; })[0];
    if (gh) return await gh.run(input || {});
    return bad('No tool called ' + name + '.');
  };

  T.count = function () {
    return T.builtins.length + T.mcpTools().length + githubTools().length;
  };
})(window.C);
