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
    return {
      a: 'Hello' + (name ? ', ' + name : ''),
      b: 'Good to see you. What are we building today?'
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
    var ic = el('span', 'hx-row-ic');
    ic.innerHTML = C.iconHTML('chat');
    r.appendChild(ic);
    var open = el('button', 'hx-row-open');
    open.type = 'button';
    var txt = el('div', 'hx-row-txt');
    txt.appendChild(el('b', null, t.title));
    txt.appendChild(el('span', 'hx-sub', (t.project || 'Personal') + ' · ' + ago(t.updated || Date.now())));
    open.appendChild(txt);
    open.onclick = function () { switchTo(t.id); };
    r.appendChild(open);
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
    {"id":"new-chat","group":"START","title":"New chat","note":"Open a fresh conversation","icon":"plus"},
    {"id":"new-project","group":"START","title":"New project","note":"Give a set of chats a home","icon":"box"},
    {"id":"continue","group":"START","title":"Continue last chat","note":"Pick up your latest work","icon":"refresh"},
    {"id":"chats","group":"START","title":"All conversations","note":"Browse every saved chat","icon":"chat"},
    {"id":"search-chats","group":"START","title":"Search conversations","note":"Find a chat by its title or text","icon":"search"},
    {"id":"daily-kickoff","group":"START","title":"Daily kickoff","note":"Plan your next focused session","icon":"spark","prompt":"Help me plan my next focused session. Ask what matters most today, then turn my answer into three realistic priorities and a simple first step for each."},
    {"id":"spark-idea","group":"START","title":"Spark an idea","note":"Explore original directions for a rough thought","icon":"spark","prompt":"Help me turn a rough thought into original, practical ideas. Explore different directions before recommending the strongest concept."},
    {"id":"quick-plan","group":"START","title":"Quick plan","note":"Turn a goal into clear next steps","icon":"file","prompt":"Turn my goal into a practical plan with clear milestones, dependencies, risks and the smallest useful first step. Ask me what the goal is if I have not given it."},
    {"id":"command-palette","group":"START","title":"Command palette","note":"Jump to a section with a keyboard-friendly search","icon":"search"},
    {"id":"recent-activity","group":"START","title":"Recent activity","note":"Reopen your latest conversations","icon":"refresh"},
    {"id":"website","group":"CREATE","title":"Build a website","note":"Start with a complete website brief","icon":"globe"},
    {"id":"game","group":"CREATE","title":"Make a game","note":"Create a playable browser game","icon":"game"},
    {"id":"bot","group":"CREATE","title":"Build a Discord bot","note":"Start a bot with real commands","icon":"bot"},
    {"id":"brainstorm","group":"CREATE","title":"Brainstorm ideas","note":"Turn a rough thought into a plan","icon":"spark"},
    {"id":"prompts","group":"CREATE","title":"Prompt library","note":"Start from a ready-made brief","icon":"grid"},
    {"id":"mobile-app","group":"CREATE","title":"Prototype a mobile app","note":"Plan and build a touch-first app experience","icon":"code","prompt":"Help me prototype a mobile-first app. Define the core user journey, screens, interaction states and responsive implementation, then build a working prototype in the workspace."},
    {"id":"saas-prototype","group":"CREATE","title":"Prototype a SaaS","note":"Create a focused SaaS product prototype","icon":"box","prompt":"Help me prototype a SaaS product. Clarify its target user and core problem, design the main workflows, then create a polished responsive prototype with realistic sample content."},
    {"id":"landing-page","group":"CREATE","title":"Create a landing page","note":"Build a focused page with clear conversion flow","icon":"globe","prompt":"Create a polished, responsive landing page for this product. Establish the audience, value proposition, proof, page structure and primary call to action, then build the actual files."},
    {"id":"api-service","group":"CREATE","title":"Build an API service","note":"Design endpoints and a usable service starter","icon":"code","prompt":"Help me design and build an API service. Define the resource model, endpoints, validation, error responses, authentication needs and tests, then create a practical project starter."},
    {"id":"browser-extension","group":"CREATE","title":"Build a browser extension","note":"Create a useful extension prototype","icon":"plug","prompt":"Help me design and build a browser extension. Choose the correct browser manifest version, define permissions narrowly, create the popup and background/content scripts where needed, and document how to test it."},
    {"id":"projects","group":"PROJECTS","title":"Your projects","note":"Jump to your project overview","icon":"grid"},
    {"id":"search-projects","group":"PROJECTS","title":"Find a project","note":"Search your project list","icon":"search"},
    {"id":"workspace","group":"PROJECTS","title":"Workspace","note":"Open your files and live preview","icon":"code"},
    {"id":"files","group":"PROJECTS","title":"Browse files","note":"Inspect and edit project files","icon":"file"},
    {"id":"preview","group":"PROJECTS","title":"Live preview","note":"See what your workspace runs","icon":"play"},
    {"id":"export-project","group":"PROJECTS","title":"Export project","note":"Download the current workspace","icon":"download"},
    {"id":"project-audit","group":"PROJECTS","title":"Audit a project","note":"Review structure, quality and missing pieces","icon":"check","prompt":"Audit the current workspace project. Inspect its files and implementation, identify bugs, accessibility and performance issues, explain priorities, then fix only issues that can be verified."},
    {"id":"project-readme","group":"PROJECTS","title":"Write a README","note":"Document setup, usage and architecture","icon":"file","prompt":"Inspect the current workspace and write a complete README that accurately documents what exists: purpose, features, setup, environment variables, scripts, architecture and deployment. Do not invent capabilities."},
    {"id":"project-roadmap","group":"PROJECTS","title":"Plan a roadmap","note":"Turn the project into a staged delivery plan","icon":"grid","prompt":"Create a practical roadmap for the current project. Base it on the existing files and functionality, separate bugs from enhancements, and define testable acceptance criteria for each milestone."},
    {"id":"workspace-summary","group":"PROJECTS","title":"Summarise workspace","note":"Understand the current files and build state","icon":"file","prompt":"Inspect the current workspace files and explain the architecture, what already works, how the pieces connect and what is unfinished. Read files before making claims."},
    {"id":"research","group":"RESEARCH","title":"Research a topic","note":"Explore a question with sources","icon":"search"},
    {"id":"compare-sources","group":"RESEARCH","title":"Compare sources","note":"Find agreement, conflicts and source quality","icon":"search","prompt":"Research this question using reliable sources. Compare what each source says, identify disagreement and freshness, then explain which evidence is strongest with links."},
    {"id":"fact-check","group":"RESEARCH","title":"Fact-check a claim","note":"Separate evidence from assumptions","icon":"check","prompt":"Fact-check the claim I provide. Find primary or high-quality sources, distinguish confirmed facts from uncertainty, and show what would change the conclusion."},
    {"id":"deep-dive","group":"RESEARCH","title":"Deep research","note":"Build a structured, source-backed briefing","icon":"grid","prompt":"Create a deep research briefing on my topic. Cover background, current state, major viewpoints, evidence, uncertainty and practical implications with source links."},
    {"id":"market-research","group":"RESEARCH","title":"Market research","note":"Map an audience, alternatives and opportunity","icon":"grid","prompt":"Research the market for my idea. Identify the audience, existing alternatives, unmet needs and evidence-backed opportunities. Clearly label assumptions and cite sources."},
    {"id":"product-compare","group":"RESEARCH","title":"Compare products","note":"Evaluate options against clear criteria","icon":"check","prompt":"Compare the products I name using current specifications, pricing where available, independent reviews and my stated needs. Make the trade-offs explicit and cite sources."},
    {"id":"trend-report","group":"RESEARCH","title":"Trend report","note":"Identify meaningful developments and signals","icon":"spark","prompt":"Prepare a current trend report for my topic. Separate durable developments from hype, compare dates and primary evidence, and explain what may matter next."},
    {"id":"company-research","group":"RESEARCH","title":"Research a company","note":"Understand its products, market and history","icon":"grid","prompt":"Research this company using its official materials and reputable independent sources. Summarise products, business model, recent developments and open questions with citations."},
    {"id":"explain-topic","group":"RESEARCH","title":"Explain a topic","note":"Get a clear explanation at the right level","icon":"file","prompt":"Explain my topic clearly at my level. Start with the core idea, give a concrete example, define unfamiliar terms and check my understanding with one question."},
    {"id":"data-summary","group":"RESEARCH","title":"Summarise data","note":"Find patterns and explain the numbers","icon":"grid","prompt":"Help me analyse the data I provide. Explain the fields, clean obvious inconsistencies, calculate useful summaries, identify patterns and state limitations."},
    {"id":"models","group":"AI & MODELS","title":"Model library","note":"Choose an AI model","icon":"spark"},
    {"id":"provider","group":"AI & MODELS","title":"Connect an AI provider","note":"Add or update an API key","icon":"key"},
    {"id":"connection","group":"AI & MODELS","title":"Connection status","note":"Check the selected model and key","icon":"check"},
    {"id":"connectors","group":"AI & MODELS","title":"Connectors","note":"Manage your MCP servers","icon":"plug"},
    {"id":"tools","group":"AI & MODELS","title":"Tool directory","note":"Browse built-in and connected tools","icon":"grid"},
    {"id":"free-models","group":"AI & MODELS","title":"Find free models","note":"Compare current free model options","icon":"search","prompt":"Find currently available free AI models for coding and general use. Check provider terms, tool-calling support, context limits, rate limits and whether a card or credits are required. Cite current sources."},
    {"id":"choose-model","group":"AI & MODELS","title":"Choose a model","note":"Open the model picker","icon":"spark"},
    {"id":"test-connection","group":"AI & MODELS","title":"Test model connection","note":"Run a minimal provider check safely","icon":"check","prompt":"Help me test the currently selected model connection with a small, harmless request. Do not reveal, print or transmit my API key in the response or project files. Explain provider errors precisely."},
    {"id":"build-mcp","group":"AI & MODELS","title":"Build an MCP connector","note":"Design a safe connector for a real service","icon":"plug","prompt":"Help me create an MCP connector for the service I describe. Inspect its official documentation, define the smallest useful tool set, validate inputs, handle errors, and keep credentials out of source control."},
    {"id":"prompt-engineering","group":"AI & MODELS","title":"Improve a prompt","note":"Turn unclear requests into strong instructions","icon":"spark","prompt":"Improve the prompt I provide. Preserve the goal, resolve ambiguity, add useful constraints and verifiable success criteria, and return a ready-to-use version."},
    {"id":"debug-code","group":"DEVELOPER TOOLS","title":"Debug code","note":"Trace a bug and verify its fix","icon":"code","prompt":"Debug the problem I describe. Inspect the relevant code and execution path first, identify the root cause, make the smallest robust fix and run relevant checks before reporting."},
    {"id":"code-review","group":"DEVELOPER TOOLS","title":"Review code","note":"Find correctness, security and maintainability issues","icon":"check","prompt":"Review the code I provide for correctness, security, performance and maintainability. Prioritise actionable findings by severity and cite exact files or lines when available."},
    {"id":"refactor-code","group":"DEVELOPER TOOLS","title":"Refactor code","note":"Improve structure without changing behaviour","icon":"code","prompt":"Refactor the code I identify for clarity and maintainability without changing its external behaviour. Explain the intended invariants and run relevant tests."},
    {"id":"write-tests","group":"DEVELOPER TOOLS","title":"Write tests","note":"Cover important behaviour and edge cases","icon":"check","prompt":"Inspect the current implementation and write useful tests for expected behaviour, edge cases and regressions. Use the project's existing test framework."},
    {"id":"explain-code","group":"DEVELOPER TOOLS","title":"Explain code","note":"Understand a function, file or system","icon":"file","prompt":"Explain the code or repository I point to. Trace how data flows, explain important functions and dependencies, and distinguish observed behaviour from assumptions."},
    {"id":"design-api","group":"DEVELOPER TOOLS","title":"Design an API","note":"Define a consistent API contract","icon":"code","prompt":"Design an API for my use case. Define resources, methods, schemas, authentication, validation, status codes, errors and example requests. Keep the contract consistent."},
    {"id":"design-database","group":"DEVELOPER TOOLS","title":"Design a database","note":"Model entities, relations and safe migrations","icon":"grid","prompt":"Design a relational database for my use case. Explain entities, keys, constraints, indexes, access rules and a safe migration strategy before writing SQL."},
    {"id":"performance-audit","group":"DEVELOPER TOOLS","title":"Audit performance","note":"Find measurable bottlenecks","icon":"check","prompt":"Audit this app for performance issues. Inspect bundle and asset sizes, rendering and network patterns where available, identify measurable bottlenecks and propose low-risk fixes."},
    {"id":"accessibility-audit","group":"DEVELOPER TOOLS","title":"Accessibility audit","note":"Check keyboard, contrast and screen-reader flows","icon":"check","prompt":"Audit this interface for accessibility: semantic structure, keyboard navigation, focus states, contrast, labels, touch targets, motion preferences and error communication. Fix clear issues."},
    {"id":"security-review","group":"DEVELOPER TOOLS","title":"Security review","note":"Inspect trust boundaries and secret handling","icon":"key","prompt":"Review this project for security risks such as exposed secrets, unsafe rendering, insecure storage, excessive permissions and weak validation. Do not expose or copy credentials; propose safe fixes."},
    {"id":"writing","group":"WRITING","title":"Write something","note":"Draft, explain or refine text","icon":"file"},
    {"id":"draft-email","group":"WRITING","title":"Draft an email","note":"Write a clear email for the situation","icon":"file","prompt":"Draft a clear, natural email for the situation I describe. Match the intended tone, keep it concise and include a useful subject line."},
    {"id":"blog-outline","group":"WRITING","title":"Plan a blog post","note":"Create a focused outline with a strong angle","icon":"file","prompt":"Create a strong blog post outline for my topic. Define the audience and angle, propose a clear structure, and list the evidence or examples each section needs."},
    {"id":"technical-docs","group":"WRITING","title":"Write technical docs","note":"Document a real implementation accurately","icon":"file","prompt":"Write technical documentation for the implementation I provide. Explain purpose, architecture, setup, configuration, behaviour, errors and examples without inventing features."},
    {"id":"rewrite-tone","group":"WRITING","title":"Rewrite the tone","note":"Change voice while preserving meaning","icon":"spark","prompt":"Rewrite my text in the tone I describe while preserving its meaning, facts and important details."},
    {"id":"proofread","group":"WRITING","title":"Proofread text","note":"Correct grammar, clarity and flow","icon":"check","prompt":"Proofread my text. Fix grammar, spelling, clarity and flow while preserving my voice. Highlight any ambiguous statement instead of guessing."},
    {"id":"summarize-doc","group":"WRITING","title":"Summarise a document","note":"Extract decisions, findings and action items","icon":"file","prompt":"Summarise the document I provide. Extract its purpose, key points, decisions, action items and unresolved questions, preserving important qualifications."},
    {"id":"translate","group":"WRITING","title":"Translate text","note":"Translate naturally and preserve context","icon":"file","prompt":"Translate the text I provide into the language I specify. Preserve meaning, tone, names and formatting, and flag phrases that have no direct equivalent."},
    {"id":"presentation","group":"WRITING","title":"Plan a presentation","note":"Create a compelling slide-by-slide story","icon":"grid","prompt":"Build a presentation plan for my topic. Define the audience and key takeaway, then create a slide-by-slide narrative with concise content and visual direction."},
    {"id":"social-caption","group":"WRITING","title":"Write a social caption","note":"Create platform-ready social copy","icon":"file","prompt":"Write social captions for the platform and audience I specify. Offer a strong opening, clear message and appropriate call to action without fake claims."},
    {"id":"image-concept","group":"MEDIA","title":"Create an image concept","note":"Develop a clear visual direction","icon":"spark","prompt":"Create a detailed visual concept for the image I describe. Define subject, composition, lighting, colour, material and intended use; provide a polished generation prompt."},
    {"id":"concept-art","group":"MEDIA","title":"Create concept art","note":"Explore a visual world and style","icon":"spark","prompt":"Develop concept art directions for my idea. Explore composition, environment, material and mood, then provide a coherent prompt and reference checklist."},
    {"id":"logo-brief","group":"MEDIA","title":"Design a logo brief","note":"Define a distinctive identity direction","icon":"grid","prompt":"Create a professional logo brief for my project. Define audience, brand traits, required uses, visual constraints and several distinct concept directions."},
    {"id":"icon-system","group":"MEDIA","title":"Design an icon system","note":"Create consistent interface icon rules","icon":"grid","prompt":"Define a consistent interface icon system for my app, including grid, stroke weight, corner logic, optical sizing, variants and usage rules."},
    {"id":"storyboard","group":"MEDIA","title":"Create a storyboard","note":"Plan a scene sequence visually","icon":"file","prompt":"Create a storyboard for my idea. Break it into clear shots with camera framing, action, transitions, continuity and notes for production."},
    {"id":"video-plan","group":"MEDIA","title":"Plan a short video","note":"Build a concise shot-by-shot video plan","icon":"play","prompt":"Plan a short video for my goal and platform. Provide a hook, shot list, timing, on-screen text, transitions and sound direction."},
    {"id":"thumbnail","group":"MEDIA","title":"Design a thumbnail","note":"Create a clear, readable visual hierarchy","icon":"image","prompt":"Create a thumbnail concept for my video. Make the subject immediately readable, define focal hierarchy and contrast, and avoid misleading clickbait."},
    {"id":"product-visual","group":"MEDIA","title":"Create a product visual","note":"Plan a polished product showcase","icon":"grid","prompt":"Create a polished product-visual direction for my item. Define camera angle, lighting, background, material detail, composition and the exact message the image should communicate."},
    {"id":"three-d-render","group":"MEDIA","title":"Plan a 3D render","note":"Define form, materials, lighting and camera","icon":"spark","prompt":"Create a detailed 3D render brief for my subject. Define geometry, proportions, materials, lighting, camera lens, environment and realistic finishing details."},
    {"id":"audio-script","group":"MEDIA","title":"Write an audio script","note":"Create narration with clear pacing","icon":"file","prompt":"Write a spoken-word script for the audio or video I describe. Use natural phrasing, clear pacing, useful pauses and a strong opening and close."},
    {"id":"memory","group":"PERSONAL","title":"Your memory","note":"Review what Classic remembers","icon":"brain"},
    {"id":"refine-memory","group":"PERSONAL","title":"Refine memory","note":"Improve saved preferences","icon":"spark"},
    {"id":"profile","group":"PERSONAL","title":"Account & profile","note":"Manage your Classic identity","icon":"check"},
    {"id":"edit-name","group":"PERSONAL","title":"Edit your name","note":"Change your welcome greeting","icon":"save"},
    {"id":"themes","group":"PERSONAL","title":"Appearance & themes","note":"Choose the look of Classic","icon":"palette"},
    {"id":"backup","group":"PERSONAL","title":"Download a backup","note":"Keep a copy of chats and files","icon":"download"},
    {"id":"pair-device","group":"PERSONAL","title":"Pair Home Screen app","note":"Connect this iPhone app with a one-time code","icon":"plug"},
    {"id":"sync-device","group":"PERSONAL","title":"Sync this device","note":"Open account sync controls","icon":"refresh"},
    {"id":"privacy-review","group":"PERSONAL","title":"Privacy review","note":"Understand what stays local and what syncs","icon":"key","prompt":"Review Classic's privacy boundaries with me. Explain what data stays on this device, what account data may sync, and how to manage it using the actual controls visible in this app. Do not ask me to paste secrets."},
    {"id":"manage-data","group":"PERSONAL","title":"Manage my data","note":"Review account, backup and local data options","icon":"file","prompt":"Help me review the data I have in Classic. Explain the available account, sync, local storage and backup controls, and guide me through the exact settings without deleting anything."},
    {"id":"guides","group":"LEARN","title":"Guides & tutorials","note":"Learn how to connect and build","icon":"file"},
    {"id":"learn-python","group":"LEARN","title":"Learn Python","note":"Start with a practical Python lesson","icon":"code","prompt":"Teach me Python step by step at my current level. Start with one small concept, show a runnable example, give me a short exercise and wait for my attempt before moving on."},
    {"id":"learn-web","group":"LEARN","title":"Learn web development","note":"Understand HTML, CSS and JavaScript","icon":"code","prompt":"Teach me web development step by step. Explain how HTML, CSS and JavaScript work together, then guide me through a small project with practical exercises."},
    {"id":"coding-challenge","group":"LEARN","title":"Coding challenge","note":"Practise with a focused exercise","icon":"code","prompt":"Give me a coding challenge at my level. State the goal and constraints, provide examples but not the solution, then review my attempt and explain improvements."},
    {"id":"explain-concept","group":"LEARN","title":"Explain a concept","note":"Understand a difficult idea simply","icon":"brain","prompt":"Explain the concept I name in simple language. Build from the basics, use an analogy and example, and then check my understanding."},
    {"id":"study-plan","group":"LEARN","title":"Create a study plan","note":"Build a realistic learning schedule","icon":"file","prompt":"Create a realistic study plan for the topic and timeframe I give you. Break it into short sessions, practice tasks and review checkpoints."},
    {"id":"interview-practice","group":"LEARN","title":"Interview practice","note":"Practise questions with useful feedback","icon":"chat","prompt":"Help me practise for the interview I describe. Ask one question at a time, wait for my answer, then give specific and constructive feedback."},
    {"id":"vocabulary","group":"LEARN","title":"Build vocabulary","note":"Learn and revisit useful words","icon":"file","prompt":"Help me learn vocabulary for the language and level I specify. Teach a small set with examples, then quiz me and revisit words I miss."},
    {"id":"learn-api","group":"LEARN","title":"Learn an API","note":"Follow official docs with a working example","icon":"plug","prompt":"Teach me how to use the API I name. Start from official documentation, explain authentication and key endpoints, and build a small working example without exposing secrets."},
    {"id":"guided-tutorial","group":"LEARN","title":"Guided tutorial","note":"Learn by completing a small project","icon":"grid","prompt":"Create a guided tutorial for my topic. Divide it into small steps, explain why each matters, and let me complete one step before moving to the next."}
  ];

  var MENU_CATEGORIES = [
    { id: 'ALL', label: 'Overview', note: 'All 100 workflows', icon: 'grid' },
    { id: 'FAVORITES', label: 'Favorites', note: 'Your saved launchers', icon: 'spark' },
    { id: 'RECENT', label: 'Recent', note: 'Recently used workflows', icon: 'refresh' },
    { id: 'START', label: 'Start', note: 'Quick actions and navigation', icon: 'plus' },
    { id: 'CREATE', label: 'Create', note: 'Make something new', icon: 'globe' },
    { id: 'PROJECTS', label: 'Projects', note: 'Your workspace and files', icon: 'code' },
    { id: 'RESEARCH', label: 'Research', note: 'Investigate and compare', icon: 'search' },
    { id: 'AI & MODELS', label: 'AI & models', note: 'Models, providers and tools', icon: 'plug' },
    { id: 'DEVELOPER TOOLS', label: 'Developer tools', note: 'Build, debug and review', icon: 'check' },
    { id: 'WRITING', label: 'Writing', note: 'Draft and refine content', icon: 'file' },
    { id: 'MEDIA', label: 'Media', note: 'Visuals, video and audio', icon: 'play' },
    { id: 'PERSONAL', label: 'Personal', note: 'Account and preferences', icon: 'brain' },
    { id: 'LEARN', label: 'Learn', note: 'Skills and guided practice', icon: 'file' }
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
    categoryRail.appendChild(el('div', 'menu-category-heading', 'YOUR MENU'));
    categoryRail.appendChild(el('p', 'menu-category-caption', 'Find the right place to start.'));
    var categoryButtons = {};
    var activeCategory = 'ALL';
    var pageSize = 24;
    var shownCount = pageSize;
    var library = el('div', 'menu-library');
    var head = el('div', 'menu-command-head');
    var intro = el('div', 'menu-command-intro');
    var heading = el('h2', '', 'Explore all workflows');
    var subheading = el('p', '', '100 practical launchers for creating, researching, building and learning.');
    intro.appendChild(heading);
    intro.appendChild(subheading);
    head.appendChild(intro);
    var total = el('span', 'menu-command-count', '100 WORKFLOWS');
    head.appendChild(total);
    library.appendChild(head);

    var searchWrap = el('label', 'menu-search');
    searchWrap.appendChild(C.icon('search'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search 100 workflows…';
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
    var count = el('div', 'menu-results-count', 'Showing 100 workflows');
    var clear = el('button', 'menu-clear-search', 'Clear search');
    clear.type = 'button';
    clear.onclick = function () { search.value = ''; setCategory('ALL'); };
    footer.appendChild(count);
    footer.appendChild(clear);
    library.appendChild(footer);
    var more = el('button', 'menu-load-more', 'Load more workflows');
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
      heading.textContent = activeCategory === 'ALL' ? 'Explore all workflows' : (category ? category.label : 'Explore workflows');
      subheading.textContent = category ? category.note + ' · ' + (activeCategory === 'ALL' ? '100 ready-to-launch actions' : categoryCount(activeCategory) + ' available') : 'Find a useful next step.';
      total.textContent = activeCategory === 'ALL' ? '100 WORKFLOWS' : String(categoryCount(activeCategory)) + ' IN CATEGORY';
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
      count.textContent = 'Showing ' + Math.min(shownCount, visible.length) + ' of ' + visible.length + (visible.length === 1 ? ' workflow' : ' workflows');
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
    categoryRail.appendChild(el('div', 'menu-category-footer', '100 WORKFLOWS · BUILT TO START'));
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
    sheet.appendChild(el('h3', null, 'Workflow library'));
    sheet.appendChild(el('p', 'sd', '100 practical launchers for creating, researching, building and learning. Tap one to start.'));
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
    hero.appendChild(el('p', 'home-kicker', 'YOUR WORKSPACE'));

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

    var lede = el('p', 'home-lede', 'One workspace for building, research and writing. Ask for a website, a game or a bot — Classic writes the files and runs them here.');
    lede.setAttribute('data-reveal', 'blur');
    hero.appendChild(lede);

    var actions = el('div', 'home-actions');
    var startChat = el('button', 'btn primary magnet', 'Start a chat');
    startChat.type = 'button';
    startChat.onclick = function () { newThread(S.proj || ''); };
    actions.appendChild(startChat);
    var studio = el('button', 'btn ghost', 'Open studio');
    studio.type = 'button';
    studio.onclick = function () { C.UI.showView('build'); };
    actions.appendChild(studio);
    var workflows = el('button', 'btn ghost', 'Workflows');
    workflows.type = 'button';
    workflows.onclick = function () { C.UI.showView('workflows'); };
    actions.appendChild(workflows);
    hero.appendChild(actions);

    var visual = el('div', 'hero-visual');
    visual.setAttribute('aria-hidden', 'true');
    visual.appendChild(el('span', 'hv-ring b'));
    visual.appendChild(el('span', 'hv-ring a'));
    visual.appendChild(el('span', 'hv-core'));
    hero.appendChild(visual);

    var provider = C.PROVIDERS[S.cfg.provider] || {};
    var status = el('div', 'home-status');
    var modelLine = el('span');
    modelLine.appendChild(el('i', 'dot pulse'));
    modelLine.appendChild(el('b', null, C.modelName(S.cfg)));
    status.appendChild(modelLine);
    status.appendChild(el('span', null, provider.label || 'Local workspace'));
    status.appendChild(el('span', null, C.load('seen_at', 0) ? 'saved on this device' : 'private session'));
    hero.appendChild(status);
    wrap.appendChild(hero);

    /* continue */
    var latest = list().slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
      .filter(function (t) { return (t.turns || []).length; })[0];
    if (latest) {
      var card = el('button', 'home-continue');
      card.type = 'button';
      var copy = el('span');
      copy.appendChild(el('span', 'hc-kicker', latest.project ? 'WORK ON YOUR PROJECT' : 'PICK UP WHERE YOU LEFT OFF'));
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
    launchHead.appendChild(el('h2', null, 'LAUNCH'));
    var allWorkflows = el('button', 'linky', 'All 100 workflows');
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
    todayHead.appendChild(el('h2', null, 'TODAY'));
    var custom = el('button', 'linky', 'Customise');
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
      head.appendChild(el('h2', null, 'RECENT'));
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
    projHead.appendChild(el('h2', null, 'PROJECTS'));
    var allProjects = el('button', 'linky', 'View all');
    allProjects.type = 'button';
    allProjects.onclick = openProjects;
    projHead.appendChild(allProjects);
    projSec.appendChild(projHead);
    if (!projectItems.length) {
      var empty = el('div', 'home-empty');
      empty.appendChild(el('span', null, 'No projects yet. A project keeps its chats and files together.'));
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
    foot.appendChild(el('span', null, 'Classic · every chat stays in this browser'));
    var footActions = el('div', 'home-foot-actions');
    var fx = el('button', 'linky', 'Motion: ' + (C.Lumen && C.Lumen.lite() ? 'lite' : 'full'));
    fx.id = 'fxToggle';
    fx.type = 'button';
    fx.title = 'Turn heavy motion off on a slower device';
    footActions.appendChild(fx);
    var lib = el('button', 'linky', 'Workflow library');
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
    hintText.appendChild(document.createTextNode(' tap Share, then Add to Home Screen. Classic then opens without the browser bars.'));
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
    sheet.appendChild(el('p', 'sd', 'Your conversations are saved in this browser. Search them or start a new one.'));
    var search = el('input', 'hx-list-search');
    search.type = 'search';
    search.placeholder = 'Search chats or project names…';
    search.value = initialQuery || '';
    sheet.appendChild(search);
    var a = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    var cur = activeId();
    var rows = [];
    if (!a.length) sheet.appendChild(el('div', 'hx-sub', 'No chats yet.'));
    a.forEach(function (t) {
      var row = threadRow(t);
      if (t.id === cur) row.classList.add('on');
      row.setAttribute('data-search', (t.title + ' ' + (t.project || 'Personal')).toLowerCase());
      sheet.appendChild(row);
      rows.push(row);
    });
    search.oninput = function () {
      var q = search.value.toLowerCase().trim();
      rows.forEach(function (row) {
        row.hidden = q && row.getAttribute('data-search').indexOf(q) < 0;
      });
    };
    if (search.value) search.oninput();
    var actions = el('div', 'sact');
    var newChatButton = el('button', 'btn', 'New chat');
    newChatButton.onclick = function () { C.UI.closeSheet(); newThread(S.proj || ''); };
    var newProjectButton = el('button', 'btn ghost', 'New project');
    newProjectButton.onclick = function () {
      C.UI.closeSheet();
      var name = prompt('Name your project');
      if (name && name.trim()) newThread(name.trim());
    };
    actions.appendChild(newChatButton);
    actions.appendChild(newProjectButton);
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
      if (!visible.length) host.appendChild(el('div', 'hx-project-empty', 'No matching projects.'));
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
    openThreads: openThreads,
    openProjects: openProjects,
    removeThread: removeThread,
    renameThread: renameThread,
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
