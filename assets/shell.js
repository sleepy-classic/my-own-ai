(function (C) {
  'use strict';

  var S = C.state;
  var THREADS = 'threads';
  var ACTIVE = 'active';
  var atHome = false;

  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function list() {
    var a = C.load(THREADS, null);
    if (!Array.isArray(a)) a = [];
    return a;
  }
  function store(a) { C.save(THREADS, a.slice(0, 60)); }

  function titleOf(turns) {
    for (var i = 0; i < turns.length; i++) {
      if (turns[i].role === 'user') {
        var t = String(turns[i].display || turns[i].text || '').replace(/\s+/g, ' ').trim();
        if (t) return t.length > 46 ? t.slice(0, 43) + '…' : t;
      }
    }
    return 'New chat';
  }

  function activeId() {
    var id = C.load(ACTIVE, '');
    var a = list();
    if (id && a.some(function (t) { return t.id === id; })) return id;
    return a.length ? a[0].id : '';
  }

  function migrate() {
    var a = list();
    if (a.length) return a;
    var id = uid();
    a = [{
      id: id,
      title: titleOf(S.turns || []),
      turns: S.turns || [],
      files: S.files || {},
      project: S.proj || '',
      updated: Date.now()
    }];
    store(a);
    C.save(ACTIVE, id);
    return a;
  }

  function saveActive() {
    var a = migrate();
    var id = activeId();
    var t = a.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.turns = (S.turns || []).slice(-80);
    t.files = S.files || {};
    t.project = S.proj || '';
    t.title = titleOf(t.turns);
    t.updated = Date.now();
    a.sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    store(a);
    C.save(ACTIVE, id);
  }

  function newThread(project) {
    if (C.Share && C.Share.readOnly && C.Share.readOnly()) C.Share.leave(true);
    saveActive();
    atHome = false;
    document.body.classList.remove('on-home');
    var id = uid();
    var a = list();
    a.unshift({ id: id, title: 'New chat', turns: [], files: {}, project: project || '', updated: Date.now() });
    store(a);
    C.save(ACTIVE, id);
    S.turns = [];
    S.files = {};
    S.proj = project || '';
    C.persist();
    if (C.UI) {
      C.UI.showView('chat');
      C.UI.renderThread();
      C.UI.renderFiles();
      C.UI.refreshPreview();
    }
    var inp = C.$('#in');
    if (inp) setTimeout(function () { inp.focus(); }, 120);
  }

  function switchTo(id) {
    if (C.Share && C.Share.readOnly && C.Share.readOnly()) C.Share.leave(true);
    var cur = activeId();
    if (id === cur && !atHome) { C.UI.showView('chat'); return; }
    saveActive();
    atHome = false;
    document.body.classList.remove('on-home');
    var a = list();
    var t = a.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    C.save(ACTIVE, id);
    S.turns = t.turns || [];
    S.files = t.files || {};
    S.proj = t.project || '';
    C.persist();
    C.UI.showView('chat');
    C.UI.renderThread();
    C.UI.renderFiles();
    C.UI.refreshPreview();
  }

  function threadOptions(t) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Chat options'));
    sheet.appendChild(el('p', 'sd', t.title + (C.ChatPro && C.ChatPro.folderOf(t.id) ? ' · ' + C.ChatPro.folderOf(t.id) : '')));
    var acts = el('div', 'sact');
    var find = el('button', 'btn ghost', 'Find in this chat');
    find.type = 'button';
    find.setAttribute('aria-label', 'Find a word in this chat');
    find.onclick = function () {
      C.UI.closeSheet();
      if (C.Find) C.Find.open();
      else C.toast('Find is not ready yet.');
    };
    acts.appendChild(find);
    var share = el('button', 'btn', 'Share this chat');
    share.type = 'button';
    share.setAttribute('aria-label', 'Share this chat as a link or as text');
    share.onclick = function () {
      if (C.Share) C.Share.openChat(t);
      else C.toast('Share is not ready yet.');
    };
    acts.appendChild(share);
    var pinnedNow = !!(C.ChatPro && C.ChatPro.isPinned(t.id));
    var pin = el('button', 'btn', pinnedNow ? 'Unpin this chat' : 'Pin this chat');
    pin.type = 'button';
    pin.onclick = function () {
      C.ChatPro.pin(t.id, !pinnedNow);
      C.toast(pinnedNow ? 'Unpinned' : 'Pinned to the top');
      renderThreads();
    };
    acts.appendChild(pin);
    var move = el('button', 'btn ghost', 'Move to a folder…');
    move.type = 'button';
    move.onclick = function () {
      var name = prompt('Folder name (leave empty to remove)', C.ChatPro.folderOf(t.id));
      if (name === null) return;
      C.ChatPro.setFolder(t.id, name.trim());
      C.toast(name.trim() ? 'Moved to ' + name.trim() : 'Folder removed');
      renderThreads();
    };
    acts.appendChild(move);
    var j = el('button', 'btn ghost', 'Export as JSON');
    j.type = 'button';
    j.onclick = function () { C.ChatPro.exportThread(t); };
    acts.appendChild(j);
    var md = el('button', 'btn ghost', 'Export as Markdown');
    md.type = 'button';
    md.onclick = function () { C.ChatPro.exportMarkdown(t); };
    acts.appendChild(md);
    var pr = el('button', 'btn ghost', 'Print or save as a PDF');
    pr.type = 'button';
    pr.onclick = function () {
      C.UI.closeSheet();
      if (C.Shell && C.Shell.switchTo) C.Shell.switchTo(t.id);
      setTimeout(function () { if (C.Finish) C.Finish.printChat(); }, 350);
    };
    acts.appendChild(pr);
    var helpBtn = el('button', 'btn ghost', 'Help');
    helpBtn.type = 'button';
    helpBtn.onclick = function () { C.UI.closeSheet(); if (C.Finish) C.Finish.help(); };
    acts.appendChild(helpBtn);
    var del = el('button', 'btn ghost', 'Delete this chat');
    del.type = 'button';
    del.onclick = function () {
      if (confirm('Delete "' + t.title + '"?')) {
        C.ChatPro.forgetThread(t.id);
        removeThread(t.id);
      }
    };
    acts.appendChild(del);
    sheet.appendChild(acts);
  }

  function activeThread() {
    var a = list();
    var id = activeId();
    return a.filter(function (t) { return t.id === id; })[0] || null;
  }

  /* A shared chat becomes a normal chat under a new id. */
  function adopt(thread) {
    if (!thread) return '';
    saveActive();
    var id = uid();
    var a = list();
    a.unshift({
      id: id,
      title: String(thread.title || 'Shared chat').slice(0, 80),
      turns: (thread.turns || []).slice(-80),
      files: {},
      project: '',
      updated: Date.now()
    });
    store(a);
    C.save(ACTIVE, id);
    S.turns = (thread.turns || []).slice(-80);
    S.files = {};
    S.proj = '';
    C.persist();
    atHome = false;
    document.body.classList.remove('on-home');
    if (C.UI) {
      C.UI.showView('chat');
      C.UI.renderThread();
      C.UI.renderFiles();
      C.UI.refreshPreview();
    }
    return id;
  }

  function removeThread(id) {
    var a = list().filter(function (t) { return t.id !== id; });
    store(a);
    if (!a.length) { newThread(''); return; }
    if (id === activeId()) switchTo(a[0].id);
    else renderThreads();
  }

  function renameThread(id, name) {
    var a = list();
    a.forEach(function (t) { if (t.id === id) t.title = name || t.title; });
    store(a);
    renderThreads();
  }

  function greeting() {
    var name = String(S.cfg.name || '').trim();
    var hour = new Date().getHours();
    var part = hour < 5 ? 'Late night' : hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
    return {
      a: part + (name ? ', ' + name : ''),
      b: 'The desk is open. What should we make?'
    };
  }

  function markSeen() {
    C.save('seen_at', Date.now());
  }

  function ago(ts) {
    var d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    if (d < 172800) return 'yesterday';
    return Math.floor(d / 86400) + 'd ago';
  }

  function projects() {
    var map = {};
    list().forEach(function (t) {
      var name = String(t.project || '').trim();
      if (!name) return;
      if (!map[name]) map[name] = { name: name, threads: 0, updated: 0, lastId: '', lastTitle: '' };
      map[name].threads++;
      if ((t.updated || 0) >= map[name].updated) {
        map[name].updated = t.updated || 0;
        map[name].lastId = t.id;
        map[name].lastTitle = t.title || 'New chat';
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.updated - a.updated; });
  }

  function el(tag, cls, text) { return C.el(tag, cls, text); }

  function greetingNode(text) {
    var h = el('h1', 'hx-title');
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = el('span', 'ch', ch === ' ' ? '\u00a0' : ch);
      s.style.setProperty('--i', i);
      h.appendChild(s);
    });
    return h;
  }

  function continueCard() {
    var a = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    var t = a.filter(function (x) { return (x.turns || []).length; })[0];
    if (!t) return null;
    var card = el('button', 'hx-continue');
    card.type = 'button';
    var left = el('div', 'hx-c-left');
    left.appendChild(el('span', 'hx-kicker', t.project ? 'WORK ON YOUR PROJECT' : 'PICK UP WHERE YOU LEFT OFF'));
    left.appendChild(el('b', 'hx-c-title', t.project ? t.project : t.title));
    left.appendChild(el('span', 'hx-c-sub', t.title + ' · ' + ago(t.updated)));
    card.appendChild(left);
    var arrow = el('span', 'hx-c-arrow');
    arrow.innerHTML = C.iconHTML('arrow');
    card.appendChild(arrow);
    card.onclick = function () { switchTo(t.id); };
    return card;
  }

  function statTile(label, value, sub) {
    var d = el('div', 'hx-tile');
    d.appendChild(el('span', 'hx-kicker', label));
    d.appendChild(el('b', 'hx-val', value));
    if (sub) d.appendChild(el('span', 'hx-sub', sub));
    return d;
  }

  function threadRow(t) {
    var r = el('div', 'hx-row');
    var pinned = !!(C.ChatPro && C.ChatPro.isPinned(t.id));
    var ic = el('span', 'hx-row-ic' + (pinned ? ' tr-pin' : ''));
    ic.innerHTML = C.iconHTML(pinned ? 'pin' : 'chat');
    r.appendChild(ic);
    var open = el('button', 'hx-row-open');
    open.type = 'button';
    var txt = el('div', 'hx-row-txt');
    txt.appendChild(el('b', null, t.title));
    var folderName = C.ChatPro ? C.ChatPro.folderOf(t.id) : '';
    txt.appendChild(el('span', 'hx-sub', (folderName || t.project || 'Personal') + ' · ' + ago(t.updated || Date.now())));
    open.appendChild(txt);
    open.onclick = function () { switchTo(t.id); };
    r.appendChild(open);
    var menu = el('button', 'tr-menu');
    menu.type = 'button';
    menu.title = 'Chat options';
    menu.setAttribute('aria-label', 'Chat options');
    menu.innerHTML = C.iconHTML('list');
    menu.onclick = function (e) {
      e.stopPropagation();
      threadOptions(t);
    };
    r.appendChild(menu);
    var rename = el('button', 'hx-row-del');
    rename.type = 'button';
    rename.innerHTML = C.iconHTML('save');
    rename.title = 'Rename chat';
    rename.onclick = function (e) {
      e.stopPropagation();
      var name = prompt('Rename this chat', t.title);
      if (name && name.trim()) renameThread(t.id, name.trim());
    };
    r.appendChild(rename);
    var del = el('button', 'hx-row-del');
    del.type = 'button';
    del.innerHTML = C.iconHTML('trash');
    del.title = 'Delete chat';
    del.onclick = function (e) {
      e.stopPropagation();
      if (confirm('Delete "' + t.title + '"?')) removeThread(t.id);
    };
    r.appendChild(del);
    return r;
  }

  var MENU_COMMANDS = [
    /* ---------- start ---------- */
    {"id":"chats","group":"START","title":"All chats","note":"Every conversation you kept","icon":"chat"},
    {"id":"search-chats","group":"START","title":"Find a chat","note":"Search by title or by words","icon":"search"},
    {"id":"recent-activity","group":"START","title":"Latest chats","note":"Jump back to what you touched","icon":"refresh"},
    {"id":"command-palette","group":"START","title":"Quick jump","note":"Move anywhere with the keyboard","icon":"list"},
    {"id":"new-project","group":"START","title":"New project","note":"Give a project its own space","icon":"plus"},
    {"id":"prompts","group":"START","title":"Prompt shelf","note":"Short starts you can change","icon":"spark"},
    {"id":"daily-kickoff","group":"START","title":"Focus for today","note":"Pick three things that matter","icon":"spark","prompt":"Help me choose what to work on today. Ask me two short questions, then give me three priorities and one small first step for each."},
    {"id":"quick-plan","group":"START","title":"Steps for a goal","note":"Turn a wish into a short plan","icon":"file","prompt":"I will name a goal. Break it into milestones, name what each one needs, and point out the risks. Start with one step I can do today."},
    {"id":"spark-idea","group":"START","title":"Open up an idea","note":"Get past the first obvious answer","icon":"spark","prompt":"Give me five different directions for this idea: one safe, two odd, two bold. For each, say what would make it work and what could sink it."},

    /* ---------- build ---------- */
    {"id":"website","group":"BUILD","title":"One-page site","note":"A real page with a working preview","icon":"globe"},
    {"id":"landing-page","group":"BUILD","title":"Landing page","note":"A page that asks for one action","icon":"globe","prompt":"Build a landing page for this product. Ask me who it is for, then set one clear headline, three short blocks and one call to action. Write the real files."},
    {"id":"mobile-app","group":"BUILD","title":"Phone app screen","note":"A touch-first prototype","icon":"code","prompt":"Design and build a phone-first app screen for this idea. Keep one job per screen, large touch targets and a clear way back. Show it at phone width."},
    {"id":"saas-prototype","group":"BUILD","title":"Product prototype","note":"A working slice, not a slide deck","icon":"box","prompt":"Prototype the smallest useful slice of this product. Name the one user, the one task and the one screen that proves it, then build that with sample data."},
    {"id":"game","group":"BUILD","title":"Small game","note":"Playable with one hand","icon":"game"},
    {"id":"bot","group":"BUILD","title":"Chat bot","note":"Commands, checks and a setup note","icon":"bot"},
    {"id":"browser-extension","group":"BUILD","title":"Browser extension","note":"A small add-on with narrow permissions","icon":"plug","prompt":"Build a browser extension for this job. Use the current manifest version, ask only for the permissions it needs, and write the short install note."},
    {"id":"api-service","group":"BUILD","title":"API service","note":"Endpoints, errors and a test call","icon":"code","prompt":"Design a small API for this job. List the endpoints, the request and response shapes, the error cases and one test call. Then write the starter code."},
    {"id":"workspace","group":"BUILD","title":"Build room","note":"Files, preview and versions","icon":"code"},
    {"id":"preview","group":"BUILD","title":"Live preview","note":"See what the files do","icon":"play"},

    /* ---------- code ---------- */
    {"id":"debug-code","group":"CODE","title":"Fix a bug","note":"Find the cause before the patch","icon":"code","prompt":"Something is broken here. Read the code first, say what you think the cause is, then make the smallest fix and run the checks. Do not guess."},
    {"id":"code-review","group":"CODE","title":"Review my code","note":"Correctness first, then style","icon":"check","prompt":"Review this code. List the real problems by severity, say why each one matters, and leave the style notes for last. Point to the exact line, not the file."},
    {"id":"refactor-code","group":"CODE","title":"Tidy the code","note":"Same behaviour, clearer shape","icon":"code","prompt":"Tidy this code without changing what it does. Rename what is unclear, remove what is unused, keep the public parts the same, and run the tests after."},
    {"id":"write-tests","group":"CODE","title":"Write tests","note":"Cover the edges, not the lines","icon":"check","prompt":"Write tests for this code. Cover the normal path, the empty case, the odd input and one old bug. Use the test runner this project already has."},
    {"id":"explain-code","group":"CODE","title":"Explain this code","note":"Follow the data from start to end","icon":"file","prompt":"Explain this code to me. Follow one request from start to end, name the parts that matter, and say plainly where it could fail."},
    {"id":"design-api","group":"CODE","title":"Shape an API","note":"Names, inputs and error cases","icon":"code","prompt":"Help me shape an API for this. Propose the names, the inputs, the outputs and the errors, then show one example call and one example failure."},
    {"id":"design-database","group":"CODE","title":"Design the tables","note":"Keys, links and safe changes","icon":"grid","prompt":"Design the database for this feature. Show the tables, the keys, the links and the indexes, and describe a safe way to change it later."},
    {"id":"security-review","group":"CODE","title":"Security check","note":"Keys, inputs and trust edges","icon":"key","prompt":"Check this project for security problems: secrets in the code, unescaped output, loose permissions and unchecked input. Do not repeat any key you find."},
    {"id":"performance-audit","group":"CODE","title":"Speed check","note":"Find the slow part, then measure","icon":"check","prompt":"Look for what makes this slow. Name the likely cause, say how to measure it, and only then change it. Give me the number before and after."},
    {"id":"accessibility-audit","group":"CODE","title":"Accessibility pass","note":"Keyboard, labels and contrast","icon":"check","prompt":"Go through this interface for accessibility: keyboard order, focus, labels, contrast, touch size and motion. Fix the clear problems and list the rest."},
    {"id":"project-audit","group":"CODE","title":"Project audit","note":"What works, what is missing","icon":"check"},
    {"id":"project-readme","group":"CODE","title":"Write the README","note":"Setup, use and limits","icon":"file","prompt":"Read this project, then write a README that matches it: what it does, how to run it, what it needs, and what it does not do yet. Do not describe features that are absent."},

    /* ---------- words ---------- */
    {"id":"writing","group":"WORDS","title":"Write with me","note":"Draft, then make it better","icon":"file"},
    {"id":"draft-email","group":"WORDS","title":"An email","note":"Short, clear, ready to send","icon":"file","prompt":"Draft an email for this. Ask me who reads it and what they need to do, then write the subject and the body. Keep it short and plain."},
    {"id":"blog-outline","group":"WORDS","title":"Article plan","note":"A read that earns its length","icon":"file","prompt":"Plan an article on this. Give me the reader, the one point, the order of the sections and the example each section needs. No padding."},
    {"id":"rewrite-tone","group":"WORDS","title":"Change the tone","note":"Same facts, new voice","icon":"spark","prompt":"Rewrite this in the tone I name. Keep every fact, name and number. Where the tone would change the meaning, stop and ask me."},
    {"id":"proofread","group":"WORDS","title":"Proofread","note":"Fix errors, keep my voice","icon":"check","prompt":"Proofread this. Fix grammar, spelling and flow, keep my voice, and mark any sentence whose meaning is unclear instead of guessing."},
    {"id":"summarize-doc","group":"WORDS","title":"Summarise a document","note":"Decisions, facts, open questions","icon":"file","prompt":"Summarise this document. Keep its decisions, its numbers, its open questions and anything with a date. Leave out the rest."},
    {"id":"translate","group":"WORDS","title":"Translate","note":"Same meaning, natural wording","icon":"file","prompt":"Translate this into the language I name. Keep names and formatting, use natural wording, and note any phrase that has no direct match."},
    {"id":"presentation","group":"WORDS","title":"Talk outline","note":"One idea per slide","icon":"grid","prompt":"Plan a short talk on this for the audience I name. Give the opening line, one point per slide, and the line I should end on."},
    {"id":"social-caption","group":"WORDS","title":"Post text","note":"Plain words, no hype","icon":"file","prompt":"Write three short posts about this for the platform I name. No hashtag spam, no fake urgency, no claims I cannot support."},
    {"id":"technical-docs","group":"WORDS","title":"How it works","note":"Docs that match the code","icon":"file","prompt":"Write the docs for this piece. Explain what it does, how to set it up, what can go wrong and one worked example. Stay inside what the code actually does."},

    /* ---------- research ---------- */
    {"id":"research","group":"RESEARCH","title":"Research a question","note":"Sources first, opinion last","icon":"search"},
    {"id":"deep-dive","group":"RESEARCH","title":"Deep briefing","note":"Background, now, open questions","icon":"grid","prompt":"Give me a deep briefing on this topic: the background, the current state, the main views, what is still uncertain and what it means in practice. Link each claim."},
    {"id":"compare-sources","group":"RESEARCH","title":"Compare sources","note":"Where they agree and differ","icon":"search","prompt":"Compare these sources. Show where they agree, where they conflict, how current each one is and which evidence is strongest. Link everything."},
    {"id":"fact-check","group":"RESEARCH","title":"Check a claim","note":"Evidence, not vibes","icon":"check","prompt":"Check this claim. Find the best primary source, say what is confirmed and what is not, and name the fact that would change the answer."},
    {"id":"market-research","group":"RESEARCH","title":"Who else does this","note":"Alternatives and the open gap","icon":"grid","prompt":"Research the field around this idea. List the closest alternatives, what each does well, what people still lack, and label every guess as a guess."},
    {"id":"product-compare","group":"RESEARCH","title":"Compare options","note":"Same criteria for each","icon":"check","prompt":"Compare these options on the same short list of criteria. Use current facts and prices from official pages, and say which one fits my case."},
    {"id":"trend-report","group":"RESEARCH","title":"What is changing","note":"Signals, dates and noise","icon":"spark","prompt":"Tell me what is actually changing in this area. Keep to dated, checkable signals, separate them from hype, and say what to watch next."},
    {"id":"company-research","group":"RESEARCH","title":"Study a company","note":"Products, model, recent news","icon":"grid","prompt":"Research this company from its own pages and independent reporting. Cover what it sells, how it earns, what changed lately and what is unclear."},
    {"id":"explain-topic","group":"RESEARCH","title":"Explain it to me","note":"From the basics, with an example","icon":"file","prompt":"Explain this to me from the start. Use one everyday example, define the words I would not know, then ask me one question to check I followed."},
    {"id":"data-summary","group":"RESEARCH","title":"Read my data","note":"Patterns, limits, next question","icon":"grid","prompt":"Look at this data. Explain the fields, name the patterns, point out anything odd, and say what the data cannot tell us."},

    /* ---------- pictures ---------- */
    {"id":"image-concept","group":"PICTURES","title":"Plan an image","note":"Subject, light, colour, use","icon":"image","prompt":"Plan an image for this. Give me the subject, the framing, the light, the colours and the material, then one prompt I can paste into an image tool."},
    {"id":"concept-art","group":"PICTURES","title":"Concept art","note":"A world with one rule","icon":"spark","prompt":"Explore three concept directions for this world. For each, give the setting, the mood, the main shapes and the colour range. Then say which one is clearest."},
    {"id":"logo-brief","group":"PICTURES","title":"Logo brief","note":"What the mark must do","icon":"grid","prompt":"Write a logo brief for this project. Cover who sees it, where it appears, the shapes to avoid, and three directions worth drawing."},
    {"id":"icon-system","group":"PICTURES","title":"Icon rules","note":"One grid, one stroke, one weight","icon":"grid","prompt":"Set the rules for an icon set for this product: the grid, the stroke width, the corners, the sizes and the few shapes that repeat. Keep it small enough to draw."},
    {"id":"storyboard","group":"PICTURES","title":"Storyboard","note":"Shot by shot","icon":"file","prompt":"Storyboard this scene. Give each shot its framing, what moves, how it cuts to the next, and the one detail the viewer must notice."},
    {"id":"video-plan","group":"PICTURES","title":"Short video plan","note":"Hook, shots, timing, sound","icon":"play","prompt":"Plan a short video for this. Give me the first three seconds, the shot list with timing, the text on screen and the sound. No filler shots."},
    {"id":"thumbnail","group":"PICTURES","title":"Thumbnail idea","note":"Readable at a glance","icon":"image","prompt":"Design a thumbnail for this. Name the one thing the eye should hit first, keep the text to a few words, and do not promise more than the content gives."},
    {"id":"product-visual","group":"PICTURES","title":"Product shot","note":"Angle, light and message","icon":"grid","prompt":"Plan a product shot for this item. Describe the angle, the light, the surface, the background and the single thing the picture should say."},
    {"id":"three-d-render","group":"PICTURES","title":"3D render brief","note":"Form, material, camera","icon":"spark","prompt":"Write a 3D render brief for this. Describe the shape and size, the material, the light, the lens and the setting, in enough detail to build it."},
    {"id":"audio-script","group":"PICTURES","title":"Voice script","note":"Written to be spoken","icon":"file","prompt":"Write this as a script to be read aloud. Use short sentences, mark the pauses, and cut anything that only works on a page."},

    /* ---------- plan ---------- */
    {"id":"week-plan","group":"PLAN","title":"Plan the week","note":"Real hours, real order","icon":"file","prompt":"Plan my week for the work I list. Use the hours I really have, put the hard thing first, leave space for the unexpected, and mark what can wait."},
    {"id":"meeting-brief","group":"PLAN","title":"Meeting brief","note":"Agenda, questions, decision","icon":"file","prompt":"Write a brief for this meeting. Give a short agenda, the questions to ask, the decision we must reach and what happens if we do not."},
    {"id":"decision-note","group":"PLAN","title":"Decision note","note":"Options, reasons, cost of being wrong","icon":"check","prompt":"Help me write a decision note. List the real options, the reason for each, what it costs if we are wrong, and the one detail that decides it."},
    {"id":"project-plan","group":"PLAN","title":"Project plan","note":"Order, owners, checks","icon":"grid","prompt":"Turn this project into a plan. Give the order of work, what each step produces, who decides, and how we will know each step is done."},
    {"id":"launch-checklist","group":"PLAN","title":"Launch checklist","note":"Nothing skipped at the end","icon":"check","prompt":"Write the checklist for shipping this. Cover the content, the links, the tests, the rollback and the first hour after launch. Keep it to things a person can tick."},
    {"id":"estimate-work","group":"PLAN","title":"Size the work","note":"Split it before you guess","icon":"grid","prompt":"Help me size this work. Split it into parts I can finish, say what each part depends on, and give a range, not one number. Say what would move it most."},
    {"id":"week-review","group":"PLAN","title":"Look back at the week","note":"What moved, what stalled","icon":"refresh","prompt":"Help me review the week. Ask me what I planned and what I finished, then name the pattern, the cause and one change for next week."},
    {"id":"risk-list","group":"PLAN","title":"Risk list","note":"What could go wrong, and when","icon":"warn","prompt":"List the real risks in this plan. For each, give how likely it is, how bad it would be, the early sign and the cheap action to reduce it."},
    {"id":"brief-for-someone","group":"PLAN","title":"Brief for a person","note":"Enough to start without me","icon":"file","prompt":"Write a brief for the person doing this. Give the goal, the limits, the example of good work, the deadline and what to ask me if stuck."},

    /* ---------- desk ---------- */
    {"id":"projects","group":"DESK","title":"Projects","note":"Chats and files in one place","icon":"grid"},
    {"id":"search-projects","group":"DESK","title":"Find a project","note":"Search your projects","icon":"search"},
    {"id":"files","group":"DESK","title":"Files","note":"Read and edit the project files","icon":"file"},
    {"id":"export-project","group":"DESK","title":"Save a copy","note":"Download the files you built","icon":"download"},
    {"id":"shortcuts","group":"DESK","title":"My shortcuts","note":"Your own one-tap starts","icon":"spark"},
    {"id":"library","group":"DESK","title":"Sources","note":"PDFs, links and pasted text","icon":"file"},
    {"id":"skills","group":"DESK","title":"Ready skills","note":"Short prompts that do one job","icon":"spark"},
    {"id":"templates","group":"DESK","title":"Templates","note":"Small projects to start from","icon":"box"},
    {"id":"schedules","group":"DESK","title":"Scheduled runs","note":"The same task, at a set time","icon":"refresh"},
    {"id":"reminders","group":"DESK","title":"Timed notes","note":"One note, one moment","icon":"bell"},
    {"id":"memory","group":"DESK","title":"What Classic keeps","note":"Facts and rules you saved","icon":"brain"},
    {"id":"refine-memory","group":"DESK","title":"Tidy the notes","note":"Merge what repeats","icon":"spark"},
    {"id":"models","group":"DESK","title":"Model list","note":"What each model does well","icon":"spark"},
    {"id":"choose-model","group":"DESK","title":"Pick a model","note":"Swap the engine for this chat","icon":"spark"},
    {"id":"provider","group":"DESK","title":"Add a key","note":"Connect a provider","icon":"key"},
    {"id":"connection","group":"DESK","title":"Key check","note":"Is this chat ready to send","icon":"check"},
    {"id":"connectors","group":"DESK","title":"Connections","note":"Tools Classic can call","icon":"plug"},
    {"id":"tools","group":"DESK","title":"Tool list","note":"Every tool, and how it helps","icon":"grid"},
    {"id":"guides","group":"DESK","title":"Setup help","note":"Connect a model, step by step","icon":"file"},
    {"id":"themes","group":"DESK","title":"Colours","note":"Light, dark and the accent","icon":"palette"},
    {"id":"profile","group":"DESK","title":"Account","note":"Name, sign-in and devices","icon":"check"},
    {"id":"edit-name","group":"DESK","title":"Your name","note":"What the home screen says","icon":"save"},
    {"id":"backup","group":"DESK","title":"Backup","note":"One file with your data","icon":"download"},
    {"id":"pair-device","group":"DESK","title":"Link a phone","note":"One code, ten minutes","icon":"plug"},
    {"id":"sync-device","group":"DESK","title":"Sync","note":"Move this work to a device","icon":"refresh"},
    {"id":"privacy-review","group":"DESK","title":"What leaves this device","note":"Plain facts about data","icon":"key","prompt":"Explain what happens to my data in Classic. Cover what stays in this browser, what an account adds, and where a model request goes. Use only what the app shows me; do not guess."},
    {"id":"manage-data","group":"DESK","title":"Manage my data","note":"Export, clear, or start clean","icon":"file"},
    {"id":"free-models","group":"DESK","title":"Free models today","note":"Check terms before you use one","icon":"search","prompt":"Find models that are free to use this week. Check each provider's own page for limits and tool support, and link every claim. Say plainly when you cannot confirm something."},
    {"id":"prompt-engineering","group":"DESK","title":"Sharper prompt","note":"Say exactly what you want","icon":"spark","prompt":"Make this prompt sharper. Keep my goal, cut the vague parts, add the limits that matter and end with how I will judge the answer."},
    {"id":"build-mcp","group":"DESK","title":"Connect a service","note":"Build a small MCP tool","icon":"plug","prompt":"Help me connect this service as an MCP tool. Read its public docs, pick the smallest useful set of actions, check the inputs and keep the key out of the code."},
    {"id":"test-connection","group":"DESK","title":"Test the key","note":"One small safe request","icon":"check","prompt":"Help me test whether my model key works with one small, harmless request. Do not print the key. If it fails, explain the exact error the provider sent."},

    /* ---------- learn ---------- */
    {"id":"learn-python","group":"LEARN","title":"Learn Python","note":"One idea, one exercise","icon":"code","prompt":"Teach me Python at my level. Give one idea, one small runnable example and one exercise, then wait for my answer before the next step."},
    {"id":"learn-web","group":"LEARN","title":"Learn the web","note":"HTML, CSS and JavaScript","icon":"code","prompt":"Teach me how a web page works. Show the smallest page that uses HTML, CSS and JavaScript together, then give me one small change to try."},
    {"id":"learn-api","group":"LEARN","title":"Learn an API","note":"From the official docs","icon":"plug","prompt":"Teach me this API from its official docs. Start with what one call needs, show a working example, then let me change one part myself."},
    {"id":"explain-concept","group":"LEARN","title":"A hard idea","note":"Plain words, one example","icon":"brain","prompt":"Explain this idea in plain words. Start with what problem it solves, give one example, then check me with one question."},
    {"id":"coding-challenge","group":"LEARN","title":"Small challenge","note":"A task at my level","icon":"code","prompt":"Set me a coding task at my level. Give the goal, the limits and two examples. Do not give the answer until I send my attempt."},
    {"id":"interview-practice","group":"LEARN","title":"Interview practice","note":"One question at a time","icon":"chat","prompt":"Practise an interview with me for the role I name. Ask one question, wait, then say what was strong and what was thin. Keep it kind and specific."},
    {"id":"vocabulary","group":"LEARN","title":"Words to keep","note":"Learn, then be tested","icon":"file","prompt":"Teach me a small set of words for the language and level I name. Use each in a sentence, then quiz me and bring back the ones I miss."},
    {"id":"guided-tutorial","group":"LEARN","title":"Guided build","note":"Learn by making one thing","icon":"grid","prompt":"Walk me through building a small version of this. Give one step at a time, say why it matters, and wait for me before the next step."},
    {"id":"study-plan","group":"LEARN","title":"Study plan","note":"Short sessions, real review","icon":"file","prompt":"Plan my study for this topic and deadline. Use short sessions, one practice task each, and a review point at the end of every week."}
  ];

  var MENU_CATEGORIES = [
    { id: 'ALL', label: 'Everything', note: 'The whole shelf', icon: 'grid' },
    { id: 'FAVORITES', label: 'Saved', note: 'Your own picks', icon: 'spark' },
    { id: 'RECENT', label: 'Recent', note: 'Where you were last', icon: 'refresh' },
    { id: 'START', label: 'Start here', note: 'Small moves and shortcuts', icon: 'plus' },
    { id: 'BUILD', label: 'Build', note: 'Sites, apps, games, bots', icon: 'globe' },
    { id: 'CODE', label: 'Code', note: 'Fix, review, test, explain', icon: 'code' },
    { id: 'WORDS', label: 'Words', note: 'Draft, cut, translate', icon: 'file' },
    { id: 'RESEARCH', label: 'Research', note: 'Check facts, compare sources', icon: 'search' },
    { id: 'PICTURES', label: 'Pictures', note: 'Image, art, video, voice', icon: 'image' },
    { id: 'PLAN', label: 'Planning', note: 'Weeks, meetings, launches', icon: 'check' },
    { id: 'DESK', label: 'Your desk', note: 'Files, keys, settings', icon: 'gear' },
    { id: 'LEARN', label: 'Learn', note: 'Practice with feedback', icon: 'brain' }
  ];

  function launchPrompt(prompt) {
    newThread(S.proj || '');
    var input = C.$('#in');
    if (!input) return;
    input.value = prompt;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  function runMenuCommand(id) {
    recordMenuUse(id);
    if (id === 'new-chat') return newThread('');
    if (id === 'new-project') {
      var projectName = prompt('Name your project');
      if (projectName && projectName.trim()) newThread(projectName.trim());
      return;
    }
    if (id === 'continue') {
      var latest = list().slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
        .filter(function (item) { return (item.turns || []).length; })[0];
      if (latest) switchTo(latest.id);
      else newThread('');
      return;
    }
    if (id === 'chats') return openThreads();
    if (id === 'search-chats') {
      openThreads('');
      setTimeout(function () { var input = C.$('.sheet .hx-list-search'); if (input) input.focus(); }, 70);
      return;
    }
    if (id === 'projects') {
      var section = C.$('#menuProjects');
      if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (id === 'search-projects') {
      openProjects('');
      setTimeout(function () { var input = C.$('.sheet .hx-list-search'); if (input) input.focus(); }, 70);
      return;
    }
    if (id === 'website') return launchPrompt('Build a complete, polished, responsive website. Start by understanding the audience and purpose, then create the actual files and a working preview.');
    if (id === 'game') return launchPrompt('Create a playable browser game with clear controls, a satisfying gameplay loop, scoring, restart and polished feedback.');
    if (id === 'bot') return launchPrompt('Build a Discord bot with useful slash commands, safe permission checks, clear setup instructions and a complete project structure.');
    if (id === 'research') return launchPrompt('Research this topic carefully, compare trustworthy sources, separate facts from assumptions and provide useful source links: ');
    if (id === 'writing') return launchPrompt('Help me write and improve this. Keep the wording natural and clear: ');
    if (id === 'brainstorm') return launchPrompt('Help me brainstorm strong, original ideas. First explore different directions, then explain the best ones and why they work.');
    if (id === 'prompts') return C.Plus && C.Plus.openPrompts();
    if (id === 'workspace' || id === 'files' || id === 'preview') return C.UI.showView('build');
    if (id === 'export-project') return C.Workspace.download();
    if (id === 'models') return C.Plus && C.Plus.openModels();
    if (id === 'provider') return C.Plus && C.Plus.openSettings();
    if (id === 'connection') {
      var provider = C.PROVIDERS[S.cfg.provider] || {};
      var ready = !!provider.keyless || !!C.keyFor(S.cfg) || (provider.oauth && C.Pollinations && C.Pollinations.connected());
      C.toast(ready ? (provider.label || 'AI provider') + ' is connected · ' + C.modelName(S.cfg) : 'No API connection for ' + (provider.label || 'the selected provider') + ' yet.');
      return;
    }
    if (id === 'connectors' || id === 'tools') return C.UI.showView('conn');
    if (id === 'guides') return C.UI.showView('guide');
    if (id === 'memory') return C.UI.showView('mem');
    if (id === 'refine-memory') {
      C.UI.showView('mem');
      setTimeout(function () { var b = C.$('#btnEvolve'); if (b) b.click(); }, 80);
      return;
    }
    if (id === 'profile') return C.Auth && (C.Auth.current() ? C.Auth.showProfile() : C.Auth.showGate());
    if (id === 'edit-name') return C.Plus && C.Plus.openSettings();
    if (id === 'themes') return C.Settings ? C.Settings.open('appearance') : C.UI.themePicker();
    if (id === 'backup') return C.Plus && C.Plus.exportData ? C.Plus.exportData() : C.toast('Backup export is unavailable.');
    if (id === 'command-palette') {
      var paletteButton = C.$('#palBtn');
      if (paletteButton) paletteButton.click();
      return;
    }
    if (id === 'recent-activity') return openThreads();
    if (id === 'pair-device') return C.Auth && (C.Auth.current() ? C.Auth.showHandoffCode() : C.Auth.showGate());
    if (id === 'sync-device') return C.Auth && (C.Auth.current() ? C.Auth.showProfile() : C.Auth.showGate());
    if (id === 'choose-model') return C.Plus && C.Plus.openModels();
    var launcher = MENU_COMMANDS.filter(function (item) { return item.id === id; })[0];
    if (launcher && launcher.prompt) return launchPrompt(launcher.prompt);
    C.toast('This workflow is not available right now.');
  }

  function recordMenuUse(id) {
    var recent = C.load('menuRecent', []);
    if (!Array.isArray(recent)) recent = [];
    recent = [id].concat(recent.filter(function (value) { return value !== id; })).slice(0, 12);
    C.save('menuRecent', recent);
  }

  function renderMenuCommands(host) {
    var section = el('section', 'menu-command-center');
    var categoryRail = el('aside', 'menu-category-rail');
    categoryRail.setAttribute('aria-label', 'Menu categories');
    categoryRail.appendChild(el('div', 'menu-category-heading', 'THE SHELF'));
    categoryRail.appendChild(el('p', 'menu-category-caption', 'Pick a start. Change it once it is in the box.'));
    var categoryButtons = {};
    var activeCategory = 'ALL';
    var pageSize = 24;
    var shownCount = pageSize;
    var library = el('div', 'menu-library');
    var head = el('div', 'menu-command-head');
    var intro = el('div', 'menu-command-intro');
    var heading = el('h2', '', 'Every start');
    var subheading = el('p', '', 'A short prompt for most jobs. Send it, then make it fit.');
    intro.appendChild(heading);
    intro.appendChild(subheading);
    head.appendChild(intro);
    var total = el('span', 'menu-command-count', MENU_COMMANDS.length + ' STARTS');
    head.appendChild(total);
    library.appendChild(head);

    var searchWrap = el('label', 'menu-search');
    searchWrap.appendChild(C.icon('search'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search the shelf…';
    search.setAttribute('aria-label', 'Search Menu workflows');
    search.autocomplete = 'off';
    searchWrap.appendChild(search);
    var shortcut = el('span', 'menu-search-shortcut', '/');
    shortcut.setAttribute('aria-hidden', 'true');
    searchWrap.appendChild(shortcut);
    library.appendChild(searchWrap);

    var results = el('div', 'menu-command-grid');
    results.setAttribute('aria-live', 'polite');
    var empty = el('div', 'menu-no-results hide');
    empty.appendChild(el('b', '', 'Nothing matched that search'));
    empty.appendChild(el('span', '', 'Try another phrase or choose a different category.'));
    library.appendChild(results);
    library.appendChild(empty);
    var footer = el('div', 'menu-results-footer');
    var count = el('div', 'menu-results-count', 'Showing ' + MENU_COMMANDS.length + ' starts');
    var clear = el('button', 'menu-clear-search', 'Clear search');
    clear.type = 'button';
    clear.onclick = function () { search.value = ''; setCategory('ALL'); };
    footer.appendChild(count);
    footer.appendChild(clear);
    library.appendChild(footer);
    var more = el('button', 'menu-load-more', 'Show more');
    more.type = 'button';
    more.onclick = function () { shownCount += pageSize; paint(); };
    library.appendChild(more);

    function savedIds(key) {
      var value = C.load(key, []);
      return Array.isArray(value) ? value.filter(function (id) {
        return MENU_COMMANDS.some(function (item) { return item.id === id; });
      }) : [];
    }
    function categoryCount(category) {
      if (category === 'ALL') return MENU_COMMANDS.length;
      if (category === 'FAVORITES') return savedIds('menuFavorites').length;
      if (category === 'RECENT') return savedIds('menuRecent').length;
      return MENU_COMMANDS.filter(function (item) { return item.group === category; }).length;
    }
    function setCategory(id) {
      activeCategory = id;
      shownCount = pageSize;
      MENU_CATEGORIES.forEach(function (item) {
        var button = categoryButtons[item.id];
        if (!button) return;
        var active = item.id === activeCategory;
        button.classList.toggle('on', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      paint();
    }
    MENU_CATEGORIES.forEach(function (item) {
      var button = el('button', 'menu-category-button' + (item.id === activeCategory ? ' on' : ''));
      button.type = 'button';
      button.setAttribute('aria-pressed', item.id === activeCategory ? 'true' : 'false');
      button.appendChild(C.icon(item.icon));
      var label = el('span', 'menu-category-label', item.label);
      button.appendChild(label);
      var badge = el('span', 'menu-category-count', String(categoryCount(item.id)));
      button.appendChild(badge);
      button.title = item.note;
      button.onclick = function () { setCategory(item.id); };
      categoryButtons[item.id] = button;
      categoryRail.appendChild(button);
    });

    function starMarkup() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.75 5.57 6.15.9-4.45 4.34 1.05 6.12L12 17.04l-5.5 2.89 1.05-6.12L3.1 9.47l6.15-.9L12 3Z"/></svg>';
    }
    function paint() {
      results.textContent = '';
      var query = search.value.toLowerCase().trim();
      var favorites = savedIds('menuFavorites');
      var recent = savedIds('menuRecent');
      var ordered = MENU_COMMANDS.slice();
      if (activeCategory === 'FAVORITES') ordered = ordered.filter(function (item) { return favorites.indexOf(item.id) >= 0; });
      else if (activeCategory === 'RECENT') {
        ordered = recent.map(function (id) {
          return MENU_COMMANDS.filter(function (item) { return item.id === id; })[0];
        }).filter(Boolean);
      } else if (activeCategory !== 'ALL') {
        ordered = ordered.filter(function (item) { return item.group === activeCategory; });
      }
      var visible = ordered.filter(function (item) {
        var haystack = (item.title + ' ' + item.note + ' ' + item.group).toLowerCase();
        return !query || haystack.indexOf(query) >= 0;
      });
      var category = MENU_CATEGORIES.filter(function (item) { return item.id === activeCategory; })[0];
      heading.textContent = activeCategory === 'ALL' ? 'Every start' : (category ? category.label : 'Explore workflows');
      subheading.textContent = category ? category.note + ' · ' + (activeCategory === 'ALL' ? MENU_COMMANDS.length + ' starts, ready to send' : categoryCount(activeCategory) + ' available') : 'Find a useful next step.';
      total.textContent = activeCategory === 'ALL' ? MENU_COMMANDS.length + ' STARTS' : String(categoryCount(activeCategory)) + ' IN CATEGORY';
      MENU_CATEGORIES.forEach(function (item) {
        var badge = categoryButtons[item.id] && categoryButtons[item.id].querySelector('.menu-category-count');
        if (badge) badge.textContent = String(categoryCount(item.id));
      });
      visible.slice(0, shownCount).forEach(function (item, index) {
        var card = el('article', 'menu-action-card');
        card.style.setProperty('--menu-index', index);
        var launch = el('button', 'menu-action-main');
        launch.type = 'button';
        launch.title = item.note;
        var icon = el('span', 'menu-action-icon');
        icon.innerHTML = C.iconHTML(item.icon);
        launch.appendChild(icon);
        var copy = el('span', 'menu-action-copy');
        copy.appendChild(el('b', '', item.title));
        copy.appendChild(el('small', '', item.note));
        launch.appendChild(copy);
        var arrow = el('span', 'menu-action-arrow');
        arrow.innerHTML = C.iconHTML('arrow');
        launch.appendChild(arrow);
        launch.onclick = function () { runMenuCommand(item.id); };
        card.appendChild(launch);

        var favorite = el('button', 'menu-favorite-toggle' + (favorites.indexOf(item.id) >= 0 ? ' is-saved' : ''));
        favorite.type = 'button';
        favorite.innerHTML = starMarkup();
        favorite.title = favorites.indexOf(item.id) >= 0 ? 'Remove from favorites' : 'Add to favorites';
        favorite.setAttribute('aria-label', favorite.title);
        favorite.setAttribute('aria-pressed', favorites.indexOf(item.id) >= 0 ? 'true' : 'false');
        favorite.onclick = function () {
          var updated = savedIds('menuFavorites');
          if (updated.indexOf(item.id) >= 0) updated = updated.filter(function (id) { return id !== item.id; });
          else updated.unshift(item.id);
          C.save('menuFavorites', updated);
          paint();
        };
        card.appendChild(favorite);
        results.appendChild(card);
      });
      empty.classList.toggle('hide', !!visible.length);
      count.textContent = 'Showing ' + Math.min(shownCount, visible.length) + ' of ' + visible.length;
      more.classList.toggle('hide', visible.length <= shownCount);
      clear.classList.toggle('hide', !query && activeCategory === 'ALL');
    }
    search.addEventListener('input', function () { shownCount = pageSize; paint(); });
    section.addEventListener('keydown', function (event) {
      if (event.key === '/' && event.target !== search && !event.metaKey && !event.ctrlKey && !event.altKey) {
        var target = event.target;
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
        event.preventDefault();
        search.focus();
      }
    });
    categoryRail.appendChild(el('div', 'menu-category-footer', MENU_COMMANDS.length + ' STARTS · MAKE THEM YOURS'));
    section.appendChild(categoryRail);
    section.appendChild(library);
    paint();
    host.appendChild(section);
  }

  /* ---------- the home screen ---------- */
  function homeTile(icon, title, note, onClick) {
    var b = el('button', 'launch');
    b.type = 'button';
    var ic = el('span', 'launch-ic');
    ic.innerHTML = C.iconHTML(icon);
    b.appendChild(ic);
    b.appendChild(el('b', null, title));
    b.appendChild(el('small', null, note));
    var arrow = el('span', 'lk-arrow');
    arrow.innerHTML = C.iconHTML('arrow');
    b.appendChild(arrow);
    b.onclick = onClick;
    return b;
  }

  function homeRow(t, isProject) {
    var row = el('div', 'home-row');
    var open = el('button', 'home-row-open');
    open.type = 'button';
    open.appendChild(el('span', 'hr-mark', isProject ? 'P' : 'C'));
    var body = el('span', 'hr-body');
    body.appendChild(el('span', 'hr-title', isProject ? t.name : (t.title || 'New chat')));
    body.appendChild(el('span', 'hr-sub',
      isProject
        ? t.threads + (t.threads === 1 ? ' chat' : ' chats') + ' · ' + t.lastTitle
        : (t.project || 'Personal') + ' · ' + ago(t.updated || Date.now())));
    open.appendChild(body);
    open.onclick = function () {
      if (isProject) { if (t.lastId) switchTo(t.lastId); }
      else switchTo(t.id);
    };
    row.appendChild(open);
    if (!isProject) {
      var acts = el('div', 'home-row-acts');
      var rename = el('button', 'iconbtn xs');
      rename.type = 'button';
      rename.innerHTML = C.iconHTML('save');
      rename.title = 'Rename chat';
      rename.setAttribute('aria-label', 'Rename chat');
      rename.onclick = function (e) {
        e.stopPropagation();
        var name = prompt('Rename this chat', t.title);
        if (name && name.trim()) renameThread(t.id, name.trim());
      };
      acts.appendChild(rename);
      var del = el('button', 'iconbtn xs');
      del.type = 'button';
      del.innerHTML = C.iconHTML('trash');
      del.title = 'Delete chat';
      del.setAttribute('aria-label', 'Delete chat');
      del.onclick = function (e) {
        e.stopPropagation();
        if (confirm('Delete "' + t.title + '"?')) removeThread(t.id);
      };
      acts.appendChild(del);
      row.appendChild(acts);
    }
    return row;
  }

  function openWorkflowLibrary() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Prompt shelf'));
    sheet.appendChild(el('p', 'sd', 'Short starts for real work. Pick one, then make it yours.'));
    renderMenuCommands(sheet);
  }

  function renderHome(host) {
    atHome = true;
    document.body.classList.add('on-home');
    host.textContent = '';

    var g = greeting();
    var wrap = el('div', 'home');
    wrap.setAttribute('data-home', '1');

    /* hero */
    var hero = el('section', 'home-hero');
    hero.appendChild(el('p', 'home-kicker', 'YOUR DESK'));

    var h1 = el('h1', 'home-title');
    h1.setAttribute('data-reveal', 'words');
    var words = String(g.a || 'Hello').trim().split(/\s+/);
    words.forEach(function (word, i) {
      var s = el('span', 'word', word);
      s.style.setProperty('--i', i);
      h1.appendChild(s);
      if (i < words.length - 1) h1.appendChild(document.createTextNode(' '));
    });
    hero.appendChild(h1);

    var lede = el('p', 'home-lede', 'Ask for a page, a game, a bot or a plan. Classic writes the files, runs them here and keeps the chat beside them.');
    lede.setAttribute('data-reveal', 'blur');
    hero.appendChild(lede);

    var actions = el('div', 'home-actions');
    var startChat = el('button', 'btn primary magnet', 'Say something');
    startChat.type = 'button';
    startChat.onclick = function () { newThread(S.proj || ''); };
    actions.appendChild(startChat);
    var studio = el('button', 'btn ghost', 'Open the room');
    studio.type = 'button';
    studio.onclick = function () { C.UI.showView('build'); };
    actions.appendChild(studio);
    var workflows = el('button', 'btn ghost', 'Prompt shelf');
    workflows.type = 'button';
    workflows.onclick = function () { C.UI.showView('workflows'); };
    actions.appendChild(workflows);
    hero.appendChild(actions);

    /* a quiet invitation, never a wall: the home screen is open to everyone */
    if (C.Auth && !C.Auth.current() && !C.load('gate_skip', false)) {
      var guest = el('div', 'guest-card');
      var gcCopy = el('div', 'gc-copy');
      gcCopy.appendChild(el('b', null, 'Everything here is kept in this browser.'));
      gcCopy.appendChild(el('span', null, 'An account keeps it on your other devices as well.'));
      guest.appendChild(gcCopy);
      var gcActs = el('div', 'gc-acts');
      var useFree = el('button', 'btn primary sm', 'Use Classic without an account');
      useFree.type = 'button';
      useFree.onclick = function () {
        if (C.Auth) C.Auth.skipGate();
        renderHome(host);
      };
      var signIn = el('button', 'btn ghost sm', 'Sign in');
      signIn.type = 'button';
      signIn.onclick = function () { if (C.Auth) C.Auth.showGate(); };
      gcActs.appendChild(useFree);
      gcActs.appendChild(signIn);
      guest.appendChild(gcActs);
      hero.appendChild(guest);
    }

    var visual = el('div', 'hero-visual');
    visual.setAttribute('aria-hidden', 'true');
    var art = el('img', 'hero-art');
    art.src = 'assets/hero.jpg';
    art.alt = '';
    art.width = 1392;
    art.height = 752;
    art.decoding = 'async';
    art.loading = 'lazy';
    art.setAttribute('fetchpriority', 'low');
    visual.appendChild(art);
    hero.appendChild(visual);

    var provider = C.PROVIDERS[S.cfg.provider] || {};
    var status = el('div', 'home-status');
    var modelLine = el('span');
    modelLine.appendChild(el('i', 'dot pulse'));
    modelLine.appendChild(el('b', null, C.modelName(S.cfg)));
    status.appendChild(modelLine);
    status.appendChild(el('span', null, provider.label || 'This device'));
    status.appendChild(el('span', null, C.load('seen_at', 0) ? 'kept on this device' : 'nothing saved yet'));
    hero.appendChild(status);
    wrap.appendChild(hero);


    /* continue */
    var latest = list().slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
      .filter(function (t) { return (t.turns || []).length; })[0];
    if (latest) {
      var card = el('button', 'home-continue');
      card.type = 'button';
      var copy = el('span');
      copy.appendChild(el('span', 'hc-kicker', latest.project ? 'BACK TO YOUR PROJECT' : 'WHERE YOU STOPPED'));
      copy.appendChild(el('span', 'hc-title', latest.project || latest.title));
      copy.appendChild(el('span', 'hc-sub', latest.title + ' · ' + ago(latest.updated)));
      card.appendChild(copy);
      var arrow = el('span', 'hc-arrow');
      arrow.innerHTML = C.iconHTML('arrow');
      card.appendChild(arrow);
      card.onclick = function () { switchTo(latest.id); };
      wrap.appendChild(card);
    }

    /* launch */
    var launch = el('section', 'home-section');
    var launchHead = el('div', 'home-head');
    launchHead.appendChild(el('h2', null, 'START HERE'));
    var allWorkflows = el('button', 'linky', 'See the full shelf');
    allWorkflows.type = 'button';
    allWorkflows.onclick = openWorkflowLibrary;
    launchHead.appendChild(allWorkflows);
    launch.appendChild(launchHead);
    var grid = el('div', 'launch-grid');
    grid.appendChild(homeTile('globe', 'Website', 'A real page, ready to open', function () {
      launchPrompt('Build a complete, polished, responsive website. Start by understanding the audience and purpose, then create the actual files and a working preview.');
    }));
    grid.appendChild(homeTile('game', 'Game', 'Play it right in the preview', function () {
      launchPrompt('Create a playable browser game with clear controls, a satisfying gameplay loop, scoring, restart and polished feedback.');
    }));
    grid.appendChild(homeTile('bot', 'Discord bot', 'Commands, checks and setup', function () {
      launchPrompt('Build a Discord bot with useful slash commands, safe permission checks, clear setup instructions and a complete project structure.');
    }));
    grid.appendChild(homeTile('search', 'Research', 'Compare sources, keep the links', function () {
      launchPrompt('Research this topic carefully, compare trustworthy sources, separate facts from assumptions and provide useful source links: ');
    }));
    grid.appendChild(homeTile('file', 'Write', 'Draft, edit and improve', function () {
      launchPrompt('Help me write and improve this. Keep the wording natural and clear: ');
    }));
    grid.appendChild(homeTile('grid', 'Model arena', 'Two models, one prompt', function () {
      if (C.Arena) C.Arena.open();
    }));
    grid.appendChild(homeTile('refresh', 'Schedules', 'Recurring tasks in plain words', function () {
      if (C.Schedules) C.Schedules.open();
    }));
    grid.appendChild(homeTile('spark', 'Skills', 'Ready-made expert prompts', function () {
      if (C.Skills) C.Skills.open();
    }));
    launch.appendChild(grid);
    wrap.appendChild(launch);

    /* today: the live widget band, same widgets and picker as before */
    var today = el('section', 'home-section');
    var todayHead = el('div', 'home-head');
    todayHead.appendChild(el('h2', null, 'RIGHT NOW'));
    var custom = el('button', 'linky', 'Choose widgets');
    custom.type = 'button';
    custom.onclick = function () {
      if (C.Widgets && C.Widgets.openPicker) C.Widgets.openPicker();
    };
    todayHead.appendChild(custom);
    today.appendChild(todayHead);
    var widgetHost = el('div', 'home-widgets');
    today.appendChild(widgetHost);
    wrap.appendChild(today);

    /* recent */
    var recent = list().slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).slice(0, 4);
    if (recent.length) {
      var sec = el('section', 'home-section');
      var head = el('div', 'home-head');
      head.appendChild(el('h2', null, 'PICK UP AGAIN'));
      var all = el('button', 'linky', 'See all');
      all.type = 'button';
      all.onclick = openThreads;
      head.appendChild(all);
      sec.appendChild(head);
      var rows = el('div', 'home-list');
      recent.forEach(function (t) { rows.appendChild(homeRow(t, false)); });
      sec.appendChild(rows);
      wrap.appendChild(sec);
    }

    /* projects */
    var projectItems = projects().slice(0, 3);
    var projSec = el('section', 'home-section');
    projSec.id = 'menuProjects';
    var projHead = el('div', 'home-head');
    projHead.appendChild(el('h2', null, 'IN PLAY'));
    var allProjects = el('button', 'linky', 'View all');
    allProjects.type = 'button';
    allProjects.onclick = openProjects;
    projHead.appendChild(allProjects);
    projSec.appendChild(projHead);
    if (!projectItems.length) {
      var empty = el('div', 'home-empty');
      empty.appendChild(el('span', null, 'No projects yet. A project holds its chats and files in one place.'));
      var makeProject = el('button', 'chip', 'New project');
      makeProject.type = 'button';
      makeProject.onclick = function () {
        var name = prompt('Name your project');
        if (name && name.trim()) newThread(name.trim());
      };
      empty.appendChild(makeProject);
      projSec.appendChild(empty);
    } else {
      var projRows = el('div', 'home-list');
      projectItems.forEach(function (p) { projRows.appendChild(homeRow(p, true)); });
      projSec.appendChild(projRows);
    }
    wrap.appendChild(projSec);

    /* footer */
    var foot = el('footer', 'home-foot');
    foot.appendChild(el('span', null, 'Classic · chats and files stay in this browser'));
    var footActions = el('div', 'home-foot-actions');
    var fx = el('button', 'linky', 'Motion: ' + (C.Lumen && C.Lumen.lite() ? 'lite' : 'full'));
    fx.id = 'fxToggle';
    fx.type = 'button';
    fx.title = 'Calm the motion on a slower device';
    footActions.appendChild(fx);
    var lib = el('button', 'linky', 'Prompt shelf');
    lib.type = 'button';
    lib.onclick = openWorkflowLibrary;
    footActions.appendChild(lib);
    foot.appendChild(footActions);
    wrap.appendChild(foot);

    /* a quiet Home Screen note, only where it helps (iPhone Safari) */
    var hint = el('div', 'home-hint hide');
    hint.id = 'homeHint';
    var hintText = el('span');
    hintText.appendChild(el('b', null, 'On iPhone:'));
    hintText.appendChild(document.createTextNode(' tap Share, then Add to Home Screen. It then opens on its own, with no browser bars.'));
    hint.appendChild(hintText);
    var hintClose = el('button', 'iconbtn xs');
    hintClose.type = 'button';
    hintClose.setAttribute('aria-label', 'Dismiss the Home Screen hint');
    hintClose.innerHTML = C.iconHTML('x');
    hintClose.onclick = function () { hint.classList.add('hide'); C.save('a2hsDismissed', 1); };
    hint.appendChild(hintClose);
    wrap.appendChild(hint);

    host.appendChild(wrap);
    if (C.Widgets && C.Widgets.mount) C.Widgets.mount(widgetHost);
    if (C.Lumen) C.Lumen.refresh();
  }

  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      var card = document.querySelector('.hx-bat');
      if (!card) return;
      function paint() {
        var v = Math.round(b.level * 100);
        card.querySelector('.hx-val').textContent = v + '%';
        var deviceName = String(S.cfg.name || '').trim();
        card.querySelector('.hx-sub').textContent = b.charging
          ? 'charging' + (deviceName ? ' · ' + deviceName : '')
          : 'battery' + (deviceName ? ' · ' + deviceName : '');
      }
      paint();
      b.addEventListener('levelchange', paint);
      b.addEventListener('chargingchange', paint);
    }).catch(function () { });
  }

  function renderThreads(initialQuery) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Chats & threads'));
    sheet.appendChild(el('p', 'sd', 'Search the words inside every chat, pin the ones you keep, and sort them into folders.'));
    var search = el('input', 'hx-list-search');
    search.type = 'search';
    search.placeholder = 'Search titles, folders and words inside chats…';
    search.value = initialQuery || '';
    sheet.appendChild(search);
    var chips = el('div', 'cp-chips');
    var host = el('div');
    sheet.appendChild(chips);
    sheet.appendChild(host);
    var folder = '';

    function paintChips() {
      chips.textContent = '';
      var defs = [{ id: '', label: 'All' }, { id: '*', label: 'Pinned' }];
      (C.ChatPro ? C.ChatPro.folderNames() : []).forEach(function (n) { defs.push({ id: n, label: n }); });
      if (!(C.ChatPro ? C.ChatPro.folderNames() : []).length) {
        chips.appendChild(el('span', 'cp-chip-empty', 'No folders yet. Tap + Folder to make one.'));
      }
      defs.forEach(function (d) {
        var b = el('button', 'cp-chip' + (folder === d.id ? ' on' : ''), d.label);
        b.type = 'button';
        b.onclick = function () { folder = d.id; paintChips(); paint(); };
        chips.appendChild(b);
      });
      var add = el('button', 'cp-chip', '+ Folder');
      add.type = 'button';
      add.title = 'Make a folder and put the open chat in it';
      add.onclick = function () {
        var name = prompt('Folder name');
        if (!name || !name.trim()) return;
        var target = list().filter(function (t) { return t.id === activeId(); })[0];
        if (target) C.ChatPro.setFolder(target.id, name.trim());
        folder = name.trim();
        paintChips();
        paint();
        C.toast('Moved the open chat to ' + name.trim());
      };
      chips.appendChild(add);
    }

    function paint() {
      host.textContent = '';
      var q = search.value.toLowerCase().trim();
      var all = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
      var cur = activeId();
      var pinnedIds = C.ChatPro ? C.ChatPro.pinnedOrder() : [];
      function matches(t) {
        if (folder === '*' && pinnedIds.indexOf(t.id) < 0) return false;
        if (folder && folder !== '*' && C.ChatPro && C.ChatPro.folderOf(t.id) !== folder) return false;
        if (!q) return true;
        if ((t.title + ' ' + (t.project || '') + ' ' + (C.ChatPro ? C.ChatPro.folderOf(t.id) : '')).toLowerCase().indexOf(q) >= 0) return true;
        return (t.turns || []).some(function (turn) {
          return String(turn.text || turn.display || '').toLowerCase().indexOf(q) >= 0;
        });
      }
      var visible = all.filter(matches);
      if (!visible.length) {
        if (C.Finish && C.Finish.emptyState) {
          if (q) C.Finish.emptyState(host, 'No chat has those words', 'Search reads the title and every message in a chat.', 'Clear the search', function () { var box = host.querySelector('input[type="search"]'); if (box) { box.value = ''; box.dispatchEvent(new Event('input')); } });
          else if (folder) C.Finish.emptyState(host, 'This folder is empty', 'Move a chat here from its menu, or pick another folder.', 'Show all chats', function () { var allBtn = document.querySelector('.cp-chip'); if (allBtn) allBtn.click(); });
          else C.Finish.emptyState(host, 'No chats yet', 'Send one message and the chat is saved here.', 'Start a chat', function () { C.UI.closeSheet(); if (C.Shell) C.Shell.newThread(''); });
        } else {
          host.appendChild(el('div', 'hx-sub', q ? 'No chat matches that search.' : 'No chats in this folder yet.'));
        }
      }
      var pinned = visible.filter(function (t) { return pinnedIds.indexOf(t.id) >= 0; });
      var rest = visible.filter(function (t) { return pinnedIds.indexOf(t.id) < 0; });
      if (pinned.length) {
        host.appendChild(el('div', 'cp-sec', 'PINNED'));
        pinned.forEach(function (t) {
          var row = threadRow(t);
          if (t.id === cur) row.classList.add('on');
          host.appendChild(row);
        });
        if (rest.length) host.appendChild(el('div', 'cp-sec', 'ALL CHATS'));
      }
      rest.forEach(function (t) {
        var row = threadRow(t);
        if (t.id === cur) row.classList.add('on');
        host.appendChild(row);
      });
      if (q && visible.length) {
        var first = visible[0];
        var hitText = '';
        (first.turns || []).some(function (turn) {
          var text = String(turn.text || turn.display || '');
          if (text.toLowerCase().indexOf(q) >= 0) { hitText = text; return true; }
          return false;
        });
        if (hitText) {
          var at = hitText.toLowerCase().indexOf(q);
          var box = el('div', 'cp-hit');
          box.appendChild(el('b', null, 'In ' + first.title + ': '));
          box.appendChild(document.createTextNode('…' + hitText.slice(Math.max(0, at - 40), at + 120).replace(/\s+/g, ' ') + '…'));
          box.onclick = function () { switchTo(first.id); };
          host.appendChild(box);
        }
      }
    }

    search.oninput = paint;
    paintChips();
    paint();

    var actions = el('div', 'sact');
    var newChatButton = el('button', 'btn', 'New chat');
    newChatButton.onclick = function () { C.UI.closeSheet(); newThread(S.proj || ''); };
    var exportAll = el('button', 'btn ghost', 'Export all chats');
    exportAll.type = 'button';
    exportAll.onclick = function () {
      C.ChatPro.download('classic-chats.json', JSON.stringify({ app: 'classic', kind: 'chats', version: 1, threads: list() }, null, 2), 'application/json');
    };
    var importButton = el('button', 'btn ghost', 'Import a chat');
    importButton.type = 'button';
    var picker = el('input');
    picker.type = 'file';
    picker.accept = 'application/json,.json';
    picker.style.display = 'none';
    picker.onchange = function () {
      var f = picker.files && picker.files[0];
      if (!f) return;
      C.ChatPro.readImport(f, function (chat) {
        var a = list();
        var id = uid();
        a.unshift({ id: id, title: chat.title, turns: chat.turns, files: {}, project: chat.project || '', updated: Date.now() });
        store(a);
        C.save(ACTIVE, id);
        C.UI.closeSheet();
        switchTo(id);
        C.toast('Chat imported');
      });
      picker.value = '';
    };
    importButton.onclick = function () { picker.click(); };
    actions.appendChild(newChatButton);
    actions.appendChild(exportAll);
    actions.appendChild(importButton);
    sheet.appendChild(picker);
    sheet.appendChild(actions);
  }

  function renderProjects(initialQuery) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Projects'));
    sheet.appendChild(el('p', 'sd', 'Each project groups its own chats and workspace files.'));
    var search = el('input', 'hx-list-search');
    search.type = 'search';
    search.placeholder = 'Search projects…';
    search.value = initialQuery || '';
    sheet.appendChild(search);
    var host = el('div', 'hx-project-list');
    sheet.appendChild(host);
    var items = projects();
    function paint() {
      host.textContent = '';
      var q = search.value.toLowerCase().trim();
      var visible = items.filter(function (p) {
        return !q || (p.name + ' ' + p.lastTitle).toLowerCase().indexOf(q) >= 0;
      });
      if (!visible.length) {
        if (C.Finish && C.Finish.emptyState && !initialQuery) {
          C.Finish.emptyState(host, 'No projects yet', 'A project groups chats and files together.', 'Start a chat', function () { C.UI.closeSheet(); if (C.Shell) C.Shell.newThread(''); });
        } else if (C.Finish && C.Finish.emptyState) {
          C.Finish.emptyState(host, 'No project has those words', 'Search reads the project name and its chats.', 'Clear the search', function () { search.value = ''; search.dispatchEvent(new Event('input')); });
        } else host.appendChild(el('div', 'hx-project-empty', 'No matching projects.'));
      }
      visible.forEach(function (p) {
        var row = el('button', 'hx-project-row');
        row.type = 'button';
        row.appendChild(el('span', 'hx-project-mark', 'P'));
        var copy = el('span', 'hx-project-copy');
        copy.appendChild(el('b', null, p.name));
        copy.appendChild(el('small', null, p.threads + (p.threads === 1 ? ' chat' : ' chats') + ' · ' + p.lastTitle));
        row.appendChild(copy);
        row.appendChild(el('span', 'hx-c-arrow', '›'));
        row.onclick = function () { if (p.lastId) switchTo(p.lastId); };
        host.appendChild(row);
      });
    }
    search.oninput = paint;
    paint();
    var actions = el('div', 'sact');
    var make = el('button', 'btn', 'New project');
    make.onclick = function () {
      C.UI.closeSheet();
      var name = prompt('Name your project');
      if (name && name.trim()) newThread(name.trim());
    };
    actions.appendChild(make);
    sheet.appendChild(actions);
  }

  function openProjects(query) { renderProjects(query || ''); }

  function openThreads(query) { renderThreads(query || ''); }

  function paintPreview() {
    var frame = C.$('#pvFrame');
    var empty = C.$('#pvEmpty');
    var url = C.$('#pvUrl');
    if (!frame) return;
    var html = C.Workspace.assemble();
    var entry = C.Workspace.entry();
    if (url) url.textContent = entry || 'preview';
    if (!html) {
      frame.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    frame.hidden = false;
    frame.srcdoc = html;
  }

  function togglePreview() {
    var panel = C.$('#inlinePreview');
    if (!panel) return;
    var open = panel.classList.toggle('open');
    var btn = C.$('#previewBtn');
    if (btn) btn.classList.toggle('on', open);
    if (open) paintPreview();
  }

  function initIntro() {
    var node = C.$('#intro');
    if (!node) { markSeen(); return; }
    var g = greeting();
    var a = C.$('#introA'), b = C.$('#introB');
    if (a) a.textContent = g.a;
    if (b) b.textContent = g.b;
    document.documentElement.classList.add('intro-lock');
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      node.classList.add('out');
      document.documentElement.classList.remove('intro-lock');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 620);
    }
    node.onclick = finish;
    setTimeout(finish, 1500);
  }

  function init() {
    migrate();
    if (!S.turns || !S.turns.length) {
      var a = list();
      var id = activeId();
      var t = a.filter(function (x) { return x.id === id; })[0];
      if (t && (t.turns || []).length) {
        S.turns = t.turns;
        S.files = t.files || S.files;
        S.proj = t.project || '';
        if (C.UI) C.UI.renderThread();
      }
    }
    initIntro();
    if (C.Automations) C.Automations.init();
    if (C.Tiers && C.Tiers.refresh) C.Tiers.refresh();
    atHome = true;
    document.body.classList.add('on-home');
    if (C.UI) {
      C.UI.showView('menu');
      C.UI.renderThread();
    }

    var prev = C.$('#previewBtn');
    if (prev) prev.onclick = togglePreview;
    var pvClose = C.$('#pvClose');
    if (pvClose) pvClose.onclick = togglePreview;
    var pvReload = C.$('#pvReload');
    if (pvReload) pvReload.onclick = paintPreview;
    var threadsBtn = C.$('#threadsBtn');
    if (threadsBtn) threadsBtn.onclick = openThreads;
    var newChatBtn = C.$('#newChatBtn');
    if (newChatBtn) newChatBtn.onclick = function () { newThread(S.proj || ''); };
    if (C.Plus) C.Plus.init();

    document.addEventListener('click', function (e) {
      var panel = e.target.closest && e.target.closest('.activity-panel');
      if (!panel) return;
      if (e.target.closest('.activity-toggle')) return;
      panel.classList.toggle('collapsed');
    });

    window.addEventListener('pagehide', saveActive);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { saveActive(); markSeen(); }
    });
  }

  function goHome() {
    saveActive();
    atHome = true;
    document.body.classList.add('on-home');
    C.UI.showView('menu');
  }

  C.Shell = {
    init: init,
    renderHome: renderHome,
    saveActive: saveActive,
    newThread: newThread,
    switchTo: switchTo,
    adopt: adopt,
    openThreads: openThreads,
    openProjects: openProjects,
    removeThread: removeThread,
    renameThread: renameThread,
    activeThread: activeThread,
    greeting: greeting,
    projects: projects,
    workflows: function () { return MENU_COMMANDS.slice(); },
    runWorkflow: runMenuCommand,
    renderMenuLibrary: function (host) { if (!host) return; host.textContent = ''; renderMenuCommands(host); },
    openWorkflows: openWorkflowLibrary,
    goHome: goHome,
    isHome: function () { return atHome; }
  };
})(window.C);
