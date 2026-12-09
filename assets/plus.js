(function (C) {
  'use strict';

  var S = C.state;
  var el = C.el;

  var PROMPTS = [
    { c: 'Sites', t: 'One-page studio site', p: 'Build a one-page site for a two-person design studio. Give it a short intro, three recent projects, a services list and one contact button. Quiet layout, real copy.' },
    { c: 'Sites', t: 'Bakery menu page', p: 'Build a bakery site with today’s menu, opening hours, allergen notes and a map link. Warm paper feel, works on a phone.' },
    { c: 'Sites', t: 'Docs starter', p: 'Build a documentation site with a left index, a search field, three sample pages and code blocks. Calm type, no clutter.' },
    { c: 'Sites', t: 'Single event page', p: 'Build one event page: date, place, schedule, speakers and a register button. Clear order, readable on a phone.' },
    { c: 'Sites', t: 'Personal home page', p: 'Build a personal home page: one portrait area, two short paragraphs, a list of work and a contact line. No invented claims.' },
    { c: 'Sites', t: 'Pricing page', p: 'Build a pricing page with three plans, a feature table and six common questions. Plain words, no fake discounts.' },
    { c: 'Games', t: 'Tap to dodge', p: 'Make a small game where you dodge falling blocks with one thumb. Score, best score, restart and one line of help.' },
    { c: 'Games', t: 'Merge tiles', p: 'Make a merge puzzle on a 4 by 4 grid with swipe and arrow keys, smooth tile motion and a restart.' },
    { c: 'Games', t: 'Word chain', p: 'Make a word game where each answer starts with the last letter of the word before it. Add a timer and a score.' },
    { c: 'Games', t: 'Side runner', p: 'Make a side-scrolling runner with jumps, coins, rising speed and a saved best score.' },
    { c: 'Games', t: 'Memory pairs', p: 'Make a memory game with 8 pairs, a move counter and a simple win screen.' },
    { c: 'Games', t: 'Small tower defence', p: 'Make a small tower defence on a grid: three tower types, five waves and one upgrade path.' },
    { c: 'Bots', t: 'Welcome bot', p: 'Build a Discord bot that greets new members, posts a short rules message and logs joins to a channel. Include setup steps.' },
    { c: 'Bots', t: 'Reminder bot', p: 'Build a Discord bot with /remind that keeps the times and posts each reminder in the same channel.' },
    { c: 'Bots', t: 'Poll bot', p: 'Build a Discord bot with /poll that adds number reactions and closes with a count.' },
    { c: 'Bots', t: 'Help tickets', p: 'Build a Discord bot with a button that opens a private thread for help, plus a close button that saves a transcript.' },
    { c: 'Bots', t: 'Rank bot', p: 'Build a Discord bot that counts messages, gives levels and shows /rank with a simple bar.' },
    { c: 'Bots', t: 'Cleanup command', p: 'Build a Discord bot with /clear that removes a set number of recent messages and checks the permission first.' },
    { c: 'Utilities', t: 'Notes with search', p: 'Build a notes app: add, edit, delete, tag and search. Save to localStorage and keep every action on the keyboard.' },
    { c: 'Utilities', t: 'Small budget', p: 'Build a budget tool: add an expense with a category and a date, show a monthly total and one simple chart.' },
    { c: 'Utilities', t: 'Unit converter', p: 'Build a unit converter for length, weight and temperature with instant results and no page reload.' },
    { c: 'Utilities', t: 'Focus timer', p: 'Build a timer with presets, a long break, a sound at the end and a session count.' },
    { c: 'Utilities', t: 'Invoice form', p: 'Build an invoice form: line items, tax, total, a print view and a saved draft.' },
    { c: 'Utilities', t: 'QR card', p: 'Build a QR tool: type text or a link, pick a size, download the image.' },
    { c: 'Sources', t: 'Compare two sources', p: 'Find two reliable sources on this question, compare what each says and show where they disagree. Add links: ' },
    { c: 'Sources', t: 'Check a claim', p: 'Check this claim against primary sources. Say what is confirmed, what is unclear and what would change the answer: ' },
    { c: 'Sources', t: 'Explain a term', p: 'Explain this term in plain words, give one everyday example, then ask me one question to check I understood: ' },
    { c: 'Sources', t: 'Short brief', p: 'Write a short brief on this topic: background, what changed recently, who it affects and three open questions. Use sources.' },
    { c: 'Sources', t: 'Choose a tool', p: 'Compare these two tools for my use. Cover limits, how each one charges, lock-in and the case where each wins: ' },
    { c: 'Sources', t: 'Find the quote', p: 'Find the original source of this quote. Give the exact sentence, the link and any difference in wording: ' },
    { c: 'Writing', t: 'Tighten a paragraph', p: 'Rewrite this paragraph so it says the same in fewer words. Keep the tone plain: ' },
    { c: 'Writing', t: 'Reply to a message', p: 'Write a reply to this message. Answer every question, stay calm and say what happens next: ' },
    { c: 'Writing', t: 'Meeting notes', p: 'Turn these notes into three decisions, five actions with an owner each and one open question: ' },
    { c: 'Writing', t: 'Release note', p: 'Write a short release note for these changes. One line for each change, no marketing: ' },
    { c: 'Writing', t: 'Explain to a beginner', p: 'Explain this to someone new to the subject. Short sentences, one example, no jargon: ' },
    { c: 'Writing', t: 'Name list', p: 'Give me 12 name ideas for this project. One line each, plain words, no invented claims: ' }
  ];

  var SUGGEST = [
    'Build a quiet one-page site',
    'Make a small game for a phone',
    'Draft a reply I can edit',
    'Compare two sources for me'
  ];

  function fill(text) {
    var inp = C.$('#in');
    if (!inp) return;
    inp.value = text;
    inp.dispatchEvent(new Event('input'));
    inp.focus();
  }

  function goHome() {
    if (C.Shell) C.Shell.goHome();
  }

  function renderSuggest() {
    var host = C.$('#suggestRow');
    if (!host) return;
    host.textContent = '';
    var start = Math.floor(Date.now() / 60000) % SUGGEST.length;
    for (var i = 0; i < 4; i++) {
      var text = SUGGEST[(start + i) % SUGGEST.length];
      var b = el('button', 'sg-chip', text);
      b.type = 'button';
      b.onclick = function (t) { return function () { fill(t); }; }(text);
      host.appendChild(b);
    }
    var more = el('button', 'sg-chip sg-more', 'See all');
    more.type = 'button';
    more.onclick = openPrompts;
    host.appendChild(more);
  }

  function openPrompts() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Starting points'));
    sheet.appendChild(el('p', 'sd', PROMPTS.length + ' ready-made starts. Tap one to put it in the composer, then change it to fit.'));
    var search = el('input');
    search.placeholder = 'Search starts…';
    sheet.appendChild(search);
    var list = el('div', 'pl-list');
    sheet.appendChild(list);
    function paint(q) {
      list.textContent = '';
      var n = 0;
      PROMPTS.forEach(function (item) {
        if (q && (item.t + ' ' + item.p + ' ' + item.c).toLowerCase().indexOf(q) < 0) return;
        n++;
        var row = el('button', 'pl-row');
        row.type = 'button';
        row.appendChild(el('span', 'pl-cat', item.c));
        var txt = el('div', 'pl-txt');
        txt.appendChild(el('b', null, item.t));
        txt.appendChild(el('span', 'hx-sub', item.p.length > 72 ? item.p.slice(0, 69) + '…' : item.p));
        row.appendChild(txt);
        row.onclick = function () { C.UI.closeSheet(); fill(item.p); };
        list.appendChild(row);
      });
      if (!n) list.appendChild(el('div', 'hx-sub', 'No match.'));
    }
    paint('');
    search.oninput = function () { paint(search.value.trim().toLowerCase()); };
  }

  function availability(k, p) {
    if (p.keyless) return { ok: true, why: 'no key needed' };
    if (p.oauth) return { ok: C.Pollinations && C.Pollinations.connected(), why: 'connect your account' };
    if (C.keyFor({ provider: k, key: S.cfg.key, keys: S.cfg.keys })) return { ok: true, why: C.isFree({ provider: k, model: (p.models[0] || {}).id }) ? 'keyless' : 'key added' };
    var label = String(p.label || '');
    var article = /^[aeiou]/i.test(label) ? 'an ' : 'a ';
    return { ok: false, why: 'add ' + article + label + ' key' };
  }

  function openModels() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Models'));
    sheet.appendChild(el('p', 'sd', 'Sorted by provider. A model you cannot use yet says why; tap it to sort that out.'));
    Object.keys(C.PROVIDERS).forEach(function (k) {
      var p = C.PROVIDERS[k];
      if (k === 'custom') return;
      var av = availability(k, p);
      var head = el('div', 'md-head');
      head.appendChild(el('span', 'hx-kicker', p.label));
      head.appendChild(el('span', 'md-why' + (av.ok ? ' ok' : ''), av.why));
      sheet.appendChild(head);
      (p.models || []).forEach(function (m) {
        var on = S.cfg.provider === k && S.cfg.model === m.id;
        var b = el('button', 'md-row' + (on ? ' on' : '') + (av.ok ? '' : ' locked'));
        b.type = 'button';
        var dot = el('span', 'md-dot' + (m.free || p.keyless ? ' free' : ''));
        b.appendChild(dot);
        var txt = el('div', 'md-txt');
        txt.appendChild(el('b', null, m.name));
        txt.appendChild(el('span', 'hx-sub', m.note || ''));
        b.appendChild(txt);
        b.appendChild(el('span', 'md-tag' + (m.free || p.keyless ? ' ok' : ''), m.free || p.keyless ? 'free' : 'paid'));
        b.onclick = function () {
          if (!av.ok) {
            C.UI.closeSheet();
            C.toast('You cannot use ' + m.name + ' yet — ' + av.why);
            C.UI.settings();
            return;
          }
          C.UI.closeSheet();
          S.cfg.provider = k;
          S.cfg.model = m.id;
          C.persist();
          C.UI.updateChip();
          C.UI.renderModelBar();
          C.toast('Now using ' + m.name);
        };
        sheet.appendChild(b);
      });
    });
  }

  function profileRows() {
    var prov = C.PROVIDERS[S.cfg.provider] || {};
    var ready = !!C.keyFor(S.cfg) || !!prov.keyless || (prov.oauth && C.Pollinations && C.Pollinations.connected());
    return [
      { g: 'ACCOUNT' },
      { t: 'Your name', s: String(S.cfg.name || '').trim() || 'not set', a: function () { C.UI.settings(); } },
      { t: 'Model', s: C.modelName(S.cfg), a: openModels },
      { t: 'Connection', s: ready ? 'ready' : 'add a key', a: openSettings },
      { t: 'Email', s: C.Auth && C.Auth.current() ? C.Auth.current().email : 'not signed in', a: function () {
        C.UI.closeSheet();
        if (C.Auth && C.Auth.current()) C.Auth.showProfile();
        else if (C.Auth) C.Auth.showGate();
      } },
      { t: 'Home Screen app', s: 'Pair this iPhone app with the browser where you are signed in', a: function () {
        C.UI.closeSheet();
        if (C.Auth && C.Auth.current() && C.Auth.showHandoffCode) C.Auth.showHandoffCode();
        else if (C.Auth) C.Auth.showGate();
      } },
      { g: 'PLAN' },
      { t: 'Plan', s: C.Tiers ? C.Tiers.label() : 'Free', a: function () {
        C.UI.closeSheet();
        openPlans();
      } },
      { g: 'THIS DEVICE' },
      { t: 'Theme', s: C.getTheme(), a: function () { C.UI.themePicker(); } },
      { t: 'Chats', s: 'all conversations', a: function () { C.Shell.openThreads(); } },
      { t: 'Connectors', s: (S.mcp || []).length + ' MCP servers', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Memory', s: (S.mem || []).length + ' facts', a: function () { C.UI.closeSheet(); C.UI.showView('mem'); } },
      { t: 'Starting points', s: PROMPTS.length + ' prompts', a: openPrompts },
      { t: 'Workspace', s: Object.keys(S.files || {}).length + ' files', a: function () { C.UI.closeSheet(); C.UI.showView('build'); } },
      { t: 'Tools', s: C.Tools.count() + ' ready', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Storage', s: storageUse(), a: function () { C.toast('Saved in this browser only'); } },
      { g: 'ABOUT' },
      { t: 'Version', s: version(), a: checkUpdate },
      { t: 'Check for updates', s: 'look for a newer build', a: checkUpdate },
      { t: 'Source', s: 'github.com/sleepy-classic/my-own-ai', a: function () { window.open('https://github.com/sleepy-classic/my-own-ai', '_blank'); } },
      { t: 'Licence', s: 'source-available, all rights reserved', a: function () { C.toast('Viewing only — no reuse'); } },
      { t: 'Sign out', s: 'end this account session', a: function () {
        C.UI.closeSheet();
        if (C.Auth) C.Auth.signOut();
      } },
      { t: 'Erase everything', s: 'this device only', a: eraseAll }
    ];
  }

  function storageUse() {
    var n = 0;
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('classic2_') === 0) n += (localStorage.getItem(k) || '').length;
      });
    } catch (e) { }
    return C.fmtBytes(n);
  }

  function exportData() {
    var blob = new Blob([JSON.stringify({
      cfg: S.cfg, turns: S.turns, files: S.files, mem: S.mem,
      lessons: S.lessons, instr: S.instr, mcp: S.mcp, threads: C.load('threads', [])
    }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'classic-backup.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1200);
    C.toast('Backup downloaded');
  }

  function clearChat() {
    if (!confirm('Clear this chat? Your files stay.')) return;
    S.turns = [];
    C.persist();
    if (C.Shell) C.Shell.saveActive();
    C.UI.renderThread();
    C.toast('Chat cleared');
  }

  function deleteAll() {
    if (!confirm('Delete every chat in this browser?')) return;
    C.save('threads', []);
    C.save('active', '');
    S.turns = [];
    C.persist();
    C.UI.closeSheet();
    if (C.Shell) C.Shell.newThread('');
    C.toast('All chats deleted');
  }

  function eraseAll() {
    if (!confirm('Erase every key, file, memory and chat on this device?')) return;
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf('classic2_') === 0) localStorage.removeItem(k);
    });
    location.reload();
  }

  function openProfile() {
    var other = C.$('#accountModal');
    if (other) other.classList.add('hide');
    var sheet = C.UI.openSheet();
    var head = el('div', 'pf-head');
    var av = el('div', 'pf-av', (String(S.cfg.name || 'C').trim().charAt(0) || 'C').toUpperCase());
    head.appendChild(av);
    var info = el('div', 'pf-info');
    info.appendChild(el('b', null, String(S.cfg.name || '').trim() || 'Your profile'));
    info.appendChild(el('span', 'hx-sub', C.modelName(S.cfg) + ' · ' + (C.isFree(S.cfg) ? 'no cost' : 'paid')));
    head.appendChild(info);
    sheet.appendChild(head);
    profileRows().forEach(function (r) {
      if (r.g) {
        sheet.appendChild(el('div', 'pf-cat', r.g));
        return;
      }
      var row = el('button', 'pf-row');
      row.type = 'button';
      var txt = el('div', 'pf-txt');
      txt.appendChild(el('b', null, r.t));
      txt.appendChild(el('span', 'hx-sub', r.s));
      row.appendChild(txt);
      var arrow = el('span', 'pf-arrow');
      arrow.innerHTML = C.iconHTML('arrow');
      row.appendChild(arrow);
      row.onclick = r.a;
      sheet.appendChild(row);
    });
  }

  function openMenu() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Menu'));
    sheet.appendChild(el('p', 'sd', 'Everything in Classic, in one list. Choose a group.'));
    var a = C.load('threads', []);
    if (!Array.isArray(a)) a = [];
    var cats = [
      { g: 'START', rows: [
        { t: 'Home', s: 'greeting and widgets', a: function () { C.UI.closeSheet(); goHome(); } },
        { t: 'New chat', s: 'open an empty composer', a: function () { C.UI.closeSheet(); C.Shell.newThread(S.proj || ''); } },
        { t: 'Chats', s: a.length + ' saved conversations', a: function () { C.UI.closeSheet(); C.Shell.openThreads(); } }
      ] },
      { g: 'WORK', rows: [
        { t: 'Studio', s: Object.keys(S.files || {}).length + ' files with a live preview', a: function () { C.UI.closeSheet(); C.UI.showView('build'); } },
        { t: 'Tool connections', s: (S.mcp || []).length + ' MCP servers', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
        { t: 'Starting points', s: PROMPTS.length + ' ready-made prompts', a: function () { C.UI.closeSheet(); openPrompts(); } }
      ] },
      { g: 'MIND', rows: [
        { t: 'Memory', s: (S.mem || []).length + ' facts about you', a: function () { C.UI.closeSheet(); C.UI.showView('mem'); } },
        { t: 'Guides', s: 'connect a model, step by step', a: function () { C.UI.closeSheet(); C.UI.showView('guide'); } },
        { t: 'Tools', s: C.Tools.count() + ' the model can use', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } }
      ] },
      { g: 'AUTOMATIONS', rows: [
        { t: 'Reminders and checklist', s: 'runs while a Classic tab is open', a: function () { C.UI.closeSheet(); C.Automations.open(); } },
        { t: 'Alerts', s: ('Notification' in window && Notification.permission === 'granted') ? 'on' : 'off — turn them on', a: function () { C.UI.closeSheet(); C.Automations.open(); } }
      ] },
      { g: 'THIS DEVICE', rows: [
        { t: 'Profile', s: 'name, account and sync', a: function () { C.UI.closeSheet(); openProfile(); } },
        { t: 'Theme', s: C.getTheme() + ' right now', a: function () { C.UI.closeSheet(); if (C.Settings) C.Settings.open('appearance'); else C.UI.themePicker(); } },
        { t: 'Settings', s: 'look, chat, models and data', a: function () { C.UI.closeSheet(); if (C.Settings) C.Settings.open('general'); else openSettings(); } }
      ] }
    ];
    cats.forEach(function (cat) {
      sheet.appendChild(el('div', 'st-cat', cat.g));
      cat.rows.forEach(function (r) {
        var row = el('button', 'st-row');
        row.type = 'button';
        var txt = el('div', 'st-txt');
        txt.appendChild(el('b', null, r.t));
        txt.appendChild(el('span', 'hx-sub', r.s));
        row.appendChild(txt);
        var arrow = el('span', 'pf-arrow');
        arrow.innerHTML = C.iconHTML('arrow');
        row.appendChild(arrow);
        row.onclick = r.a;
        sheet.appendChild(row);
      });
    });
  }

  function specialistChoices() {
    var out = [];
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom' || k === 'instant') return;
      var p = C.PROVIDERS[k];
      if (!p.keyless && !C.keyFor({ provider: k, keys: S.cfg.keys || {}, key: '' })) return;
      (p.models || []).forEach(function (m) { out.push({ provider: k, model: m.id, label: p.label + ' · ' + m.name }); });
    });
    return out;
  }

  function openTeam() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Specialists'));
    sheet.appendChild(el('p', 'sd', 'Classic runs every chat. It can pass a design, code or review task to a specialist model you pick here. Only providers with a saved key appear.'));
    S.cfg.team = S.cfg.team || {};
    var choices = specialistChoices();
    [['design', 'Design', 'layout, look and words'], ['code', 'Code', 'building and fixing files'], ['review', 'Review', 'bugs, gaps and risk']].forEach(function (r) {
      sheet.appendChild(el('div', 'st-cat', r[1].toUpperCase() + ' · ' + r[2]));
      var sel = el('select');
      sel.className = 'sel';
      var none = el('option', null, 'Off · Classic handles it');
      none.value = '';
      sel.appendChild(none);
      choices.forEach(function (c, i) {
        var o = el('option', null, c.label);
        o.value = String(i);
        sel.appendChild(o);
      });
      var cur = S.cfg.team[r[0]];
      sel.value = '';
      choices.forEach(function (c, i) {
        if (cur && cur.provider === c.provider && cur.model === c.model) sel.value = String(i);
      });
      sel.onchange = function () {
        var c = choices[Number(sel.value)];
        if (c) S.cfg.team[r[0]] = { provider: c.provider, model: c.model };
        else delete S.cfg.team[r[0]];
        C.persist();
        C.toast(r[1] + ': ' + (c ? c.label : 'Classic handles it'));
      };
      sheet.appendChild(sel);
    });
    if (!choices.length) sheet.appendChild(el('p', 'mini', 'Add a provider key in Setup first, then return here.'));
  }

  function openPlans() {
    var sheet = C.UI.openSheet();
    var current = C.Tiers ? C.Tiers.current() : 'free';
    var enforced = C.Tiers && C.Tiers.source() === 'server';
    sheet.appendChild(el('h3', null, 'Plan'));
    sheet.appendChild(el('p', 'sd', enforced
      ? 'Free covers the essentials. Pro adds the tools that save time each day.'
      : 'This copy runs without a server, so every feature is open and there is nothing to buy.'));
    var tiers = [
      { id: 'free', name: 'Free', note: 'Chat, studio, checks, 3 saved versions, 1 project.' },
      { id: 'pro', name: 'Pro', note: 'Review each file change, unlimited projects, publish, full history, automatic model choice, cost meter, prompt helper, project brief, model teams.' }
    ];
    if (!enforced) {
      tiers = [{ id: 'owner', name: 'Owner of this copy', note: 'Every feature on. A self-hosted copy has no server to check a plan, so nothing is locked.' }];
    }
    tiers.forEach(function (t) {
      var row = el('div', 'st-row' + (t.id === current ? ' on' : ''));
      var txt = el('div', 'st-txt');
      txt.appendChild(el('b', null, t.name + (t.id === current ? ' · current' : '')));
      txt.appendChild(el('span', 'hx-sub', t.note));
      row.appendChild(txt);
      sheet.appendChild(row);
    });
    var paid = C.Tiers && C.Tiers.isPaid && C.Tiers.isPaid();
    if (enforced && !paid) {
      sheet.appendChild(el('div', 'st-cat', 'PRO CODE'));
      sheet.appendChild(el('p', 'mini', 'Paste the licence code you were sent, or the Stripe checkout id (cs_…) after payment. The server checks it, so it cannot be faked here.'));
      var codeIn = el('input');
      codeIn.placeholder = 'PRO-XXXXXX-… or cs_…';
      codeIn.autocomplete = 'off';
      codeIn.spellcheck = false;
      sheet.appendChild(codeIn);
      var ur = el('div', 'sact');
      var unlock = el('button', 'btn sm', 'Unlock Pro');
      unlock.onclick = function () {
        var v = codeIn.value.trim();
        if (!v) { codeIn.focus(); return; }
        unlock.disabled = true;
        unlock.textContent = 'Checking…';
        C.Tiers.redeem(v).then(function () {
          C.UI.closeSheet();
          C.toast('Pro is on');
        }).catch(function (e) {
          unlock.disabled = false;
          unlock.textContent = 'Unlock Pro';
          C.toast(e.message || 'That code did not unlock Pro');
        });
      };
      ur.appendChild(unlock);
      sheet.appendChild(ur);
    }
    if (enforced && paid) {
      var lic = C.Tiers.licence && C.Tiers.licence();
      sheet.appendChild(el('p', 'mini', 'Pro is active on this account' +
        (lic && lic.kind ? ' (' + lic.kind + ')' : '') + ', checked by the server.'));
    }
    sheet.appendChild(el('p', 'mini', enforced
      ? 'Your plan comes from your account on the server, so this browser cannot change it. Only the owner sets plans there.'
      : 'This copy has no server. The plan above is a local switch and is not enforced: anyone can open Pro here. Real plans need the hosted app and the owner set in the server environment.'));
    if (C.Tiers && C.Tiers.isOwner()) {
      sheet.appendChild(el('div', 'st-cat', 'OWNER'));
      sheet.appendChild(el('p', 'mini', 'You are the owner of this server. Pro comes from PRO_LOGINS, owner from OWNER_LOGIN, and the server signs gift codes. Change plans where the server runs, not in this browser.'));
      var gr = el('div', 'sact');
      var make = el('button', 'btn ghost sm', 'Make a gift code');
      make.onclick = function () {
        make.disabled = true;
        make.textContent = 'Making…';
        fetch('api/gift', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            make.disabled = false;
            make.textContent = 'Make a gift code';
            if (!j || !j.code) throw new Error((j && j.error) || 'The server sent no code');
            C.copy(j.code);
            C.toast('Gift code copied: ' + j.code);
          })
          .catch(function (e) {
            make.disabled = false;
            make.textContent = 'Make a gift code';
            C.toast(e.message || 'The code could not be made');
          });
      };
      gr.appendChild(make);
      sheet.appendChild(gr);
    }
  }

  function openSettings() {
    var sheet = C.UI.openSheet();
    var p = C.PROVIDERS[S.cfg.provider] || {};
    var key = C.keyFor(S.cfg) || '';
    var ready = !!key || !!p.keyless || (p.oauth && C.Pollinations && C.Pollinations.connected());
    sheet.appendChild(el('h3', null, 'Connection'));
    sheet.appendChild(el('p', 'sd', 'Everything here stays in this browser. Three things matter: the model, the key and the look.'));

    sheet.appendChild(el('div', 'st-cat', '01 · MODEL'));
    var modelRow = el('button', 'st-row');
    modelRow.type = 'button';
    var mtxt = el('div', 'st-txt');
    mtxt.appendChild(el('b', null, C.modelName(S.cfg)));
    mtxt.appendChild(el('span', 'hx-sub', (p.label || 'no provider') + ' · ' + (C.isFree(S.cfg) ? 'free model' : 'paid model')));
    modelRow.appendChild(mtxt);
    modelRow.appendChild(el('span', 'st-pill' + (C.isFree(S.cfg) ? ' ok' : ''), C.isFree(S.cfg) ? 'FREE' : 'PAID'));
    modelRow.onclick = openModels;
    sheet.appendChild(modelRow);

    sheet.appendChild(el('div', 'st-cat', '02 · KEY'));
    var state = el('div', 'st-state' + (ready ? ' ok' : ''));
    state.appendChild(el('span', 'st-dot'));
    state.appendChild(el('span', null, ready ? (p.keyless ? (p.label || 'This provider') + ' needs no key' : 'Key added for ' + (p.label || 'this provider')) : 'No key yet · pick a provider and paste one'));
    sheet.appendChild(state);
    var keyIn = el('input');
    keyIn.type = 'password';
    keyIn.placeholder = p.hint || 'paste your key';
    keyIn.value = p.oauth ? (S.cfg.pollinationsAppKey || '') : key;
    keyIn.autocomplete = 'off';
    keyIn.spellcheck = false;
    sheet.appendChild(keyIn);
    var row = el('div', 'sact');
    var save = el('button', 'btn sm', 'Save key');
    save.onclick = function () {
      if (p.oauth) S.cfg.pollinationsAppKey = keyIn.value.trim();
      else C.setKey(S.cfg, S.cfg.provider, keyIn.value.trim());
      C.persist();
      C.UI.updateChip();
      C.UI.renderModelBar();
      openSettings();
      C.toast('Key saved');
    };
    row.appendChild(save);
    if (p.keys) {
      var get = el('a', 'btn ghost sm', 'Get a key');
      get.href = p.keys;
      get.target = '_blank';
      get.rel = 'noopener noreferrer';
      row.appendChild(get);
    }
    sheet.appendChild(row);
    if (p.keys) {
      sheet.appendChild(el('p', 'mini', p.keys.replace(/^https?:\/\//, '') + ' — open it, make a key, paste it above. ' +
        (p.oauth ? 'This one connects your account.' : 'Free tiers are rate limited; paid keys bill per token.')));
    }

    sheet.appendChild(el('div', 'st-cat', '03 · LOOK'));
    var team = el('button', 'st-row');
    team.type = 'button';
    var ttxt = el('div', 'st-txt');
    ttxt.appendChild(el('b', null, 'Specialists'));
    var teamBits = ['design', 'code', 'review'].filter(function (r) { return S.cfg.team && S.cfg.team[r]; }).length;
    ttxt.appendChild(el('span', 'hx-sub', teamBits ? teamBits + ' of 3 roles set' : 'hand design, code and review to a specialist'));
    team.appendChild(ttxt);
    team.appendChild(el('span', 'st-pill', 'EDIT'));
    team.onclick = openTeam;
    sheet.appendChild(team);
    var look = el('button', 'st-row');
    look.type = 'button';
    var ltxt = el('div', 'st-txt');
    ltxt.appendChild(el('b', null, 'Theme'));
    ltxt.appendChild(el('span', 'hx-sub', C.getTheme() + ' · dark by default'));
    look.appendChild(ltxt);
    look.appendChild(el('span', 'st-pill', 'CHANGE'));
    look.onclick = function () { C.UI.themePicker(); };
    sheet.appendChild(look);

    sheet.appendChild(el('div', 'st-cat', '04 · AUTOMATIONS'));
    var auto = el('button', 'st-row');
    auto.type = 'button';
    var atxt = el('div', 'st-txt');
    atxt.appendChild(el('b', null, 'Reminders and a checklist'));
    atxt.appendChild(el('span', 'hx-sub', 'alerts, reminders and a daily checklist'));
    auto.appendChild(atxt);
    auto.appendChild(el('span', 'st-pill', 'OPEN'));
    auto.onclick = function () { C.UI.closeSheet(); C.Automations.open(); };
    sheet.appendChild(auto);

    var art = el('button', 'st-row');
    art.type = 'button';
    var artxt = el('div', 'st-txt');
    artxt.appendChild(el('b', null, 'Artifacts'));
    artxt.appendChild(el('span', 'hx-sub', 'preview, copy or download what you built'));
    art.appendChild(artxt);
    art.appendChild(el('span', 'st-pill', 'OPEN'));
    art.onclick = function () { C.UI.closeSheet(); C.Artifacts.open(); };
    sheet.appendChild(art);

    sheet.appendChild(el('div', 'st-cat', '05 · DATA'));
    [['Your name', String(S.cfg.name || '').trim() || 'not set', function () {
      var name = prompt('What should Classic call you?', String(S.cfg.name || ''));
      if (name === null) return;
      S.cfg.name = name.trim().slice(0, 32);
      C.persist();
      openSettings();
    }], ['Backup', 'chats, files and memory', exportData],
      ['Clear this chat', 'your files stay', clearChat],
      ['Delete all chats', 'this cannot be undone', deleteAll],
      ['Erase everything', 'this device only', eraseAll]].forEach(function (o) {
      var r = el('button', 'st-row');
      r.type = 'button';
      var t = el('div', 'st-txt');
      t.appendChild(el('b', null, o[0]));
      t.appendChild(el('span', 'hx-sub', o[1]));
      r.appendChild(t);
      var arrow = el('span', 'pf-arrow');
      arrow.innerHTML = C.iconHTML('arrow');
      r.appendChild(arrow);
      r.onclick = o[2];
      sheet.appendChild(r);
    });

    sheet.appendChild(el('div', 'st-cat', '06 · ABOUT'));
    sheet.appendChild(el('p', 'mini', 'Classic ' + version() + '. Source-available, all rights reserved.'));
    var about = el('div', 'sact');
    var upd = el('button', 'btn ghost sm', 'Look for updates');
    upd.onclick = checkUpdate;
    var guide = el('button', 'btn ghost sm', 'Connect a model');
    guide.onclick = function () { C.UI.closeSheet(); C.UI.showView('guide'); };
    about.appendChild(upd);
    about.appendChild(guide);
    sheet.appendChild(about);
  }

  function version() {
    return C.load('ver', '2026.12.08');
  }

  // Release notes live in the More sheet as one quiet, dismissible line.
  function banner(text) {
    C.save('buildNote', text || '');
    paintBuildNote();
  }

  function paintBuildNote() {
    var note = C.$('#menuNote');
    var text = C.$('#menuNoteText');
    if (!note || !text) return;
    var t = C.load('buildNote', '');
    if (!t) { note.classList.add('hide'); return; }
    text.textContent = t;
    note.classList.remove('hide');
  }

  function checkUpdate() {
    var seen = C.load('ver', '');
    fetch('version.json?t=' + Date.now()).then(function (r) {
      if (!r.ok) throw new Error('no version file');
      return r.json();
    }).then(function (j) {
      if (!j || !j.version) throw new Error('bad version');
      C.save('ver', j.version);
      if (seen && seen !== j.version) banner('Build ' + j.version + (j.notes && j.notes[0] ? ' · ' + j.notes[0] : ''));
    }).catch(function () { });
  }

  function init() {
    renderSuggest();
    paintBuildNote();
    var noteClose = C.$('#menuNoteClose');
    if (noteClose) noteClose.onclick = function () { C.save('buildNote', ''); paintBuildNote(); };
    var moreButton = C.$('#moreBtn');
    if (moreButton) moreButton.addEventListener('click', paintBuildNote);
    var orb = C.$('#orb');
    if (orb) {
      orb.style.cursor = 'pointer';
      orb.onclick = goHome;
      orb.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } };
    }
    var profileBtn = C.$('#accountBtn');
    if (profileBtn) profileBtn.onclick = function () {
      if (C.Auth && C.Auth.current()) openProfile();
      else if (C.Auth) C.Auth.showGate();
    };
    var modelsBtn = C.$('#modelChip');
    if (modelsBtn) {
      modelsBtn.onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        openModels();
      };
    }
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('.mchip.on');
      if (!chip) return;
      e.preventDefault();
      e.stopPropagation();
      openModels();
    }, true);
    C.$$('.railbtn[data-act]').forEach(function (b) {
      var act = b.dataset.act;
      b.onclick = function (e) {
        if (e) e.preventDefault();
        if (act === 'menu') openMenu();
        else openSettings();
      };
    });
    var skip = C.$('#authSkip');
    if (skip) skip.onclick = function () {
      if (C.Auth && C.Auth.skipGate) C.Auth.skipGate();
      else C.$('#authGate').classList.add('hide');
    };
    checkUpdate();
  }

  C.Plus = {
    init: init,
    openPrompts: openPrompts,
    openProfile: openProfile,
    openModels: openModels,
    openTeam: openTeam,
    openSettings: openSettings,
    openPlans: openPlans,
    openMenu: openMenu,
    renderSuggest: renderSuggest,
    exportData: exportData,
    checkUpdate: checkUpdate,
    prompts: PROMPTS
  };
})(window.C);
