/* ============================================================
   classic / templates — small starter pages with real previews
   Each card renders a tiny live page in its own lazy iframe.
   No project copy is made per card; the full files are written
   only when you tap one.
   ============================================================ */
(function (C) {
  'use strict';

  function demo(body, css) {
    return '<!doctype html><meta charset="utf-8"><style>' +
      'html,body{margin:0;height:100%;overflow:hidden;font-family:-apple-system,system-ui,sans-serif}' +
      (css || '') +
      '</style><body>' + body + '</body>';
  }

  var LIST = [
    {
      id: 'landing',
      name: 'Landing page',
      note: 'Hero, one accent, a clear call to action.',
      kind: 'website',
      prompt: 'Build out the landing page scaffold into a real product page with strong copy.',
      demo: demo(
        '<div class="w"><span class="k">NEW</span><h1>Build it in one chat</h1><p>A clean start for a product page.</p><b class="b">Start free</b></div>',
        '.w{height:100%;display:flex;flex-direction:column;justify-content:center;gap:10px;padding:18px;background:radial-gradient(80% 80% at 70% 20%,#1b2030,#07080f);color:#eef1fb}' +
        '.k{font:600 8px/1 ui-monospace,monospace;letter-spacing:.16em;color:#9de5ef}' +
        'h1{margin:0;font-size:22px;line-height:1.1;letter-spacing:-.03em}' +
        'p{margin:0;font-size:10px;color:#8b93ad}' +
        '.b{align-self:flex-start;margin-top:4px;padding:7px 12px;border-radius:8px;background:linear-gradient(100deg,#8b5cf6,#22d3ee);color:#07080f;font-size:10px}'
      )
    },
    {
      id: 'portfolio',
      name: 'Portfolio',
      note: 'Big type, project grid, about block.',
      prompt: 'Turn the portfolio scaffold into a real portfolio for me. Ask what I do first if it is unclear.',
      files: {
        'index.html': '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portfolio</title><link rel="stylesheet" href="style.css"></head>\n<body><header><h1>Your name</h1><p>Designer · Maker</p></header><main><section class="grid"><a class="p" href="#">Project one</a><a class="p" href="#">Project two</a><a class="p" href="#">Project three</a><a class="p" href="#">Project four</a></section><section class="about"><h2>About</h2><p>Two sentences about your work and how to reach you.</p></section></main></body></html>',
        'style.css': 'html{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font-family:-apple-system,system-ui,sans-serif;background:#08090e;color:#eef1fb}header{padding:48px 24px 24px}h1{font-size:clamp(36px,8vw,72px);line-height:.95;letter-spacing:-.04em;margin:0}p{color:#8b93ad}main{padding:0 24px 64px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.p{display:flex;align-items:flex-end;min-height:180px;padding:16px;border-radius:14px;border:1px solid #232735;background:linear-gradient(160deg,#151a26,#0b0d14);color:#eef1fb;text-decoration:none;font-weight:600}.p:hover{border-color:#9de5ef}.about{margin-top:40px;max-width:46ch}'
      },
      demo: demo(
        '<div class="h"><h1>Your name</h1><p>Designer · Maker</p></div><div class="g"><i></i><i></i><i></i><i></i></div>',
        'body{padding:14px;background:#08090e;color:#eef1fb}' +
        'h1{margin:0;font-size:20px;letter-spacing:-.04em}p{margin:2px 0 10px;font-size:9px;color:#8b93ad}' +
        '.g{display:grid;grid-template-columns:1fr 1fr;gap:6px}.g i{display:block;height:44px;border-radius:7px;border:1px solid #232735;background:linear-gradient(160deg,#151a26,#0b0d14)}'
      )
    },
    {
      id: 'pricing',
      name: 'Pricing page',
      note: 'Three tiers and a comparison row.',
      prompt: 'Turn the pricing scaffold into a real pricing page with copy that matches my product.',
      files: {
        'index.html': '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pricing</title><link rel="stylesheet" href="style.css"></head>\n<body><main><h1>Simple pricing</h1><p class="sub">Start free. Upgrade when you grow.</p><section class="tiers"><article class="t"><h2>Free</h2><b>$0</b><ul><li>One project</li><li>Community support</li></ul><a href="#">Start</a></article><article class="t hot"><h2>Pro</h2><b>$12</b><ul><li>Unlimited projects</li><li>Priority support</li></ul><a href="#">Choose Pro</a></article><article class="t"><h2>Team</h2><b>$40</b><ul><li>Five members</li><li>Shared workspace</li></ul><a href="#">Choose Team</a></article></section></main></body></html>',
        'style.css': 'html{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font-family:-apple-system,system-ui,sans-serif;background:#07080f;color:#eef1fb}main{padding:48px 24px;max-width:1040px;margin:0 auto}h1{font-size:clamp(30px,6vw,48px);letter-spacing:-.04em;margin:0}.sub{color:#8b93ad;margin:8px 0 28px}.tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.t{padding:20px;border:1px solid #232735;border-radius:16px;background:#0d0f16}.t.hot{border-color:#9de5ef}.t h2{font-size:13px;margin:0 0 6px;color:#9aa3bd}.t b{font-size:30px;letter-spacing:-.03em}.t ul{padding-left:16px;color:#8b93ad;font-size:13px;line-height:1.7}.t a{display:inline-block;margin-top:8px;color:#9de5ef;font-weight:600;text-decoration:none;font-size:13px}'
      },
      demo: demo(
        '<h1>Simple pricing</h1><div class="t"><b>$0</b><div class="t hot"><b>$12</b></div><div class="t"><b>$40</b></div></div>',
        'body{padding:14px;background:#07080f;color:#eef1fb}h1{margin:0 0 8px;font-size:16px;letter-spacing:-.03em}' +
        '.t{display:inline-block;width:30%;margin-right:3%;padding:8px;border:1px solid #232735;border-radius:8px;background:#0d0f16;font-size:12px}' +
        '.t.hot{border-color:#9de5ef}'
      )
    },
    {
      id: 'docs',
      name: 'Docs page',
      note: 'Sidebar, article, code block.',
      prompt: 'Turn the docs scaffold into real documentation for my project.',
      files: {
        'index.html': '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Docs</title><link rel="stylesheet" href="style.css"></head>\n<body><aside><b>Docs</b><nav><a href="#" class="on">Getting started</a><a href="#">Install</a><a href="#">API</a><a href="#">FAQ</a></nav></aside><main><h1>Getting started</h1><p>Everything you need to run this project in five minutes.</p><pre><code>npm install\nnpm start</code></pre><h2>Next steps</h2><p>Add your own pages here.</p></main></body></html>',
        'style.css': 'html{color-scheme:dark}*{box-sizing:border-box}body{margin:0;display:grid;grid-template-columns:200px 1fr;min-height:100vh;font-family:-apple-system,system-ui,sans-serif;background:#08090e;color:#eef1fb}aside{padding:24px 18px;border-right:1px solid #1e2230}nav{display:flex;flex-direction:column;gap:6px;margin-top:16px}nav a{color:#8b93ad;text-decoration:none;font-size:13px;padding:6px 8px;border-radius:7px}nav a.on{background:#141824;color:#eef1fb}main{padding:36px;max-width:70ch}h1{margin:0 0 8px;letter-spacing:-.03em}p{color:#8b93ad;line-height:1.6}pre{padding:14px;border-radius:10px;background:#0d1018;border:1px solid #1e2230;overflow:auto;font-size:12px}@media (max-width:640px){body{grid-template-columns:1fr}aside{border-right:0;border-bottom:1px solid #1e2230}}'
      },
      demo: demo(
        '<div class="s"><b>Docs</b><i class="on"></i><i></i><i></i></div><div class="m"><h2>Getting started</h2><p>Everything you need.</p><pre>npm start</pre></div>',
        'body{display:grid;grid-template-columns:64px 1fr;background:#08090e;color:#eef1fb;font-size:9px}' +
        '.s{padding:10px 8px;border-right:1px solid #1e2230;display:flex;flex-direction:column;gap:5px}.s b{font-size:9px}.s i{display:block;height:9px;border-radius:3px;background:#1a1f2b}.s i.on{background:#2b3242}' +
        '.m{padding:10px}h2{margin:0;font-size:11px}p{margin:3px 0 6px;color:#8b93ad}pre{margin:0;padding:5px;border:1px solid #1e2230;border-radius:4px;font-size:8px}'
      )
    },
    {
      id: 'game',
      name: 'Browser game',
      note: 'Canvas loop, score, keyboard and tap.',
      kind: 'game',
      prompt: 'Build out the game scaffold into something genuinely fun with scoring and polish.',
      demo: demo(
        '<canvas id="c"></canvas><span class="hud">score 0</span><i class="dot"></i>',
        'body{background:#06070d;overflow:hidden}canvas{display:block;width:100%;height:100%}' +
        '.hud{position:absolute;left:10px;bottom:8px;color:#9aa3bd;font:8px ui-monospace,monospace}' +
        '.dot{position:absolute;left:50%;top:55%;width:26px;height:26px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 38% 34%,#9df6ff,#8b5cf6 55%,#f472d0)}'
      )
    },
    {
      id: 'bot',
      name: 'Discord bot',
      note: 'Slash commands, dotenv, README.',
      kind: 'discordbot',
      prompt: 'Build out the Discord bot scaffold with proper slash commands and a README.',
      demo: demo(
        '<div class="chat"><div class="msg"><b>Bot</b><span>/ping</span><p>Pong — 42ms</p></div><div class="msg"><b>You</b><span>/help</span><p>Lists every command.</p></div><div class="inp">Message #general</div></div>',
        'body{background:#0b0d13;color:#eef1fb;padding:12px;font-size:9px}' +
        '.msg{display:flex;flex-direction:column;gap:2px;margin-bottom:8px}.msg b{font-size:8px;color:#9de5ef}.msg span{color:#586074;font-family:ui-monospace,monospace;font-size:8px}' +
        '.msg p{margin:0;padding:6px 8px;border-radius:6px;background:#151a24;color:#c9d1e2}' +
        '.inp{margin-top:10px;padding:7px 9px;border-radius:6px;border:1px solid #232a38;color:#586074}'
      )
    }
  ];

  function use(id) {
    var t = LIST.filter(function (x) { return x.id === id; })[0];
    if (!t) return '';
    if (t.kind) {
      var r = C.Workspace.scaffold(t.kind);
      if (r && r.error) { C.toast(r.error); return ''; }
    } else if (t.files) {
      Object.keys(t.files).forEach(function (k) { C.state.files[k] = t.files[k]; });
      C.state.proj = t.name;
      C.persist();
      if (C.Workspace && C.Workspace.saveVersion) C.Workspace.saveVersion('Created ' + t.name);
      if (C.Studio && C.Studio.recordProject) C.Studio.recordProject();
      if (C.onFilesChanged) C.onFilesChanged();
    }
    C.UI.closeSheet();
    if (C.UI.refreshPreview) C.UI.refreshPreview();
    C.UI.showView('build');
    setTimeout(function () {
      C.UI.showView('chat');
      var input = document.getElementById('in');
      if (input) { input.value = t.prompt; input.focus(); }
    }, 250);
    C.toast(t.name + ' is in the workspace.');
    return t.name;
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Small starts'));
    sheet.appendChild(C.el('p', 'sd', 'Six small projects you can open and change. Each card shows the real page at a small size. Tap one to put its files in the workspace.'));
    var grid = C.el('div', 'tpl-grid');
    sheet.appendChild(grid);

    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var card = entry.target;
          io.unobserve(card);
          mount(card);
        });
      }, { root: sheet, rootMargin: '80px' });
    }

    // Each preview is one small page, laid out at 390 px wide (a phone) and scaled
    // to the card. That keeps the render real and cheap.
    function fit(frame) {
      var f = frame.querySelector('iframe');
      if (!f) return;
      var w = frame.clientWidth;
      if (!w) return;
      var s = w / 390;
      f.style.width = '390px';
      f.style.height = Math.round((frame.clientHeight || 132) / s) + 'px';
      f.style.transform = 'scale(' + s + ')';
    }

    function relayout() {
      if (!sheet.isConnected) { window.removeEventListener('resize', relayout); return; }
      grid.querySelectorAll('.tpl-frame').forEach(fit);
    }
    window.addEventListener('resize', relayout);

    function mount(card) {
      var frame = card.querySelector('.tpl-frame');
      if (!frame || frame.querySelector('iframe')) return;
      var t = LIST.filter(function (x) { return x.id === card.dataset.id; })[0];
      if (!t) return;
      var f = document.createElement('iframe');
      f.setAttribute('sandbox', '');
      f.setAttribute('tabindex', '-1');
      f.setAttribute('aria-hidden', 'true');
      f.setAttribute('title', t.name + ' preview');
      f.srcdoc = t.demo;
      frame.appendChild(f);
      fit(frame);
      frame.classList.add('ready');
    }

    LIST.forEach(function (t) {
      var card = C.el('button', 'tpl-card');
      card.type = 'button';
      card.dataset.id = t.id;
      card.setAttribute('aria-label', 'Start from ' + t.name);
      var frame = C.el('div', 'tpl-frame');
      frame.appendChild(C.el('span', 'tpl-wait', 'Loading preview'));
      card.appendChild(frame);
      var meta = C.el('div', 'tpl-meta');
      meta.appendChild(C.el('b', null, t.name));
      meta.appendChild(C.el('span', 'hx-sub', t.note));
      card.appendChild(meta);
      card.onclick = function () { use(t.id); };
      grid.appendChild(card);
      if (io) io.observe(card); else mount(card);
    });

    sheet.appendChild(C.el('p', 'lm-foot', 'Previews are small live pages in a sandbox. The full starter is written only when you tap a card. Nothing is sent to a model until you send a message.'));

    var acts = C.el('div', 'sact');
    var done = C.el('button', 'btn ghost', 'Close');
    done.type = 'button';
    done.onclick = function () { if (io) io.disconnect(); window.removeEventListener('resize', relayout); C.UI.closeSheet(); };
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  C.Templates = { list: function () { return LIST.slice(); }, open: open, use: use };
})(window.C);
