/* ============================================================
   classic / workspace — virtual files, live preview, zip export
   ============================================================ */
(function (C) {
  'use strict';

  var W = C.Workspace = {};

  function versionKey(projectName) {
    var workspace = C.load('studioWorkspace', 'build-lab');
    return 'studioVersions:' + C.slug(workspace + '-' + (projectName || C.state.proj || 'untitled-project'));
  }
  W.versions = function (projectName) {
    var rows = C.load(versionKey(projectName), []);
    return Array.isArray(rows) ? rows : [];
  };
  W.saveVersion = function (label) {
    var files = JSON.parse(JSON.stringify(C.state.files || {}));
    var rows = W.versions();
    var encoded = JSON.stringify(files);
    if (rows.length && JSON.stringify(rows[rows.length - 1].files || {}) === encoded) return rows[rows.length - 1];
    var row = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), label: String(label || 'Saved version'), files: files, project: C.state.proj || 'Untitled project' };
    rows.push(row);
    try {
      C.save(versionKey(), rows.slice(-12));
    } catch (error) {
      try { C.save(versionKey(), rows.slice(-4)); }
      catch (storageError) { C.toast('Version history is full. Export a backup from Studio before continuing.'); }
    }
    return row;
  };
  W.restoreVersion = function (id, projectName) {
    var row = W.versions(projectName).filter(function (item) { return item.id === id; })[0];
    if (!row) return false;
    if (projectName) C.state.proj = projectName;
    W.saveVersion('Before restoring ' + row.label);
    C.state.files = JSON.parse(JSON.stringify(row.files || {}));
    C.persist();
    if (C.onFilesChanged) C.onFilesChanged();
    if (C.Studio && C.Studio.recordProject) C.Studio.recordProject();
    return true;
  };
  W.compareVersion = function (id, projectName) {
    var row = W.versions(projectName).filter(function (item) { return item.id === id; })[0];
    if (!row) return 'That version is no longer available.';
    var before = row.files || {}, after = C.state.files || {};
    var paths = Array.from(new Set(Object.keys(before).concat(Object.keys(after)))).sort();
    var changed = paths.filter(function (path) { return before[path] !== after[path]; });
    if (!changed.length) return 'This version matches the current workspace.';
    return changed.map(function (path) {
      if (before[path] == null) return '+ ' + path + ' (new file)';
      if (after[path] == null) return '− ' + path + ' (removed file)';
      return '~ ' + path + ' (' + before[path].length + ' → ' + after[path].length + ' characters)';
    }).join('\n');
  };
  W.test = function () {
    var paths = W.paths(), entry = W.entry(), issues = [], checked = 0;
    if (!entry) issues.push('No HTML entry file was found.');
    paths.forEach(function (path) {
      var source = String(C.state.files[path] || '');
      if (/\.m?js$/i.test(path)) {
        checked++;
        try { new Function(source); } catch (error) { issues.push(path + ': ' + error.message); }
      } else if (/\.css$/i.test(path)) {
        checked++;
        var braces = 0;
        for (var i = 0; i < source.length; i++) {
          if (source.charAt(i) === '{') braces++;
          if (source.charAt(i) === '}') braces--;
          if (braces < 0) break;
        }
        if (braces !== 0) issues.push(path + ': unbalanced CSS braces.');
      }
    });
    if (entry) {
      var html = String(C.state.files[entry] || '');
      var refs = [];
      html.replace(/(?:src|href)\s*=\s*["']([^"']+)["']/gi, function (_, ref) { refs.push(ref); return _; });
      refs.forEach(function (ref) {
        if (/^(?:https?:|data:|\/\/|#|mailto:|tel:)/i.test(ref)) return;
        var clean = ref.split('?')[0].split('#')[0].replace(/^\.\//, '');
        if (clean && C.state.files[clean] == null && !Object.keys(C.state.files).some(function (p) { return p.split('/').pop() === clean.split('/').pop(); })) {
          issues.push(entry + ': missing local asset ' + clean);
        }
      });
    }
    return { ok: issues.length === 0, checked: checked, issues: issues };
  };

  W.write = function (path, content) {
    var next = String(content);
    if (C.state.files[path] != null && C.state.files[path] !== next) W.saveVersion('Before editing ' + path);
    C.state.files[path] = next;
    C.save('touched', Date.now());
    C.persist();
    W.saveVersion('Updated ' + path);
    if (C.Studio && C.Studio.recordProject) C.Studio.recordProject(path);
    if (C.onFilesChanged) C.onFilesChanged();
    return path;
  };
  W.read = function (path) { return C.state.files[path]; };
  W.remove = function (path) {
    if (C.state.files[path] != null) W.saveVersion('Before removing ' + path);
    delete C.state.files[path];
    C.persist();
    W.saveVersion('Removed ' + path);
    if (C.onFilesChanged) C.onFilesChanged();
  };
  W.clear = function () {
    if (Object.keys(C.state.files || {}).length) W.saveVersion('Before clearing workspace');
    C.state.files = {};
    C.persist();
    W.saveVersion('Cleared workspace');
    if (C.onFilesChanged) C.onFilesChanged();
  };
  W.paths = function () {
    return Object.keys(C.state.files).sort(function (a, b) {
      var ai = /\.html?$/i.test(a) ? 0 : 1, bi = /\.html?$/i.test(b) ? 0 : 1;
      return ai - bi || a.localeCompare(b);
    });
  };
  W.entry = function () {
    var ps = Object.keys(C.state.files);
    if (!ps.length) return '';
    if (C.state.files['index.html'] != null) return 'index.html';
    var html = ps.filter(function (p) { return /\.html?$/i.test(p); })[0];
    return html || '';
  };

  function resolve(ref) {
    var p = String(ref || '').replace(/^\.\//, '').replace(/^\//, '').split('?')[0].split('#')[0];
    if (C.state.files[p] != null) return p;
    var base = p.split('/').pop();
    var hit = Object.keys(C.state.files).filter(function (k) {
      return k === base || k.split('/').pop() === base;
    })[0];
    return hit || '';
  }

  /* inline local css/js so a multi-file project runs in one iframe */
  W.assemble = function () {
    var entry = W.entry();
    if (!entry) return '';
    var html = C.state.files[entry] || '';

    html = html.replace(/<link\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi, function (m, href) {
      if (/^https?:|^data:|^\/\//i.test(href)) return m;
      var f = resolve(href);
      return f ? '<style>\n' + C.state.files[f] + '\n</style>' : m;
    });

    html = html.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi, function (m, src) {
      if (/^https?:|^\/\//i.test(src)) return m;
      var f = resolve(src);
      if (!f) return m;
      return '<script>\n' + C.state.files[f].replace(/<\/script>/gi, '<\\/script>') + '\n<' + '/script>';
    });

    // Report real preview runtime failures to the parent so Classic can inspect and repair them.
    var runtimeScript = '<script>(function(){function report(kind,message,source,line,column,stack){try{window.parent.postMessage({type:"classic:runtime-error",payload:{kind:kind,message:String(message||"Unknown runtime error").slice(0,1200),source:String(source||"").slice(0,500),line:line||0,column:column||0,stack:String(stack||"").slice(0,1800),at:Date.now()}},"*");}catch(e){}}' +
      'window.addEventListener("error",function(e){report("error",e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack);});' +
      'window.addEventListener("unhandledrejection",function(e){var r=e.reason;report("unhandled rejection",r&&r.message||r,"",0,0,r&&r.stack);});})();<' + '/script>';
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, runtimeScript + '</body>');
    else html += runtimeScript;

    // Optional visual selection layer. It posts a selector and safe element metadata to the parent;
    // it never changes the user's project source.
    if (C.Studio && C.Studio.visualEditEnabled) {
      var visualScript = '<script>(function(){' +
        'var style=document.createElement("style");style.textContent="html.classic-visual-edit *{cursor:crosshair!important}html.classic-visual-edit *:hover{outline:2px solid #9de5ef!important;outline-offset:2px!important}";document.documentElement.classList.add("classic-visual-edit");document.head.appendChild(style);' +
        'function selector(el){if(el.id)return "#"+el.id;var parts=[];while(el&&el.nodeType===1&&el!==document.body){var tag=el.tagName.toLowerCase();var part=tag;if(el.classList&&el.classList.length)part+="."+Array.from(el.classList).slice(0,2).join(".");var sib=el.parentElement?Array.from(el.parentElement.children).filter(function(x){return x.tagName===el.tagName;}):[];if(sib.length>1)part+=":nth-of-type("+(sib.indexOf(el)+1)+")";parts.unshift(part);el=el.parentElement;if(parts.length>5)break;}return parts.join(" > ");}' +
        'document.addEventListener("click",function(e){if(!document.documentElement.classList.contains("classic-visual-edit"))return;var el=e.target.closest("body *");if(!el||/^(SCRIPT|STYLE|HTML|BODY)$/.test(el.tagName))return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();var cs=getComputedStyle(el);window.parent.postMessage({type:"classic:visual-select",payload:{selector:selector(el),tag:el.tagName.toLowerCase(),text:(el.innerText||el.textContent||"").trim().slice(0,180),styles:{color:cs.color,background:cs.backgroundColor,fontSize:cs.fontSize,width:cs.width,height:cs.height}}},"*");},true);})();<' + '/script>';
      if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, visualScript + '</body>');
      else html += visualScript;
    }

    // inline local images as data urls where we have them as text (rare) — leave others alone
    return html;
  };

  /* ---------------- zip (store, no deps) ---------------- */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function dosTime(d) {
    return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2)) & 0xFFFF;
  }
  function dosDate(d) {
    return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  }

  W.zip = function () {
    var enc = new TextEncoder();
    var paths = Object.keys(C.state.files);
    if (!paths.length) return null;
    var now = new Date();
    var t = dosTime(now), dt = dosDate(now);
    var locals = [], centrals = [], offset = 0;

    paths.forEach(function (path) {
      var data = enc.encode(C.state.files[path]);
      var name = enc.encode(path);
      var crc = crc32(data);

      var lh = new Uint8Array(30 + name.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);   // utf8 names
      dv.setUint16(8, 0, true);        // stored
      dv.setUint16(10, t, true);
      dv.setUint16(12, dt, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      lh.set(name, 30);

      locals.push(lh, data);

      var ch = new Uint8Array(46 + name.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, t, true);
      cv.setUint16(14, dt, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);
      centrals.push(ch);

      offset += lh.length + data.length;
    });

    var centralSize = centrals.reduce(function (n, c) { return n + c.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, paths.length, true);
    ev.setUint16(10, paths.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    var all = locals.concat(centrals, [eocd]);
    var total = all.reduce(function (n, a) { return n + a.length; }, 0);
    var out = new Uint8Array(total);
    var at = 0;
    all.forEach(function (a) { out.set(a, at); at += a.length; });
    return new Blob([out], { type: 'application/zip' });
  };

  W.downloadStandalone = function () {
    var html = W.assemble();
    if (!html) { C.toast('Nothing to export yet'); return; }
    var name = C.slug(C.state.proj || 'classic-project') + '.html';
    var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.toast('Playable HTML exported');
  };

  W.download = function () {
    var blob = W.zip();
    if (!blob) { C.toast('Nothing to export yet'); return; }
    var name = C.slug(C.state.proj || 'classic-project') + '.zip';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.toast('Exported ' + name);
  };

  /* ---------------- scaffolds ---------------- */
  var SITE = {
    'index.html': [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>New site</title>',
      '<link rel="stylesheet" href="style.css">',
      '</head>',
      '<body>',
      '  <main class="wrap">',
      '    <h1>Hello from Classic</h1>',
      '    <p>Edit these files in the workspace, or ask Classic to build it out.</p>',
      '    <button id="go">Click me</button>',
      '  </main>',
      '  <script src="app.js"></' + 'script>',
      '</body>',
      '</html>'
    ].join('\n'),
    'style.css': [
      ':root{color-scheme:dark}',
      '*{box-sizing:border-box}',
      'body{margin:0;min-height:100vh;display:grid;place-items:center;',
      '  font-family:-apple-system,system-ui,sans-serif;background:#07080f;color:#eef1fb}',
      '.wrap{text-align:center;padding:40px}',
      'h1{font-size:40px;margin:0 0 10px;letter-spacing:-.03em;',
      '  background:linear-gradient(100deg,#8b5cf6,#22d3ee);-webkit-background-clip:text;background-clip:text;color:transparent}',
      'p{color:#8b93ad;margin:0 0 24px}',
      'button{padding:12px 22px;border:0;border-radius:12px;font-size:15px;font-weight:600;',
      '  cursor:pointer;background:linear-gradient(100deg,#8b5cf6,#22d3ee);color:#07080f}'
    ].join('\n'),
    'app.js': [
      'document.getElementById("go").addEventListener("click", function () {',
      '  this.textContent = "It works";',
      '});'
    ].join('\n')
  };

  var GAME = {
    'index.html': [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">',
      '<title>New game</title>',
      '<style>',
      'html,body{margin:0;height:100%;background:#06070d;overflow:hidden;touch-action:none}',
      'canvas{display:block;width:100%;height:100%}',
      '#hud{position:fixed;inset:auto 0 0 0;padding:14px;color:#9aa3bd;',
      '  font:12px ui-monospace,monospace;display:flex;justify-content:space-between;pointer-events:none}',
      '</style>',
      '</head>',
      '<body>',
      '<canvas id="c"></canvas>',
      '<div id="hud"><span id="score">score 0</span><span>tap / space</span></div>',
      '<script src="game.js"></' + 'script>',
      '</body>',
      '</html>'
    ].join('\n'),
    'game.js': [
      'const c = document.getElementById("c"), x = c.getContext("2d");',
      'let W = 0, H = 0, score = 0;',
      'function fit() {',
      '  const d = window.devicePixelRatio || 1;',
      '  W = c.clientWidth; H = c.clientHeight;',
      '  c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);',
      '}',
      'addEventListener("resize", fit); fit();',
      'const p = { x: 0, y: 0, r: 16 };',
      'function reset() { p.x = W / 2; p.y = H * 0.65; score = 0; }',
      'reset();',
      'function tap() {',
      '  score++;',
      '  document.getElementById("score").textContent = "score " + score;',
      '  p.x = 40 + Math.random() * Math.max(1, W - 80);',
      '  p.y = 60 + Math.random() * Math.max(1, H - 160);',
      '}',
      'addEventListener("pointerdown", tap);',
      'addEventListener("keydown", e => { if (e.code === "Space") { e.preventDefault(); tap(); } });',
      'const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() }));',
      'function loop(t) {',
      '  x.clearRect(0, 0, W, H);',
      '  for (const s of stars) {',
      '    x.globalAlpha = 0.25 + s.s * 0.5;',
      '    x.fillStyle = "#8b93ad";',
      '    x.fillRect(s.x * W, s.y * H, 1.5, 1.5);',
      '  }',
      '  x.globalAlpha = 1;',
      '  const g = x.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);',
      '  g.addColorStop(0, "#9df6ff"); g.addColorStop(0.55, "#8b5cf6"); g.addColorStop(1, "#f472d0");',
      '  x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill();',
      '  requestAnimationFrame(loop);',
      '}',
      'requestAnimationFrame(loop);'
    ].join('\n')
  };

  var BOT = {
    'package.json': JSON.stringify({
      name: 'classic-discord-bot',
      version: '1.0.0',
      private: true,
      type: 'commonjs',
      main: 'index.js',
      scripts: { start: 'node index.js', deploy: 'node deploy-commands.js' },
      dependencies: { 'discord.js': '^14.16.3', dotenv: '^16.4.5' }
    }, null, 2),
    '.env.example': [
      '# copy to .env and fill in',
      'DISCORD_TOKEN=your-bot-token',
      'CLIENT_ID=your-application-id',
      'GUILD_ID=optional-test-server-id'
    ].join('\n'),
    'index.js': [
      'require("dotenv").config();',
      'const { Client, GatewayIntentBits, Events } = require("discord.js");',
      '',
      'const client = new Client({',
      '  intents: [',
      '    GatewayIntentBits.Guilds,',
      '    GatewayIntentBits.GuildMessages,',
      '    GatewayIntentBits.MessageContent',
      '  ]',
      '});',
      '',
      'client.once(Events.ClientReady, c => {',
      '  console.log(`Online as ${c.user.tag}`);',
      '});',
      '',
      'client.on(Events.InteractionCreate, async i => {',
      '  if (!i.isChatInputCommand()) return;',
      '  if (i.commandName === "ping") {',
      '    await i.reply({ content: `Pong — ${client.ws.ping}ms`, ephemeral: true });',
      '  }',
      '});',
      '',
      'client.login(process.env.DISCORD_TOKEN);'
    ].join('\n'),
    'deploy-commands.js': [
      'require("dotenv").config();',
      'const { REST, Routes, SlashCommandBuilder } = require("discord.js");',
      '',
      'const commands = [',
      '  new SlashCommandBuilder().setName("ping").setDescription("Check the bot is alive")',
      '].map(c => c.toJSON());',
      '',
      'const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);',
      '',
      '(async () => {',
      '  const route = process.env.GUILD_ID',
      '    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)',
      '    : Routes.applicationCommands(process.env.CLIENT_ID);',
      '  await rest.put(route, { body: commands });',
      '  console.log("Slash commands registered.");',
      '})();'
    ].join('\n'),
    'README.md': [
      '# Classic Discord bot',
      '',
      '1. Create an app at https://discord.com/developers/applications and add a Bot.',
      '2. Copy `.env.example` to `.env` and paste the bot token and application id.',
      '3. `npm install`',
      '4. `npm run deploy` — registers the slash commands.',
      '5. `npm start` — the bot comes online.',
      '',
      'Invite it with the `bot` and `applications.commands` scopes.'
    ].join('\n')
  };

  W.scaffold = function (kind, name) {
    var set, label;
    if (kind === 'game') { set = GAME; label = 'Browser game'; }
    else if (kind === 'discordbot' || kind === 'bot') { set = BOT; label = 'Discord bot'; }
    else if (kind === 'website' || kind === 'site') { set = SITE; label = 'Website'; }
    else return { error: 'Unknown kind: ' + kind };

    Object.keys(set).forEach(function (k) { C.state.files[k] = set[k]; });
    C.state.proj = name || label;
    C.persist();
    W.saveVersion('Created ' + label);
    if (C.Studio && C.Studio.recordProject) C.Studio.recordProject();
    if (C.onFilesChanged) C.onFilesChanged();
    return {
      message: label + ' scaffolded in the workspace: ' + Object.keys(set).join(', ') +
        (kind === 'discordbot'
          ? '. A bot runs on Node, not in the browser — build it here, export the zip, then `npm install && npm start` on a host.'
          : '. It runs live in the preview.')
    };
  };
})(window.C);
