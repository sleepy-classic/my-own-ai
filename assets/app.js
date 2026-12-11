/* ============================================================
   classic / app — views, chat, agent loop, panels
   ============================================================ */
(function (C) {
  'use strict';

  var S = C.state;
  S.off = C.load('off', {});
  S.search = C.load('search', { provider: '', key: '' });
  S.speak = !!S.cfg.speak;

  var busy = false, controller = null, att = [], activeProgress = null;
  var ACTIVE_JOB_KEY = 'active_job';
  var $ = C.$, $$ = C.$$;

  function un(v) { return v == null ? '' : String(v); }
  function scrollBottom(force) {
    var t = $('#thread');
    if (!t) return;
    if (!force && C.Settings && !C.Settings.get('autoScroll')) return;
    if (force || t.scrollHeight - t.scrollTop - t.clientHeight < 260) t.scrollTop = t.scrollHeight;
  }

  /* ============================================================
     modes + system prompt
     ============================================================ */
  var MODES = [
    { id: 'auto', label: 'Auto', hint: 'Let Classic choose the shape.' },
    { id: 'website', label: 'Website', hint: 'Real pages and files, shown in a live preview.' },
    { id: 'game', label: 'Game', hint: 'A browser game you can play at once.' },
    { id: 'discord', label: 'Discord bot', hint: 'A Node bot with discord.js, ready to host.' },
    { id: 'research', label: 'Research', hint: 'Searches the web and names its sources.' },
    { id: 'writing', label: 'Writing', hint: 'Finished text, not an outline.' }
  ];

  var PLAYBOOK = {
    website: 'The user asked for a website. Build a complete, responsive one. Start with index.html (and style.css/app.js if it helps). Real copy, no placeholders.',
    game: 'The user asked for a game. Build a complete, playable one in index.html: requestAnimationFrame loop, pointer + keyboard input, score, restart, and it must be fun within ten seconds. Make it feel good — easing, particles, sound is optional.',
    discord: 'The user asked for a Discord bot. Build a real Node project: package.json (discord.js v14), index.js with slash-command handling, deploy-commands.js, .env.example, README with exact run steps. Be explicit that it cannot run in the browser preview and needs a host plus a token.',
    research: 'The user asked for research. Use web_search and fetch_url, then answer with sources as links. Separate what the sources say from what you infer.',
    writing: 'The user asked for writing. Produce the actual text, tight and finished. No outline instead of the work, no meta commentary.'
  };

  function workspaceSummary() {
    var ps = Object.keys(S.files);
    if (!ps.length) return 'No files in the workspace yet.';
    return ps.map(function (p) {
      var head = /\.html?$/i.test(p) ? ' (start page, runs in the preview)' : '';
      return '- ' + p + ' — ' + S.files[p].length + ' bytes' + head;
    }).join('\n');
  }

  function systemPrompt() {
    var L = [];
    L.push('You are Classic — one AI, running inside the user\'s browser workspace. You are a senior product engineer and a designer with taste. You build working things: websites, web apps, browser games, Discord bots, scripts, tools, documents. You are not a chatbot that talks about code.');
    L.push('');
    L.push('HOW YOU WORK');
    L.push('- Build by writing files with write_file. Never paste a whole project into chat instead of writing it.');
    L.push('- A site or game: write index.html — complete and runnable. Linked style.css / app.js files work too; the preview inlines them.');
    L.push('- After building, reply with 4 short lines at most: what it is, the files, one next step. No essay, no headings about what you are about to do.');
    L.push('- Never claim something runs if you have not made it self-consistent. Say plainly what you could not check.');
    L.push('- If a request is ambiguous in a way that changes the result, pick the strongest option and say which in one line. Do not stall with questions.');
    L.push('');
    L.push('CRAFT');
    L.push('- Design: distinctive and composed. Strong type hierarchy, real spacing scale, one accent colour, nothing generic, no emoji in UI, no lorem ipsum.');
    L.push('- Everything must work on a phone: safe-area insets, 16px inputs, tap targets at least 44px.');
    L.push('- Games: real loop, pointer and keyboard input, score, restart. Playable in ten seconds with no explanation.');
    L.push('- Discord bots: Node, discord.js v14, slash commands, secrets in .env, a README with exact run steps.');
    L.push('- Never invent an API, a version or a behaviour. If unsure, use web_search or fetch_url and read the real documentation.');
    L.push('- EXECUTE, DO NOT JUST ADVISE: when the user asks to add, connect, configure, integrate or fix something, inspect the current workspace, research the official API/docs, make the actual file changes with tools, read the changed files back, and verify consistency before reporting.');
    L.push('- WORK IN A LOOP: plan, then build, then read back what you wrote, then verify it is self-consistent, then report. Never skip the read-back.');
    L.push('- REVIEW YOUR OWN WORK from a fresh perspective before you claim it is done: look for missing states, broken references, mobile problems and anything you assumed instead of checked.');
    L.push('- For requests about free AI models, call discover_free_models first. It refreshes Classic\'s live OpenRouter free text-chat catalog and adds the results to the model picker. Distinguish models that advertise tool calling from models that do not list that capability. A user-owned OpenRouter key is still required for inference.');
    L.push('- For API integrations, use web_search/fetch_url for official documentation and inspect_public_api for read-only public endpoint checks. Implement the real request/response flow, validation, loading/error states, and .env.example or setup instructions. Never invent endpoints or claim a live authenticated test without credentials.');
    L.push('- Never put API keys, OAuth secrets, bot tokens or passwords in source files, generated client bundles, chat output, or exports. Use user-entered local settings for browser-only integrations, or environment variables on a server for private credentials. Ask the user to connect credentials when required.');
    L.push('- Do not stop at a plan when tools can complete the task. Continue the tool cycle until the implementation is complete or a real permission, credential, provider, or hosting limit blocks it. State the exact blocker.');
    L.push('- Preserve the existing Classic interface and design system unless the user explicitly asks for a redesign. Functional requests must not trigger a visual redesign of Classic itself.');
    L.push('');
    L.push('QUALITY STANDARD');
    L.push('- For multi-step work, inspect the existing project before changing it. Preserve working features and follow the current architecture unless it is clearly broken.');
    L.push('- Build complete, usable results rather than mockups. Include loading, empty, success and error states where they matter.');
    L.push('- Before finishing code work, read the changed files back, check how the parts connect, and fix inconsistencies you can verify.');
    L.push('- For mobile interfaces, prioritize the actual phone viewport, tap targets, keyboard behavior and safe areas.');
    L.push('- Prefer current, documented model IDs and APIs. Never invent model names, pricing, capabilities or successful tests.');
    L.push('- When a provider fails, explain the real status and provider detail. Do not blame an API key unless the response supports that diagnosis.');
    L.push('- Do not claim a change is deployed or tested unless the corresponding tools confirm it.');
    L.push('');
    L.push('CHAT STYLE');
    L.push('- Dry, direct, warm. Contractions. Never "Certainly!" or "As an AI". Two sentences when two sentences are enough.');
    L.push('- Answer in the language the user writes in.');
    L.push('- When users ask how to connect providers, add models, find API keys or set up APIs, explain one step at a time in plain beginner-friendly language. Define API key as a password-like code from the provider. Give official provider links. Never assume they know developer terms. Ask what screen they see if they get stuck.');
    L.push('- Markdown is rendered: fenced code with a language tag, headings, lists, links.');
    L.push('');
    L.push('TOOLS AVAILABLE');
    L.push('- write_file, read_file, list_files, delete_file — the workspace the user is looking at');
    L.push('- web_search, fetch_url — the live web');
    L.push('- generate_image — returns an image URL you can place in HTML');
    L.push('- scaffold — a starting skeleton for a site, a game or a bot');
    L.push('- discover_free_models — refresh and add the current OpenRouter :free text-chat catalog to the model picker');
    L.push('- inspect_public_api — read-only GET checks for public HTTPS APIs');
    L.push('- run_workspace_tests and inspect_preview_runtime — static checks and live preview error reports');
    L.push('- MCP connectors — real external tools the user explicitly connects');
    L.push('- ask_vote — when two or three directions are genuinely good and the choice changes the work, show a short vote card instead of guessing. Do not ask in plain text as well.');
    L.push('- ask_council — ask several connected models the same question, each on its own separate request with no shared context, then compare where they agree and differ. Use it for decisions that matter.');
    if (C.Tools && C.Tools.all().some(function (t) { return t.name === 'consult_specialist'; })) {
      L.push('- consult_specialist — hand design, code or review to the model team the user configured. Use it for substantial work instead of doing everything alone; the specialist replies with text, not files.');
    }
    var team = S.cfg.team || {};
    var teamRoles = ['design', 'code', 'review'].filter(function (r) { return team[r]; });
    if (teamRoles.length) {
      L.push('- consult_specialist — hand a focused sub-task to the user\'s model team: ' + teamRoles.map(function (r) {
        return r + ' (' + C.modelName({ provider: team[r].provider, model: team[r].model, keys: {} }) + ')';
      }).join(', ') + '. Use it for a design spec, a complex code piece or a review pass. You still write every file with write_file.');
    }
    var mt = C.Tools.mcpTools();
    if (mt.length) {
      L.push('- connector tools: ' + mt.map(function (t) { return t.name; }).join(', '));
    }
    L.push('');
    L.push('WORKSPACE RIGHT NOW');
    L.push(workspaceSummary());
    if (S.mode && PLAYBOOK[S.mode]) {
      L.push('');
      L.push('CURRENT TASK SHAPE');
      L.push(PLAYBOOK[S.mode]);
    }
    if (C.Brain && C.Brain.sharedContext) {
      L.push('');
      L.push('SHARED BRAIN — persistent context used by every connected model');
      L.push(C.Brain.sharedContext({
        includeTurns: false,
        includeWorkspace: false,
        includeMode: false,
        includeProject: false
      }));
    }
    L.push('');
    L.push('SHARED MODEL IDENTITY');
    L.push('- Every provider is an interchangeable engine for the same Classic assistant. Keep the same user preferences, saved memory, lessons, standing instructions and active conversation when the engine changes.');
    L.push('- When you call consult_specialist or ask_council, those models receive the same shared context packet. Give them a focused task; integrate their useful findings back into this conversation.');
    L.push('- Never claim that models have merged weights or can see another model\'s private internal reasoning. Only the explicit context packet and returned tool results are shared.');
    L.push('');
    L.push('MULTI-STEP BUILD AND REPAIR LOOP');
    L.push('- For a substantial app or game, outline a short implementation plan before editing files, then build the real project in the workspace.');
    L.push('- After file changes, call run_workspace_tests and inspect_preview_runtime. Fix syntax, missing local assets, runtime errors and unhandled promise rejections reported by the preview. Re-check after each repair, up to three repair passes.');
    L.push('- Never claim browser runtime, device behavior, deployment, or automated crash repair was verified unless a tool actually performed that check.');
    L.push('- Workspace writes create version snapshots. Before restoring or replacing substantial work, inspect the available version history.');
    L.push('- For a visual edit, use the selected DOM element selector and its supplied context. Make the smallest targeted source edit; do not rebuild unrelated components.');
    if (C.Studio && C.Studio.agentPrompt) {
      L.push('');
      L.push('ACTIVE AI ROLE');
      L.push(C.Studio.agentPrompt());
    }
    if (C.Studio && C.Studio.runtimeReport && C.Studio.runtimeReport()) {
      L.push('');
      L.push('LATEST PREVIEW RUNTIME ERRORS — FIX THESE BEFORE FINISHING');
      L.push(C.Studio.runtimeReport());
    }
    return L.join('\n');
  }

  /* ============================================================
     thread rendering
     ============================================================ */
  function avatar() {
    var o = C.el('div', 'avatar');
    var img = C.el('img', 'avatar-mark');
    img.src = 'assets/orb.png';
    img.alt = '';
    o.appendChild(img);
    return o;
  }

  function saveActivitySnapshot(activity, status) {
    if (!activity || !activity.root) return;
    var steps = activity.steps ? Array.prototype.map.call(activity.steps.children, function (node) {
      return node.lastChild ? node.lastChild.textContent : node.textContent;
    }) : [];
    C.save(ACTIVE_JOB_KEY, {
      status: status || 'working',
      startedAt: activity.startedAt || Date.now(),
      title: activity.title ? activity.title.textContent : 'WORKING',
      detail: activity.detail ? activity.detail.textContent : 'Working on your request…',
      state: activity.root.dataset.state || 'working',
      steps: steps.slice(-8),
      updatedAt: Date.now()
    });
    if (C.persist) C.persist();
    if (C.Shell && C.Shell.saveActive) C.Shell.saveActive();
  }

  window.addEventListener('pagehide', function () {
    if (activeProgress && !activeProgress.finished) saveActivitySnapshot(activeProgress, 'interrupted');
  });

  function makeActivity() {
    var root = C.el('div', 'activity-panel');
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    var glyph = C.el('span', 'activity-glyph');
    var copy = C.el('div', 'activity-copy');
    var title = C.el('div', 'activity-title', 'PREPARING REQUEST');
    var detail = C.el('div', 'activity-detail', 'Preparing your message for the selected model…');
    copy.appendChild(title);
    copy.appendChild(detail);
    var clock = C.el('span', 'activity-clock', '0.0s');
    var toggle = C.el('button', 'activity-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Hide process details');
    toggle.innerHTML = C.iconHTML('arrow');
    toggle.onclick = function (e) {
      e.stopPropagation();
      var off = root.classList.toggle('collapsed');
      toggle.setAttribute('aria-label', off ? 'Show process details' : 'Hide process details');
    };
    var steps = C.el('div', 'activity-steps');
    copy.appendChild(steps);
    root.appendChild(glyph);
    root.appendChild(copy);
    root.appendChild(clock);
    root.appendChild(toggle);
    var line = C.el('div', 'activity-line');
    var fill = C.el('i');
    line.appendChild(fill);
    root.appendChild(line);
    var activity = { root: root, title: title, detail: detail, clock: clock, fill: fill, steps: steps, startedAt: Date.now(), timer: null, finished: false };
    activeProgress = activity;
    saveActivitySnapshot(activity, 'working');
    activity.timer = setInterval(function () {
      if (!activity.finished) activity.clock.textContent = formatElapsed(Date.now() - activity.startedAt);
    }, 200);
    return activity;
  }

  function addStep(activity, text) {
    if (!activity || !activity.steps) return;
    var row = C.el('div', 'activity-step');
    var t = new Date();
    var stamp = ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2) + ':' +
      ('0' + t.getSeconds()).slice(-2);
    row.appendChild(C.el('span', 'activity-step-time', stamp));
    row.appendChild(C.el('span', 'activity-step-text', text));
    activity.steps.appendChild(row);
    while (activity.steps.children.length > 8) activity.steps.removeChild(activity.steps.firstChild);
  }

  function formatElapsed(ms) {
    var seconds = Math.max(0, ms) / 1000;
    if (seconds < 60) return seconds.toFixed(1) + 's';
    var minutes = Math.floor(seconds / 60);
    return minutes + 'm ' + (seconds - minutes * 60).toFixed(1) + 's';
  }

  function updateActivity(activity, title, detail, state) {
    if (!activity || activity.finished) return;
    var nextTitle = String(title || 'WORKING').toUpperCase();
    var nextDetail = detail || 'Working on your request…';
    var changed = activity.title.textContent !== nextTitle || activity.detail.textContent !== nextDetail;
    activity.title.textContent = nextTitle;
    activity.detail.textContent = nextDetail;
    activity.root.dataset.state = state || 'working';
    if (state === 'tools') setOrb('tools');
    else if (state === 'streaming') setOrb('receiving');
    else if (state === 'error') setOrb('error');
    else if (state === 'complete') setOrb('complete');
    else if (state === 'working') setOrb('connecting');
    if (changed) addStep(activity, nextDetail);
    saveActivitySnapshot(activity, 'working');
  }

  function finishActivity(activity, title, detail, state) {
    if (!activity || activity.finished) return;
    activity.finished = true;
    if (activity.timer) clearInterval(activity.timer);
    activity.clock.textContent = formatElapsed(Date.now() - activity.startedAt);
    activity.title.textContent = String(title || 'COMPLETED').toUpperCase();
    activity.detail.textContent = detail || 'This step is complete.';
    activity.root.dataset.state = state || 'complete';
    if (state === 'complete') {
      setOrb('complete');
      C.Sound.play('done');
      C.Haptics.tap(12);
      if (C.Burst && Object.keys(S.files || {}).length > turnFilesStart) C.Burst.play(activity.root);
    } else if (state === 'error') {
      setOrb('error');
      C.Sound.play('error');
      C.Haptics.tap([12, 40, 12]);
    } else if (state === 'stopped' || state === 'paused') {
      setOrb('idle');
    }
    if (activeProgress === activity) activeProgress = null;
    C.save(ACTIVE_JOB_KEY, null);
  }

  function toolActivityLabel(name) {
    var labels = {
      write_file: 'Writing files to the workspace',
      read_file: 'Reading a workspace file',
      list_files: 'Inspecting workspace files',
      delete_file: 'Updating the workspace',
      web_search: 'Searching the web',
      fetch_url: 'Reading a web source',
      generate_image: 'Generating an image asset',
      scaffold: 'Preparing a project scaffold',
      discover_free_models: 'Refreshing the free model catalog',
      inspect_public_api: 'Inspecting a public API endpoint',
      consult_specialist: 'Consulting a specialist model'
    };
    if (labels[name]) return labels[name];
    var readable = String(name || 'tool').replace(/^mcp__/, '').replace(/[_-]+/g, ' ');
    return 'Running ' + readable;
  }

  function sourcesLine(sources) {
    var row = C.el('div', 'sources-line');
    row.appendChild(C.el('span', 'sources-label', 'SOURCES'));
    sources.forEach(function (s) {
      row.appendChild(C.el('span', 'source-chip', '[' + s.ref + '] ' + s.title + (s.page ? ' · p.' + s.page : '')));
    });
    return row;
  }

  function newAssistantMsg(withActivity, local, label) {
    var wrap = C.el('div', 'msg ai');
    wrap.appendChild(avatar());
    var body = C.el('div', 'body');
    var meta = C.el('div', 'meta');
    meta.appendChild(C.el('span', null, label || 'CLASSIC'));
    if (local) meta.appendChild(C.el('span', 'local-tag', 'LOCAL'));
    body.appendChild(meta);
    var activity = withActivity ? makeActivity() : null;
    if (activity) body.appendChild(activity.root);
    var md = C.el('div', 'md');
    var typing = C.el('div', 'shimmer-lines');
    typing.setAttribute('aria-label', 'Waiting for the model');
    typing.appendChild(C.el('div', 'shimmer shimmer-line'));
    typing.appendChild(C.el('div', 'shimmer shimmer-line'));
    typing.appendChild(C.el('div', 'shimmer shimmer-line'));
    md.appendChild(typing);
    body.appendChild(md);
    var extra = C.el('div');
    extra.style.display = 'flex';
    extra.style.flexDirection = 'column';
    extra.style.gap = '6px';
    extra.style.marginTop = '8px';
    body.appendChild(extra);
    wrap.appendChild(body);
    $('#thread').appendChild(wrap);
    scrollBottom(true);
    return { wrap: wrap, md: md, extra: extra, body: body, activity: activity };
  }

  function newUserMsg(text, images) {
    var wrap = C.el('div', 'msg user');
    var body = C.el('div', 'body');
    (images || []).forEach(function (src) {
      var img = C.el('img');
      img.src = src;
      img.style.maxWidth = '100%';
      img.style.maxHeight = '200px';
      img.style.borderRadius = '12px';
      img.style.display = 'block';
      img.style.marginBottom = '6px';
      body.appendChild(img);
    });
    var b = C.el('div', 'bubble', text);
    body.appendChild(b);
    wrap.appendChild(body);
    $('#thread').appendChild(wrap);
    scrollBottom(true);
    return wrap;
  }

  function paint(mdEl, text) {
    mdEl._t = text;
    if (mdEl._q) return;
    mdEl._q = requestAnimationFrame(function () {
      mdEl._q = 0;
      mdEl.textContent = '';
      // Read the latest stream buffer, not the first chunk captured by the frame.
      var latest = mdEl._t || '';
      mdEl.appendChild(latest ? C.md(latest) : document.createTextNode(''));
      scrollBottom();
    });
  }

  function toolChip(name, input) {
    var d = C.el('div', 'tool');
    d.appendChild(C.el('span', 'spin'));
    d.appendChild(C.el('b', null, name));
    var s = '';
    try { s = JSON.stringify(input || {}); } catch (e) { s = ''; }
    if (s.length > 64) s = s.slice(0, 61) + '…';
    d.appendChild(C.el('span', 'args', s));
    return d;
  }

  function welcome() {
    var t = $('#thread');
    t.textContent = '';
    if (C.Shell) { C.Shell.renderHome(t); return; }
    if (C.Home) C.Home.render(t);
  }

  function renderThread() {
    var t = $('#thread');
    t.textContent = '';
    t.scrollTop = 0;
    var readOnlyView = !!(C.Share && C.Share.readOnly && C.Share.readOnly());
    if (!S.turns.length) {
      t.appendChild(C.el('p', 'chat-empty', 'Type a message to start.'));
      if (!readOnlyView && C.Starter) C.Starter.render(t);
      paintBackTop();
      return;
    }
    var lastDay = '';
    function dayLabel(ts) {
      var d = new Date(ts);
      var now = new Date();
      var start = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
      var diff = Math.round((start(now) - start(d)) / 86400000);
      if (diff === 0) return 'Today';
      if (diff === 1) return 'Yesterday';
      if (diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    }
    S.turns.forEach(function (turn) {
      if (turn.ts) {
        var label = dayLabel(turn.ts);
        if (label !== lastDay) {
          lastDay = label;
          var line = C.el('div', 'day-line');
          line.appendChild(C.el('span', null, label));
          t.appendChild(line);
        }
      }
      if (turn.role === 'user') {
        var um = newUserMsg(turn.display || turn.text, turn.images);
        if (!readOnlyView && C.ChatPro && um) C.ChatPro.actions(um, turn, 'user');
      } else if (turn.role === 'assistant') {
        var m = newAssistantMsg(false, turn.provider === 'local', turn.modelName);
        m.md.textContent = '';
        if (turn.error) {
          m.md.appendChild(errorCard(turn.error));
        } else {
          if (turn.text) m.md.appendChild(C.md(turn.text));
          (turn.calls || []).forEach(function (c) {
            var chip = toolChip(c.name, c.input);
            chip.className = 'tool ok';
            m.extra.appendChild(chip);
          });
        }
        if (turn.cost && C.Cost && C.Cost.line(turn.cost)) m.extra.appendChild(C.el('div', 'cost-line', C.Cost.line(turn.cost)));
        if (turn.sources && turn.sources.length) m.extra.appendChild(sourcesLine(turn.sources));
        if (!readOnlyView) {
          if (turn.ts) thumbs(m.extra, turn);
          if (C.ChatPro) C.ChatPro.actions(m.extra, turn, 'assistant');
          if (C.Answer) C.Answer.afterTurn(m.extra, m.md, turn);
        }
      }
    });
    if (readOnlyView) {
      // A shared chat opens at the top, with no saved task to continue.
      t.scrollTop = 0;
      paintBackTop();
      return;
    }
    var savedJob = C.load(ACTIVE_JOB_KEY, null);
    if (savedJob && (savedJob.status === 'working' || savedJob.status === 'interrupted')) {
      var restored = newAssistantMsg(true);
      restored.md.textContent = '';
      restored.md.appendChild(C.el('p', null, 'The tab closed or reloaded before this task ended. Your message and the last saved changes are still here. A browser cannot keep an answer running after it is fully closed.'));
      var activity = restored.activity;
      if (activity) {
        activity.startedAt = savedJob.startedAt || Date.now();
        activity.title.textContent = 'PAUSED · KEPT FOR LATER';
        activity.detail.textContent = savedJob.detail || 'The last saved step is here. Continue when you are ready.';
        activity.clock.textContent = formatElapsed(Date.now() - activity.startedAt);
        activity.root.dataset.state = 'paused';
        (savedJob.steps || []).slice(-8).forEach(function (step) { addStep(activity, step); });
      }
      var resume = C.el('button', 'btn sm', 'Continue from the saved step');
      resume.type = 'button';
      resume.id = 'resumeSavedJob';
      resume.setAttribute('aria-label', 'Continue from the saved step');
      resume.onclick = function () {
        if (busy) { C.toast('Classic is still working. Wait for it to finish.'); return; }
        C.save(ACTIVE_JOB_KEY, null);
        agent();
      };
      restored.extra.appendChild(resume);
    }
    scrollBottom(true);
    paintBackTop();
    setTimeout(function () { scrollBottom(true); paintBackTop(); }, 60);
  }

  function verifyWrites(view) {
    if (!view || view.verified) return;
    view.verified = true;
    var files = Object.keys(S.files || {});
    var missing = files.filter(function (p) { return !String(S.files[p] || '').length; });
    var entry = C.Workspace && C.Workspace.entry ? C.Workspace.entry() : '';
    var ok = files.length && !missing.length && !!entry;
    var secs = view.activity && view.activity.startedAt
      ? formatElapsed(Date.now() - view.activity.startedAt) : '';
    var meta = [C.modelName(S.cfg), secs].filter(Boolean).join(' · ');
    var note = C.el('div', 'verify-line' + (ok ? ' ok' : (files.length ? ' warn' : '')));
    var head = ok
      ? 'Checked · ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ' in the workspace, starting at ' + entry
      : (missing.length
        ? 'Not checked · empty files: ' + missing.slice(0, 3).join(', ')
        : files.length ? 'Not checked · no start page yet' : 'No files were written this time');
    note.textContent = head + (meta ? ' — ' + meta : '');
    view.extra.appendChild(note);
  }

  function errorCard(message) {
    var box = C.el('div', 'error-card');
    box.setAttribute('role', 'alert');
    box.appendChild(C.el('span', 'error-kicker', 'NO REPLY CAME BACK'));
    box.appendChild(C.el('p', 'error-copy', message));
    box.appendChild(C.el('p', 'error-hint', 'Open Settings and check the key for this provider, then try again. Nothing in this chat was lost.'));
    var actions = C.el('div', 'error-actions');
    var retry = C.el('button', 'btn ghost sm', 'Try again');
    retry.type = 'button';
    retry.onclick = function () { if (!busy) agent(); };
    var setup = C.el('button', 'btn sm', 'Open settings');
    setup.type = 'button';
    setup.onclick = function () {
      if (C.Settings) C.Settings.open('ai');
      else { showView('chat'); settings(); }
    };
    actions.appendChild(retry);
    actions.appendChild(setup);
    box.appendChild(actions);
    return box;
  }

  function thumbs(host, turn) {
    var row = C.el('div');
    row.style.display = 'flex';
    row.style.gap = '2px';
    row.style.marginTop = '2px';
    var up = C.el('button', 'iconbtn xs');
    up.innerHTML = C.iconHTML('check');
    up.title = 'This answer is right';
    var down = C.el('button', 'iconbtn xs');
    down.innerHTML = C.iconHTML('warn');
    down.title = 'This answer missed the point';
    up.onclick = function () { learn(turn, false, row); };
    down.onclick = function () { learn(turn, true, row); };
    var share = C.el('button', 'iconbtn xs');
    share.innerHTML = C.iconHTML('globe');
    share.title = 'Make a link to this answer';
    share.setAttribute('aria-label', 'Make a link to this answer');
    share.onclick = function () {
      if (C.Share) C.Share.open(turn);
      else C.copy(turn.text || '');
    };
    row.appendChild(up); row.appendChild(down); row.appendChild(share);
    host.appendChild(row);
  }

  async function learn(turn, bad, row) {
    row.textContent = 'Keeping that…';
    row.style.fontFamily = 'var(--mono)';
    row.style.fontSize = '10px';
    row.style.color = 'var(--dimmer)';
    try {
      var idx = S.turns.indexOf(turn);
      var prev = '';
      for (var i = idx - 1; i >= 0; i--) { if (S.turns[i].role === 'user') { prev = S.turns[i].text; break; } }
      var res = await C.Providers.run({
        system: 'You write one short rule an AI assistant should follow. Output only the rule, under 20 words, no quotes.',
        turns: [{
          role: 'user',
          text: 'User said: ' + un(prev).slice(0, 600) + '\nAssistant replied: ' + un(turn.text).slice(0, 1200) +
            '\nThe user marked this reply as ' + (bad ? 'wrong' : 'good') + '. Write the rule.'
        }],
        tools: [],
        onText: null
      });
      var rule = un(res.text).trim().replace(/^[-*"'`]+|["'`]+$/g, '');
      if (rule && S.lessons.indexOf(rule) < 0) {
        S.lessons.push(rule);
        S.lessons = S.lessons.slice(-40);
        C.persist();
      }
      row.textContent = 'Kept ✓';
    } catch (e) {
      row.textContent = 'That rule did not save';
    }
  }

  /* ============================================================
     the agent loop
     ============================================================ */
  function enabledTools() {
    return C.Tools.all().filter(function (t) { return !S.off[t.name]; });
  }

  function isLimitError(e) {
    var m = String((e && e.message) || '');
    return /\b(402|429|413|503|529)\b/.test(m) ||
      /rate.?limit|quota|too many requests|insufficient|exceeded|capacity|overloaded|prompt is too long/i.test(m);
  }

  function usableModels() {
    var out = [];
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom') return;
      var p = C.PROVIDERS[k];
      if (p.oauth) return;
      if (!p.keyless && !C.keyFor({ provider: k, key: S.cfg.key, keys: S.cfg.keys })) return;
      (p.models || []).forEach(function (m) {
        if (m && m.id) out.push({ provider: k, model: m.id, name: m.name });
      });
    });
    return out;
  }

  function nextModel() {
    var all = usableModels();
    var cur = S.cfg.provider + ':' + S.cfg.model;
    var idx = -1;
    for (var i = 0; i < all.length; i++) {
      if (all[i].provider + ':' + all[i].model === cur) { idx = i; break; }
    }
    var pool = idx >= 0 ? all.slice(idx + 1).concat(all.slice(0, idx)) : all;
    for (var j = 0; j < pool.length; j++) {
      if (pool[j].provider + ':' + pool[j].model !== cur) return pool[j];
    }
    return null;
  }

  function diffRows(before, after) {
    var a = String(before || '').split('\n');
    var b = String(after || '').split('\n');
    var setA = {}, setB = {};
    a.forEach(function (l) { setA[l] = (setA[l] || 0) + 1; });
    b.forEach(function (l) { setB[l] = (setB[l] || 0) + 1; });
    var out = [];
    var i = 0, j = 0, guard = 0;
    while ((i < a.length || j < b.length) && guard++ < 4000) {
      if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ t: ' ', s: a[i] }); i++; j++; continue; }
      if (j < b.length && (setA[b[j]] || 0) <= (setB[b[j]] || 0) - 1) { out.push({ t: '+', s: b[j] }); setB[b[j]]--; j++; continue; }
      if (i < a.length) { out.push({ t: '-', s: a[i] }); i++; continue; }
      if (j < b.length) { out.push({ t: '+', s: b[j] }); j++; }
    }
    return out;
  }

  function reviewWrite(input, view) {
    return new Promise(function (resolve) {
      var path = String((input && input.path) || 'file');
      var after = String((input && input.content) || '');
      var before = String((S.files || {})[path] || '');
      var rows = diffRows(before, after);
      var added = rows.filter(function (r) { return r.t === '+'; }).length;
      var removed = rows.filter(function (r) { return r.t === '-'; }).length;

      var card = C.el('div', 'diff-card');
      var head = C.el('div', 'diff-head');
      head.appendChild(C.el('b', null, (before ? 'Change ' : 'Create ') + path));
      head.appendChild(C.el('span', 'diff-stat', '+' + added + ' −' + removed));
      card.appendChild(head);

      var body = C.el('div', 'diff-body');
      var shown = 0;
      rows.forEach(function (r) {
        if (r.t === ' ' && shown > 0) { shown++; return; }
        if (r.t === ' ' && shown === 0) { shown = 1; return; }
        if (shown > 220) return;
        shown++;
        var line = C.el('div', 'diff-line ' + (r.t === '+' ? 'add' : 'del'));
        line.appendChild(C.el('span', 'diff-sign', r.t));
        line.appendChild(C.el('span', 'diff-text', r.s || ' '));
        body.appendChild(line);
      });
      if (!body.children.length) body.appendChild(C.el('div', 'diff-line', 'No content change.'));
      card.appendChild(body);

      var acts = C.el('div', 'diff-acts');
      var keep = C.el('button', 'btn sm', 'Apply');
      keep.type = 'button';
      var drop = C.el('button', 'btn ghost sm', 'Reject');
      drop.type = 'button';
      function settle(ok) {
        card.classList.add('done');
        keep.disabled = true;
        drop.disabled = true;
        card.appendChild(C.el('div', 'diff-foot', ok ? 'Applied.' : 'Rejected — Classic will ask what to change.'));
        resolve(ok);
      }
      keep.onclick = function () { settle(true); };
      drop.onclick = function () { settle(false); };
      acts.appendChild(keep);
      acts.appendChild(drop);
      card.appendChild(acts);

      (view.extra || $('#thread')).appendChild(card);
      scrollBottom(true);
    });
  }

  async function runWithFallback(params, activity) {
    var attempt = 0;
    var lastError = null;
    var switched = 0;
    while (attempt < 4) {
      attempt++;
      var started = Date.now();
      try {
        var res = await C.Providers.run(params);
        if (C.Health) C.Health.record(S.cfg.provider, S.cfg.model, true, '', Date.now() - started);
        return res;
      } catch (e) {
        lastError = e;
        if (C.Health) C.Health.record(S.cfg.provider, S.cfg.model, false, (e && e.message) || 'Request failed', Date.now() - started);
        if (e && e.name === 'AbortError') throw e;
        if (switched >= 2) throw e;
        var limit = isLimitError(e);
        var alt = limit ? nextModel() : null;
        if (!alt && C.Health) alt = C.Health.nextHealthy(S.cfg.provider, S.cfg.model, usableModels());
        if (!alt) {
          if (limit) C.toast('That model hit its limit and no other connected model is available');
          throw e;
        }
        if (alt.provider === S.cfg.provider && alt.model === S.cfg.model) throw e;
        switched++;
        var from = C.modelName(S.cfg);
        S.cfg.provider = alt.provider;
        S.cfg.model = alt.model;
        C.persist();
        updateChip();
        renderModelBar();
        var note = from + (limit ? ' hit its limit' : ' failed') + ' · switched to ' + alt.name;
        C.toast(note);
        addStep(activity, note);
        updateActivity(activity, 'Switching model', note + ' · health board updated', 'working');
      }
    }
    throw lastError || new Error('No model was able to answer');
  }

  async function agent() {
    busy = true;
    setBusy(true);
    controller = new AbortController();
    var round = 0;
    var activeView = null;
    var activityView = null;
    var lib = null;
    try {
      if (C.Library && C.Library.enabled()) {
        var lastUser = '';
        for (var li = S.turns.length - 1; li >= 0; li--) {
          if (S.turns[li].role === 'user') { lastUser = S.turns[li].text || ''; break; }
        }
        if (lastUser) lib = await C.Library.context(lastUser);
      }
    } catch (e) { lib = null; }
    try {
      while (round < 20) {
        round++;
        var view = newAssistantMsg(round === 1, S.cfg.provider === 'local');
        activeView = view;
        if (view.activity) activityView = view;
        if (activityView && round > 1) {
          updateActivity(activityView.activity, 'Back to the model', 'Step ' + round + ' of 20 · the tool results are ready…', 'working');
        }
        var text = '';
        var receivedText = false;
        var providerName = C.modelName(S.cfg);
        var res = await runWithFallback({
          system: lib && lib.text ? systemPrompt() + '\n\n' + lib.text : systemPrompt(),
          turns: S.turns,
          tools: enabledTools(),
          signal: controller.signal,
          onStatus: function (stage, detail) {
            setOrb(stage === 'receiving' ? 'receiving' : 'connecting');
            var title = stage === 'connecting' ? 'Reaching the model'
              : stage === 'receiving' ? 'Connected · waiting for the first words'
              : stage === 'retrying' ? 'Trying another route'
              : 'At work';
            updateActivity(activityView && activityView.activity, title, detail || ('Model in use: ' + providerName), stage === 'receiving' ? 'streaming' : 'working');
          },
          onText: function (t) {
            text = t;
            if (!receivedText) {
              receivedText = true;
              view.md.classList.add('streaming');
              updateActivity(activityView && activityView.activity, 'Writing the answer', 'Words arrive live from ' + providerName + '…', 'streaming');
            }
            paint(view.md, t);
          }
        }, activityView && activityView.activity);

        var usage = res.usage || null;
        var cost = usage && C.Cost ? C.Cost.calc(S.cfg.provider, S.cfg.model, usage) : null;
        if (cost && C.Cost) C.Cost.addTurn(S.cfg.provider, S.cfg.model, usage, cost);

        var turn = {
          role: 'assistant',
          provider: S.cfg.provider || '',
          model: S.cfg.model || '',
          modelName: C.modelName(S.cfg),
          usage: usage,
          cost: cost,
          sources: lib ? lib.sources : null,
          text: res.text || '',
          calls: (res.calls || []).map(function (c) {
            var savedCall = { id: c.id, name: c.name, input: c.input };
            var signature = c.thoughtSignature || c.thought_signature;
            if (typeof signature === 'string' && signature) savedCall.thoughtSignature = signature;
            return savedCall;
          }),
          // Persist the provider-native model parts so Gemini signatures survive
          // browser refreshes and the next tool-call turn.
          googleParts: Array.isArray(res.googleParts) && res.googleParts.length ? res.googleParts : null,
          ts: C.now()
        };
        S.turns.push(turn);

        view.md.classList.remove('streaming');
        view.md.textContent = '';
        if (turn.text) view.md.appendChild(C.md(turn.text));
        else if (!turn.calls.length) view.md.appendChild(C.el('p', null, '(no words came back)'));
        if (cost && C.Cost && C.Cost.line(cost)) view.extra.appendChild(C.el('div', 'cost-line', C.Cost.line(cost)));
        if (lib && lib.sources && lib.sources.length) view.extra.appendChild(sourcesLine(lib.sources));
        scrollBottom();

        if (!turn.calls.length) {
          thumbs(view.extra, turn);
          if (S.speak) speak(turn.text);
          finishActivity(activityView && activityView.activity, 'Finished', 'Answer ready · ' + providerName, 'complete');
          if (C.Notify && C.Notify.completed) {
            C.Notify.completed('Classic finished your work', String(turn.text || 'Classic has finished this reply.').slice(0, 150), 'chat-' + turn.ts);
          }
          break;
        }

        updateActivity(activityView && activityView.activity, 'Using tools', 'The model asked for ' + turn.calls.length + ' action' + (turn.calls.length === 1 ? '' : 's') + ' · each result is checked…', 'tools');
        var results = [];
        for (var i = 0; i < turn.calls.length; i++) {
          var call = turn.calls[i];
          updateActivity(activityView && activityView.activity, 'Running a tool', toolActivityLabel(call.name), 'tools');
          var chip = toolChip(call.name, call.input);
          view.extra.appendChild(chip);
          scrollBottom();
          var out;
          try {
            if (call.name === 'write_file' && C.Tiers && C.Tiers.has('diff')) {
              var verdict = await reviewWrite(call.input, view);
              if (!verdict) {
                out = { content: 'The user turned down this file change. Do not send it again; ask what to change.', isError: true };
                chip.className = 'tool bad';
                results.push({ id: call.id, name: call.name, content: out.content, isError: true });
                continue;
              }
            }
            out = await C.Tools.call(call.name, call.input);
          } catch (e) {
            out = { content: 'The tool stopped: ' + e.message, isError: true };
          }
          chip.className = 'tool ' + (out.isError ? 'bad' : 'ok');
          if (out.isError) {
            updateActivity(activityView && activityView.activity, 'Tool needs a look', toolActivityLabel(call.name) + ' · ' + String(out.content || 'The tool came back with an error').slice(0, 110), 'error');
          } else {
            updateActivity(activityView && activityView.activity, 'Tool done', toolActivityLabel(call.name) + ' · result in hand', 'tools');
          }
          results.push({ id: call.id, name: call.name, content: out.content, isError: out.isError });
          C.Home.bump('tools');
        }
        updateActivity(activityView && activityView.activity, 'Getting the next step ready', 'Results gathered · on their way back to the model…', 'working');
        S.turns.push({ role: 'tool', results: results });
        C.persist();
      }
      if (activityView && activityView.activity && !activityView.activity.finished) {
        finishActivity(activityView.activity, 'Step limit reached',
          'Classic used the 20 steps it allows for one request. Read what it has, then send a follow-up to carry on.',
          'stopped');
      }
    } catch (e) {
      // Reuse the current assistant message: don't leave a second empty typing bubble.
      var m = activeView || newAssistantMsg();
      if (m.md._q) { cancelAnimationFrame(m.md._q); m.md._q = 0; }
      m.md.classList.remove('streaming');
      m.md.textContent = '';
      if (e && e.name === 'AbortError') {
        finishActivity(activityView && activityView.activity, 'Stopped', 'You ended this request.', 'stopped');
        m.md.appendChild(C.el('p', null, 'You stopped this request.'));
      } else {
        var act = activityView && activityView.activity;
        C.save(ACTIVE_JOB_KEY, null);
        if (activeProgress === act) activeProgress = null;
        if (act) {
          act.finished = true;
          if (act.timer) clearInterval(act.timer);
          if (act.root && act.root.parentNode) act.root.parentNode.removeChild(act.root);
        }
        var message = friendlyError(e);
        setOrb('error');
        C.Sound.play('error');
        C.Haptics.tap([12, 40, 12]);
        S.turns.push({ role: 'assistant', text: '', calls: [], ts: C.now(), error: message });
        m.md.appendChild(errorCard(message));
        scrollBottom(true);
        setTimeout(function () { scrollBottom(true); }, 80);
      }
    } finally {
      if (activeView && !activeView.verified) verifyWrites(activeView);
      if (activeView && C.ChatPro) {
        var lastTurn = null;
        for (var ti = S.turns.length - 1; ti >= 0; ti--) {
          if (S.turns[ti].role === 'assistant') { lastTurn = S.turns[ti]; break; }
        }
        if (lastTurn) C.ChatPro.actions(activeView.extra, lastTurn, 'assistant');
        if (lastTurn && C.Answer) C.Answer.afterTurn(activeView.extra, activeView.md, lastTurn);
        if (lastTurn && !lastTurn.error && C.Space) C.Space.noteReply();
      }
      busy = false;
      controller = null;
      setBusy(false);
      C.persist();
    }
  }

  function friendlyError(e) {
    if (e && e.name === 'AbortError') return 'You stopped this request.';
    var msg = (e && e.message) || 'The request did not finish.';
    if (e && e.code === 'net') {
      if (e.offline) return msg;
      return msg + ' Classic talks to providers straight from this browser, so the provider has to accept requests from this site.';
    }
    if (S.cfg.provider === 'instant' && (!C.Pollinations || !C.Pollinations.connected())) {
      return 'The Pollinations connection has ended. Open Settings and connect the account again.';
    }
    if (/no key|key was rejected|401/i.test(msg)) msg += ' Open Settings and check the connection for this provider.';
    if (/403/.test(msg)) msg += ' Check that the model is enabled on your provider account.';
    if (/402/.test(msg)) msg += ' Look at the balance and the spending limit you set with the provider.';
    return msg;
  }

  var orbTimer = null;
  function setOrb(state) {
    var orb = $('#orb');
    if (!orb) return;
    if (orbTimer) { clearTimeout(orbTimer); orbTimer = null; }
    orb.dataset.state = state || 'idle';
    orb.classList.toggle('think', state === 'connecting' || state === 'receiving' || state === 'tools');
    if (state === 'complete' || state === 'error') {
      orbTimer = setTimeout(function () { setOrb('idle'); }, 2600);
    }
  }

  function setBusy(on) {
    var b = $('#send');
    if (!b) return;
    b.classList.toggle('stop', on);
    b.innerHTML = '<span class="ic">' + C.iconHTML(on ? 'stop' : 'up') + '</span>';
    b.title = on ? 'Stop' : 'Send';
    if (on) setOrb('connecting');
    else {
      var orb = $('#orb');
      var state = orb && orb.dataset.state;
      if (state !== 'complete' && state !== 'error') setOrb('idle');
    }
    $('#hint').textContent = on ? 'Classic is at work · tap stop to end it' : 'enter adds a line · tap send to post';
  }

  var turnFilesStart = 0;

  async function send() {
    if (C.Share && C.Share.readOnly && C.Share.readOnly()) {
      C.toast('This shared chat is read only. Copy it to your chats to reply.');
      return;
    }
    turnFilesStart = Object.keys(S.files || {}).length;
    if (!selectedProviderReady()) {
      showModelSetup(true);
      C.toast('Add a model before you send. Open Settings to connect one.');
      return;
    }
    var input = $('#in');
    var text = input.value.trim();
    if ((!text && !att.length) || busy) return;

    if (C.ChatPro && text.charAt(0) === '/') {
      var command = C.ChatPro.slashMatch(text);
      if (command && command.length && String(text).slice(1).trim().split(/\s+/)[0] === command[0].cmd) {
        input.value = '';
        input.style.height = 'auto';
        C.ChatPro.runSlash(command[0].cmd, C.ChatUI.slashContext());
        return;
      }
    }
    var imgs = att.filter(function (a) { return a.url; }).map(function (a) { return a.url; });
    var files = att.filter(function (a) { return a.txt; });
    var full = text;
    if (files.length) {
      full += files.map(function (f) {
        return '\n\n[File: ' + f.name + ']\n' + f.txt;
      }).join('');
    }
    if (!full.trim()) full = 'Look at the image I attached and tell me what you see.';

    var shown = text || '(file)';
    if (att.length) shown += ' · ' + att.length + ' attached';
    if (C.ChatPro) C.ChatPro.remember(text || (files.length ? files[0].name : ''));

    input.value = '';
    input.style.height = 'auto';
    att = [];
    paintAttach();

    // The first message replaces the empty state and the starter shelf.
    if (!S.turns.length) {
      var threadBox = $('#thread');
      if (threadBox) threadBox.textContent = '';
    }
    S.turns.push({ role: 'user', text: full, display: shown, images: imgs, ts: C.now() });
    C.Home.bump('msg');
    newUserMsg(shown, imgs);
    C.persist();
    if (C.Shell) C.Shell.saveActive();
    C.Sound.play('send');
    C.Haptics.tap(8);
    await agent();
    if (C.Shell) C.Shell.saveActive();
  }

  function stop() {
    if (C.Voice && C.Voice.stop) C.Voice.stop();
    if (controller) controller.abort();
  }

  /* ============================================================
     attachments
     ============================================================ */
  function paintAttach() {
    var host = $('#attach');
    host.textContent = '';
    host.classList.toggle('hide', !att.length);
    att.forEach(function (a, i) {
      var b = C.el('button', 'chip');
      b.type = 'button';
      b.textContent = a.name + '  ×';
      b.onclick = function () { att.splice(i, 1); paintAttach(); };
      host.appendChild(b);
    });
  }

  C.Composer = {
    attachImage: function (url) {
      att.push({ name: 'photo.jpg', url: url });
      paintAttach();
    },
    setText: function (value) {
      var input = $('#in');
      if (!input) return;
      input.value = String(value || '');
      input.dispatchEvent(new Event('input'));
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* older engines */ }
    },
    addFiles: function (list) { return addFiles(list); },
    send: function () { return send(); }
  };

  async function addFiles(fileList) {
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      try {
        if (f.type.indexOf('image/') === 0) {
          var dataUrl = await shrink(f);
          att.push({ name: f.name, url: dataUrl });
        } else if (f.size < 2000000) {
          var txt = await f.text();
          att.push({ name: f.name, txt: txt.slice(0, 24000) });
        } else {
          C.toast(f.name + ' was too large');
        }
      } catch (e) { C.toast('Could not open ' + f.name); }
    }
    paintAttach();
  }

  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1200 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  /* ---------- voice ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function speak(text) {
    if (C.Voice && C.Voice.say) { C.Voice.say(text); return; }
    if (!window.speechSynthesis) return;
    var plain = '';
    String(text).split('```').forEach(function (p, i) { if (i % 2 === 0) plain += p; });
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(plain.slice(0, 900)));
  }

  /* ============================================================
     views
     ============================================================ */
  function renderModes() {
    var host = $('#modebar');
    if (!host) return;
    host.textContent = '';
    MODES.forEach(function (m) {
      var b = C.el('button', 'mode' + (S.mode === m.id ? ' on' : ''), m.label);
      b.type = 'button';
      b.title = m.hint;
      b.onclick = function () {
        S.mode = m.id;
        C.persist();
        renderModes();
        $('#hint').textContent = m.hint.toLowerCase();
      };
      host.appendChild(b);
    });
  }

  function healthWords(state) {
    if (state === 'ok') return 'answered in the last hour';
    if (state === 'bad') return 'the last call failed';
    return 'no call in the last hour';
  }

  /* Health comes from calls this device made. No numbers are invented. */
  function paintHealthDots() {
    if (!C.Health || !C.Health.dot) return;
    $$('#modelbar .mchip').forEach(function (button) {
      var dot = button.querySelector('.dot2');
      if (!dot) return;
      var state = C.Health.dot(S.cfg.provider, button.getAttribute('data-mid') || '');
      dot.className = 'dot2 hdot ' + state;
      dot.setAttribute('role', 'img');
      dot.setAttribute('aria-label', 'Model health: ' + healthWords(state));
      button.setAttribute('aria-label',
        (button.getAttribute('data-name') || 'Model') + ' · health: ' + healthWords(state));
    });
  }

  function paintBackTop() {
    var btn = $('#backTop');
    var thread = $('#thread');
    if (!btn || !thread) return;
    var count = thread.querySelectorAll('.msg').length;
    // The thread scrolls on most screens. On a page that grows instead,
    // the window is the one that moves.
    var away = Math.max(thread.scrollTop || 0, window.scrollY || 0);
    var show = count > 40 && away > 320;
    btn.classList.toggle('hide', !show);
  }

  function renderModelBar() {
    var host = $('#modelbar');
    if (!host) return;
    host.textContent = '';
    var providerKey = S.cfg.provider;
    var provider = C.PROVIDERS[providerKey] || {};
    var items = (provider.models || []).map(function (m) {
      return { k: providerKey, m: m, free: !!m.free || !!provider.keyless, tools: !!m.tools };
    });
    var liveIds = ((S.cfg.lists || {})[providerKey]) || [];
    var liveDetails = ((S.cfg.modelDetails || {})[providerKey]) || {};
    liveIds.forEach(function (id) {
      if (items.some(function (item) { return item.m.id === id; })) return;
      var detail = liveDetails[id] || {};
      items.push({
        k: providerKey,
        m: { id: id, name: detail.name || id, note: detail.note || 'from the provider list' },
        free: !!detail.free,
        tools: !!detail.tools
      });
    });
    items.sort(function (a, b) { return (a.free ? 0 : 1) - (b.free ? 0 : 1); });
    items.forEach(function (it) {
      var on = S.cfg.model === it.m.id;
      var button = C.el('button', 'mchip' + (on ? ' on' : '') + (it.free ? ' free' : ''));
      button.type = 'button';
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.setAttribute('data-mid', it.m.id);
      button.setAttribute('data-name', it.m.name);
      button.appendChild(C.el('span', 'dot2'));
      button.appendChild(C.el('span', null, it.m.name));
      if (it.tools) {
        var toolsTag = C.el('span', 'mtag', 'tools');
        toolsTag.title = 'Can use tools';
        button.appendChild(toolsTag);
      }
      button.title = (provider.label || providerKey) + ' · ' + (it.m.note || '') +
        (it.tools ? ' · tools on' : ' · tools not listed') +
        (it.free ? ' · free' : ' · check the provider price');
      if (on) button.setAttribute('aria-current', 'true');
      button.onclick = function () { switchModel(it.k, it.m.id); };
      host.appendChild(button);
    });
    paintHealthDots();
    var selected = host.querySelector('.mchip.on');
    if (selected) requestAnimationFrame(function () {
      selected.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
  }

  function switchModel(provider, model) {
    var prov = C.PROVIDERS[provider] || {};
    S.cfg.provider = provider;
    S.cfg.model = model;
    C.persist();
    updateChip();
    renderModelBar();
    if (!prov.keyless && !C.keyFor(S.cfg)) {
      C.toast('This model needs a ' + (prov.label || 'provider') + ' key. Add one in Settings.');
      if (C.Settings) C.Settings.open('ai');
      else settings();
      return;
    }
    C.toast('Now on ' + C.modelName(S.cfg));
  }

  function themePicker() {
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Colours'));
    sheet.appendChild(C.el('p', 'sd', 'Graphite is the default. Choose a colour and the whole app follows: glow, glass, orb and buttons.'));
    var grid = C.el('div', 'themegrid');
    var current = C.getTheme();
    C.THEMES.forEach(function (t) {
      var b = C.el('button', 'theme' + (current === t.id ? ' on' : ''));
      b.type = 'button';
      var sw = C.el('div', 'swatch');
      sw.style.background = 'linear-gradient(135deg,' + t.swatch[0] + ' 0%,' + t.swatch[0] + ' 40%,' + t.swatch[1] + ' 100%)';
      var inner = C.el('div', 'swbg');
      inner.style.background = 'linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.02)),' + t.swatch[0];
      sw.appendChild(inner);
      var dot = C.el('div');
      dot.style.cssText = 'position:absolute;right:12px;bottom:10px;width:22px;height:22px;border-radius:50%;' +
        'background:radial-gradient(circle at 32% 26%,#fff 0%,' + t.swatch[1] + ' 60%,' + t.swatch[1] + ');' +
        'box-shadow:0 0 18px ' + t.swatch[1] + ';';
      sw.appendChild(dot);
      b.appendChild(sw);
      b.appendChild(C.el('b', null, t.name));
      b.appendChild(C.el('span', 'tnote', t.note));
      b.onclick = function () {
        C.setTheme(t.id, true);
        grid.querySelectorAll('.theme').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        C.toast(t.name + ' theme');
      };
      grid.appendChild(b);
    });
    sheet.appendChild(grid);
    var row = C.el('div', 'sact');
    var done = C.el('button', 'btn', 'Done');
    done.onclick = closeSheet;
    row.appendChild(done);
    sheet.appendChild(row);
  }

  function focusMode(on, quiet) {
    var root = document.documentElement;
    var next = typeof on === 'boolean' ? on : !root.classList.contains('focus-mode');
    root.classList.toggle('focus-mode', next);
    C.save('focusMode', next);
    var btn = $('#focusExit');
    if (next && !btn) {
      btn = C.el('button', 'btn ghost sm focus-exit', 'Leave focus · Esc');
      btn.id = 'focusExit';
      btn.type = 'button';
      btn.onclick = function () { focusMode(false); };
      document.body.appendChild(btn);
    } else if (!next && btn) {
      btn.parentNode.removeChild(btn);
    }
    if (!quiet) C.toast(next ? 'Focus mode is on · Esc leaves it' : 'Focus mode is off');
    if (next && !quiet) showView('chat');
    if (next) {
      var input = $('#in');
      if (input) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }
    }
  }

  function showView(name) {
    ['menu', 'chat', 'build', 'conn', 'mem', 'guide', 'workflows', 'projects', 'shortcuts', 'settings'].forEach(function (v) {
      var view = $('#v-' + v);
      if (view) view.classList.toggle('hide', v !== name);
    });
    $$('.railbtn[data-view]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.view === name);
      if (b.dataset.view === name) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    // the page itself scrolls now, so each view starts at the top
    try { window.scrollTo(0, 0); } catch (e) { /* older engines */ }
    document.body.classList.toggle('on-home', name === 'menu');
    if (name !== 'menu' && C.Hero) C.Hero.destroy();
    if (name === 'menu' && C.Shell) C.Shell.renderHome($('#homeDashboard'));
    if (name === 'build') renderFiles();
    if (name === 'conn') renderConnectors();
    if (name === 'mem') renderMemory();
    if (name === 'workflows' && C.Studio) C.Studio.renderWorkflows($('#workflowDashboard'));
    if (name === 'projects' && C.Studio) C.Studio.renderProjects($('#projectDashboard'));
    if (name === 'shortcuts' && C.Studio) C.Studio.renderShortcuts($('#shortcutDashboard'));
    if (name === 'chat' && C.Settings && C.Settings.get('focusComposer')) {
      requestAnimationFrame(function () {
        var input = $('#in');
        if (input) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }
      });
    }
    if (C.Lumen && C.Lumen.refresh) C.Lumen.refresh();
  }

  /* ============================================================
     workspace view
     ============================================================ */
  function isHtml(p) { return /\.html?$/i.test(p); }

  function renderFiles() {
    var host = $('#fileList');
    if (!host) return;
    host.textContent = '';
    var ps = C.Workspace.paths();
    if (!ps.length) {
      host.appendChild(C.el('div', 'frow', 'nothing here yet'));
    } else {
      ps.forEach(function (p) {
        var r = C.el('div', 'frow' + (p === C.Workspace.entry() ? ' on' : ''));
        var ic = C.icon(isHtml(p) ? 'globe' : /\.(js|mjs|ts)$/.test(p) ? 'code' : /\.(md|txt)$/.test(p) ? 'file' : 'file');
        ic.style.width = '13px'; ic.style.height = '13px';
        r.appendChild(ic);
        r.appendChild(C.el('span', 'nm', p));
        r.appendChild(C.el('span', 'sz', C.fmtBytes((S.files[p] || '').length)));
        r.onclick = function () { editFile(p); };
        host.appendChild(r);
      });
    }
    var sub = $('#buildSub');
    if (sub) {
      var bytes = Object.keys(S.files).reduce(function (n, k) { return n + S.files[k].length; }, 0);
      sub.textContent = (S.proj || 'Classic project') + ' · ' + ps.length + ' files · ' + C.fmtBytes(bytes);
    }
    var dot = $('#buildDot');
    if (dot) dot.classList.toggle('hide', !ps.length);
  }

  function refreshPreview() {
    var f = $('#preview'), empty = $('#buildEmpty');
    if (!f) return;
    var html = C.Workspace.assemble();
    if (C.Studio && C.Studio.clearRuntimeReport) C.Studio.clearRuntimeReport();
    if (!html) {
      f.hidden = true;
      if (empty) empty.classList.remove('hide');
      return;
    }
    if (empty) empty.classList.add('hide');
    f.hidden = false;
    f.srcdoc = html;
    var u = $('#stageUrl');
    if (u) u.textContent = 'preview · ' + (C.Workspace.entry() || 'index.html');
  }

  function openProjectMap() {
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Project map'));
    sheet.appendChild(C.el('p', 'sd', 'A flat picture of every file here. Turn the ring to move around. Choose a file to open it.'));
    var host = C.el('div', 'st4-map');
    sheet.appendChild(host);
    var paths = C.Workspace.paths();
    if (!paths.length) {
      host.appendChild(C.el('p', 'studio-empty', 'No files here yet. Build something first.'));
    } else if (C.Orbit) {
      C.Orbit.render(host, {
        files: paths,
        project: S.proj || 'Workspace in view',
        onOpen: function (path) { closeSheet(); editFile(path); }
      });
    }
    var row = C.el('div', 'sact');
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = closeSheet;
    row.appendChild(close);
    sheet.appendChild(row);
  }

  function editFile(path) {
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, path));
    sheet.appendChild(C.el('p', 'sd', path + ' · ' + C.fmtBytes((S.files[path] || '').length) +
      ' — your edits save into the workspace and the preview runs again.'));
    var ta = C.el('textarea');
    ta.value = S.files[path] || '';
    ta.style.minHeight = '42dvh';
    ta.spellcheck = false;
    sheet.appendChild(ta);
    var row = C.el('div', 'sact');
    var save = C.el('button', 'btn', 'Save');
    save.onclick = function () {
      C.Workspace.write(path, ta.value);
      closeSheet();
      C.toast('Saved ' + path);
    };
    var del = C.el('button', 'btn ghost', 'Delete');
    del.onclick = function () {
      C.Workspace.remove(path);
      closeSheet();
      C.toast('Removed ' + path);
    };
    row.appendChild(save); row.appendChild(del);
    sheet.appendChild(row);
  }

  function newProject() {
    if (C.Templates) { C.Templates.open(); return; }
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Start something'));
    sheet.appendChild(C.el('p', 'sd', 'Classic lays the groundwork now and builds it out when you ask.'));
    var list = C.el('div', 'cards');
    list.style.gridTemplateColumns = '1fr';
    [
      { k: 'website', ic: 'globe', t: 'Website', d: 'index.html, style.css, app.js — all live in the preview.' },
      { k: 'game', ic: 'game', t: 'Game in the browser', d: 'A canvas loop, keys and taps, a score. Ready to play.' },
      { k: 'discordbot', ic: 'bot', t: 'Discord bot', d: 'discord.js v14, slash commands. Export it and host it.' }
    ].forEach(function (o) {
      var card = C.el('div', 'card');
      card.style.cursor = 'pointer';
      var top = C.el('div', 'ctop');
      var ic = C.icon(o.ic); ic.className = 'cicon';
      var iw = C.el('div', 'cicon'); iw.innerHTML = C.iconHTML(o.ic);
      top.appendChild(iw);
      top.appendChild(C.el('b', null, o.t));
      card.appendChild(top);
      card.appendChild(C.el('div', 'cdesc', o.d));
      card.onclick = function () {
        var r = C.Workspace.scaffold(o.k);
        closeSheet();
        showView('build');
        refreshPreview();
        C.toast(r.message.split('.')[0]);
        $('#in').value = 'I have a ' + o.t.toLowerCase() + ' scaffold in the workspace. Build it out properly.';
        showView('chat');
        $('#in').focus();
      };
      list.appendChild(card);
    });
    sheet.appendChild(list);
  }

  /* ============================================================
     connectors view
     ============================================================ */
  function renderConnectors() {
    var g = $('#plugGrid');
    g.textContent = '';
    C.Tools.builtins.forEach(function (t) {
      var off = !!S.off[t.name];
      var card = C.el('div', 'card');
      var top = C.el('div', 'ctop');
      var iw = C.el('div', 'cicon');
      iw.innerHTML = C.iconHTML(t.icon || 'box');
      top.appendChild(iw);
      top.appendChild(C.el('b', null, t.label || t.name));
      card.appendChild(top);
      card.appendChild(C.el('div', 'cdesc', t.desc));
      var foot = C.el('div', 'cfoot');
      foot.appendChild(C.el('span', 'pill', t.name));
      var tg = C.el('div', 'toggle' + (off ? '' : ' on'));
      tg.title = off ? 'Switched off' : 'On';
      tg.onclick = function () {
        if (off) delete S.off[t.name]; else S.off[t.name] = 1;
        C.save('off', S.off);
        renderConnectors();
        updateChip();
      };
      foot.appendChild(tg);
      card.appendChild(foot);
      g.appendChild(card);
    });

    var ml = $('#mcpList');
    ml.textContent = '';
    if (!S.mcp.length) {
      var e = C.el('div', 'note');
      e.textContent = 'Nothing linked yet. Add any remote MCP server over https and Classic finds its tools and can call them.';
      ml.appendChild(e);
    }
    S.mcp.forEach(function (s) {
      var card = C.el('div', 'card');
      var top = C.el('div', 'ctop');
      var iw = C.el('div', 'cicon'); iw.innerHTML = C.iconHTML('plug');
      top.appendChild(iw);
      top.appendChild(C.el('b', null, s.name || 'server'));
      card.appendChild(top);
      card.appendChild(C.el('div', 'cdesc', s.url));
      if (s.error) {
        var err = C.el('div', 'cdesc');
        err.style.color = 'var(--err)';
        err.textContent = s.error;
        card.appendChild(err);
      }
      var foot = C.el('div', 'cfoot');
      var pill = C.el('span', 'pill ' + (s.status === 'on' ? 'ok' : s.status === 'error' ? 'bad' : 'off'),
        s.status === 'on' ? s.tools.length + ' tools' : s.status === 'connecting' ? 'connecting' : s.status === 'error' ? 'error' : 'offline');
      foot.appendChild(pill);
      var act = C.el('div');
      act.style.display = 'flex';
      act.style.gap = '5px';
      var btn = C.el('button', 'chip', s.status === 'on' ? 'Reconnect' : 'Connect');
      btn.onclick = async function () {
        btn.textContent = 'Connecting…';
        try {
          var n = await C.Tools.connect(s);
          C.toast(n + ' tools from ' + s.name);
        } catch (e) {
          C.toast('Could not connect');
        }
        renderConnectors();
        updateChip();
      };
      var rm = C.el('button', 'chip', 'Remove');
      rm.onclick = function () {
        S.mcp = S.mcp.filter(function (x) { return x !== s; });
        C.persist();
        renderConnectors();
        updateChip();
      };
      act.appendChild(btn);
      act.appendChild(rm);
      foot.appendChild(act);
      card.appendChild(foot);
      ml.appendChild(card);
    });
    var mc = $('#mcpCount');
    if (mc) mc.textContent = S.mcp.length ? ' (' + C.Tools.mcpTools().length + ' tools live)' : '';
  }

  function addMcp() {
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Add an MCP server'));
    sheet.appendChild(C.el('p', 'sd',
      'A remote MCP server over https. Classic asks it which tools it has and offers them to the model. Many servers need a token, so put it in the header.'));
    sheet.appendChild(C.el('label', 'fl', 'Name'));
    var name = C.el('input'); name.placeholder = 'Linear, Notion, my own server';
    sheet.appendChild(name);
    sheet.appendChild(C.el('label', 'fl', 'Server address'));
    var url = C.el('input'); url.placeholder = 'https://mcp.example.com/mcp'; url.inputMode = 'url';
    sheet.appendChild(url);
    sheet.appendChild(C.el('label', 'fl', 'Auth header (optional)'));
    var hk = C.el('input'); hk.placeholder = 'Authorization';
    var hv = C.el('input'); hv.placeholder = 'Bearer …'; hv.type = 'password';
    sheet.appendChild(hk); sheet.appendChild(hv);
    sheet.appendChild(C.el('p', 'mini', 'Nothing goes through a proxy. Calls travel from this browser straight to your server, with your header.'));
    var row = C.el('div', 'sact');
    var add = C.el('button', 'btn', 'Add and connect');
    add.onclick = async function () {
      var u = url.value.trim();
      if (!/^https:\/\//i.test(u)) { C.toast('https addresses only'); return; }
      var headers = {};
      if (hk.value.trim()) headers[hk.value.trim()] = hv.value.trim();
      var srv = { id: C.uid('m'), name: name.value.trim() || 'MCP server', url: u, headers: headers, status: 'off', tools: [], _rid: 0 };
      S.mcp.push(srv);
      C.persist();
      closeSheet();
      renderConnectors();
      add.textContent = 'Connecting…';
      try {
        var n = await C.Tools.connect(srv);
        C.toast(n + ' tools from ' + srv.name);
      } catch (e) {
        C.toast('Could not connect — the card explains why');
      }
      renderConnectors();
      updateChip();
    };
    var cancel = C.el('button', 'btn ghost', 'Cancel');
    cancel.onclick = closeSheet;
    row.appendChild(add); row.appendChild(cancel);
    sheet.appendChild(row);
    name.focus();
  }

  /* ============================================================
     memory view
     ============================================================ */
  var memEditing = '';

  function editMemoryRow(list, i, value) {
    var row = C.el('div', 'row mem-edit-row');
    var input = C.el('input');
    input.value = value;
    input.className = 'mem-edit';
    var save = C.el('button', 'btn sm', 'Save');
    save.type = 'button';
    save.onclick = function () {
      var v = input.value.trim();
      if (!v) return;
      C.state[list][i] = v;
      memEditing = '';
      C.persist();
      renderMemory();
      C.toast('Saved');
    };
    var cancel = C.el('button', 'btn ghost sm', 'Cancel');
    cancel.type = 'button';
    cancel.onclick = function () { memEditing = ''; renderMemory(); };
    row.appendChild(input);
    row.appendChild(save);
    row.appendChild(cancel);
    return row;
  }

  function memoryRowActions(list, i) {
    var wrap = C.el('div', 'mem-acts');
    var edit = C.el('button', 'btn ghost sm', 'Edit');
    edit.type = 'button';
    edit.onclick = function () { memEditing = list + ':' + i; renderMemory(); };
    var del = C.el('button', 'iconbtn xs');
    del.innerHTML = C.iconHTML('x');
    del.title = 'Delete';
    del.setAttribute('aria-label', 'Delete this line');
    del.onclick = function () { C.state[list].splice(i, 1); memEditing = ''; C.persist(); renderMemory(); };
    wrap.appendChild(edit);
    wrap.appendChild(del);
    return wrap;
  }

  function exportMemory() {
    try {
      var payload = {
        app: 'Classic',
        kind: 'memory',
        version: 1,
        exportedAt: new Date().toISOString(),
        mem: (S.mem || []).slice(),
        lessons: (S.lessons || []).slice(),
        instr: String(S.instr || '')
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'classic-memory-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      C.toast('Your memory file is saved.');
    } catch (e) { C.toast('That memory file did not save.'); }
  }

  function importMemory(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        var strings = function (v) {
          if (v == null) return [];
          if (!Array.isArray(v)) return null;
          return v.filter(function (x) { return typeof x === 'string'; }).map(function (x) { return x.trim(); }).filter(Boolean);
        };
        var mem = strings(data.mem !== undefined ? data.mem : data.memories);
        var lessons = strings(data.lessons);
        if (mem === null || lessons === null) throw new Error('This file is not a Classic memory file.');
        if (!window.confirm('Swap the memory in this browser for this file? ' + mem.length + ' notes and ' + lessons.length + ' rules.')) return;
        S.mem = mem;
        S.lessons = lessons;
        S.instr = typeof data.instr === 'string' ? data.instr : '';
        memEditing = '';
        C.persist();
        renderMemory();
        C.toast('Memory loaded from the file.');
      } catch (e) {
        C.toast('The file could not load: ' + ((e && e.message) || 'unknown reason'));
      }
    };
    reader.readAsText(file);
  }

  function renderMemory() {
    var host = $('#memBody');
    host.textContent = '';
    var stats = $('#memStats');
    if (stats) stats.textContent = S.mem.length + ' notes · ' + S.lessons.length + ' rules · ' +
      (S.turns.length ? S.turns.length + ' turns in this chat' : 'nothing said yet');

    var brainStatus = C.el('div', 'note',
      'ONE SHARED MEMORY · The model you picked, the specialists you set and the model council all read the same notes, rules, standing instructions and recent chat context. Each model still answers on its own: Classic shares the context, not the models themselves. Keys saved in Settings are never read into this context, and common key patterns in recent text are blanked out.');
    brainStatus.style.marginBottom = '12px';
    host.appendChild(brainStatus);

    var memFile = document.createElement('input');
    memFile.type = 'file';
    memFile.accept = '.json,application/json';
    memFile.className = 'hide';
    memFile.onchange = function () {
      var f = memFile.files && memFile.files[0];
      memFile.value = '';
      if (f) importMemory(f);
    };
    var memTools = C.el('div', 'mem-tools');
    var memExport = C.el('button', 'btn sm', 'Save memory to a file');
    memExport.type = 'button';
    memExport.onclick = exportMemory;
    var memImport = C.el('button', 'btn ghost sm', 'Load memory from a file');
    memImport.type = 'button';
    memImport.onclick = function () { memFile.click(); };
    memTools.appendChild(memExport);
    memTools.appendChild(memImport);
    host.appendChild(memTools);
    host.appendChild(memFile);
    host.appendChild(C.el('p', 'lm-foot', 'Memory lives in this browser. A model sees it only inside the prompt you send. Saving writes a JSON file; loading swaps this browser\'s memory for that file.'));

    host.appendChild(C.el('div', 'sectlabel mono', 'WHAT CLASSIC KEEPS'));
    if (!S.mem.length) host.appendChild(C.el('div', 'note', 'Nothing yet. Say something worth keeping and Classic holds on to it.'));
    S.mem.forEach(function (m, i) {
      if (memEditing === 'mem:' + i) { host.appendChild(editMemoryRow('mem', i, m)); return; }
      var row = C.el('div', 'row mem-row');
      row.appendChild(C.el('span', 'rt', m));
      row.appendChild(memoryRowActions('mem', i));
      host.appendChild(row);
    });

    var addRow = C.el('div');
    addRow.style.display = 'flex';
    addRow.style.gap = '6px';
    addRow.style.margin = '10px 0 0';
    var inp = C.el('input');
    inp.placeholder = 'Add a note for Classic';
    inp.setAttribute('aria-label', 'Add a note for Classic');
    inp.style.fontSize = '14px';
    var add = C.el('button', 'btn sm', 'Add');
    add.onclick = function () {
      var v = inp.value.trim();
      if (!v) return;
      S.mem.push(v);
      S.mem = S.mem.slice(-60);
      C.persist(); renderMemory();
    };
    addRow.appendChild(inp); addRow.appendChild(add);
    host.appendChild(addRow);

    host.appendChild(C.el('div', 'sectlabel mono', 'RULES CLASSIC LEARNT'));
    if (!S.lessons.length) host.appendChild(C.el('div', 'note', 'A thumbs up or down on a reply teaches a rule. A tool that fails teaches one too.'));
    S.lessons.forEach(function (m, i) {
      if (memEditing === 'lessons:' + i) { host.appendChild(editMemoryRow('lessons', i, m)); return; }
      var row = C.el('div', 'row mem-row');
      row.appendChild(C.el('span', 'rt', m));
      row.appendChild(memoryRowActions('lessons', i));
      host.appendChild(row);
    });

    var addLessonRow = C.el('div');
    addLessonRow.style.display = 'flex';
    addLessonRow.style.gap = '6px';
    addLessonRow.style.margin = '10px 0 0';
    var lessonInp = C.el('input');
    lessonInp.placeholder = 'Add a rule to follow';
    lessonInp.setAttribute('aria-label', 'Add a rule Classic should follow');
    lessonInp.style.fontSize = '14px';
    var addLesson = C.el('button', 'btn sm', 'Add');
    addLesson.type = 'button';
    addLesson.onclick = function () {
      var v = lessonInp.value.trim();
      if (!v) return;
      S.lessons.push(v);
      S.lessons = S.lessons.slice(-40);
      C.persist(); renderMemory();
    };
    addLessonRow.appendChild(lessonInp);
    addLessonRow.appendChild(addLesson);
    host.appendChild(addLessonRow);

    host.appendChild(C.el('div', 'sectlabel mono', 'HOW TO WORK WITH ME'));
    var ta = C.el('textarea');
    ta.value = S.instr;
    ta.placeholder = 'Say how Classic should work with you. Put anything you keep repeating here.';
    ta.setAttribute('aria-label', 'Standing instructions');
    host.appendChild(ta);
    var saveRow = C.el('div');
    saveRow.style.display = 'flex';
    saveRow.style.gap = '6px';
    saveRow.style.marginTop = '8px';
    var save = C.el('button', 'btn sm ghost', 'Keep these instructions');
    save.onclick = function () { S.instr = ta.value; C.persist(); C.toast('Instructions kept'); };
    saveRow.appendChild(save);
    var clear = C.el('button', 'btn sm ghost', 'Empty this chat');
    clear.onclick = function () {
      S.turns = [];
      C.persist();
      renderThread();
      showView('chat');
      C.toast('This chat is empty again');
    };
    saveRow.appendChild(clear);
    host.appendChild(saveRow);
  }

  async function evolve() {
    if (!S.turns.length) { C.toast('Say something to Classic first'); return; }
    C.toast('Working on it…');
    try {
      var transcript = S.turns.slice(-24).map(function (t) {
        if (t.role === 'user') return 'USER: ' + un(t.text).slice(0, 400);
        if (t.role === 'assistant') return 'CLASSIC: ' + un(t.text).slice(0, 500);
        return '';
      }).filter(Boolean).join('\n');
      var res = await C.Providers.run({
        system: 'You rewrite an assistant\'s standing instructions from a transcript. Second person, concrete, under 120 words. Output only the instructions.',
        turns: [{
          role: 'user',
          text: 'Current instructions: ' + (S.instr || '(none)') +
            '\nLessons: ' + S.lessons.join('; ') +
            '\nMemory: ' + S.mem.join('; ') +
            '\n\nTranscript:\n' + transcript +
            '\n\nRewrite the instructions so Classic serves this user better.'
        }],
        tools: [], onText: null
      });
      S.instr = un(res.text).trim();
      C.persist();
      renderMemory();
      C.toast('Instructions refined');
    } catch (e) {
      C.toast('Could not refine: ' + (e.message || 'error'));
    }
  }

  /* ============================================================
     sheets + palette
     ============================================================ */
  function openSheet() {
    var m = $('#modal');
    var body = $('#modalBody');
    body.textContent = '';
    body.classList.remove('share-open');
    m.classList.remove('share-only');
    var x = C.el('button', 'sheet-x');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = C.iconHTML('x');
    x.onclick = closeSheet;
    body.appendChild(x);
    m.classList.remove('hide');
    m.onclick = function (e) { if (e.target === m) closeSheet(); };
    return body;
  }
  function closeSheet() {
    var m = $('#modal');
    if (!m) return;
    m.classList.add('hide');
    m.classList.remove('share-only');
    var body = $('#modalBody');
    if (body) body.classList.remove('share-open');
  }

  var ACTIONS = [
    { id: 'build', group: 'Studio', ic: 'code', label: 'Open Studio', run: function () { showView('build'); } },
    { id: 'conn', group: 'Studio', ic: 'plug', label: 'Tools you link', run: function () { showView('conn'); } },
    { id: 'mem', group: 'Studio', ic: 'brain', label: 'What Classic keeps', run: function () { showView('mem'); } },
    { id: 'settings', group: 'Go', ic: 'gear', label: 'Settings', run: function () { if (C.Settings) C.Settings.open('general'); else showView('settings'); } },
    { id: 'new', group: 'Studio', ic: 'plus', label: 'New project', run: function () { showView('build'); newProject(); } },
    { id: 'zip', group: 'Studio', ic: 'download', label: 'Save the workspace as a zip', run: function () { C.Workspace.download(); } },
    { id: 'clear', group: 'Chat', ic: 'trash', label: 'Empty this chat', run: function () { S.turns = []; C.persist(); renderThread(); showView('chat'); } },
    { id: 'key', group: 'Go', ic: 'key', label: 'Change the API key', run: function () { if (C.Settings) C.Settings.open('ai'); else settings(); } },
    { id: 'theme', group: 'Look', ic: 'palette', label: 'Change the colours', run: function () { if (C.Settings) C.Settings.open('appearance'); else themePicker(); } },
    { id: 'lightdark', group: 'Look', ic: 'palette', label: 'Swap light and dark', run: function () { C.toggleLightDark(); } },
    { id: 'focus', group: 'Chat', ic: 'grid', label: 'Focus mode', run: function () { focusMode(); } },
    { id: 'sound', group: 'Look', ic: 'volume', label: 'Sound', hint: 'toggle', run: function () { var on = C.Sound.toggle(); C.toast(on ? 'Sound is on' : 'Sound is off'); } },
    { id: 'newchat', group: 'Chat', ic: 'plus', label: 'Start a new chat', run: function () { if (C.Shell) C.Shell.newThread(''); } },
    { id: 'automations', group: 'Studio', ic: 'bolt', label: 'Things that run on their own', run: function () { if (C.Automations) C.Automations.open(); } },
    { id: 'arena', group: 'AI', ic: 'brain', label: 'Model duel', run: function () { if (C.Arena) C.Arena.open(); else C.toast('The duel did not open.'); } },
    { id: 'schedules', group: 'Studio', ic: 'refresh', label: 'Scheduled runs', run: function () { if (C.Schedules) C.Schedules.open(); else C.toast('Scheduled runs did not open.'); } },
    { id: 'remind', group: 'Chat', ic: 'bolt', label: 'Remind me…', run: function () { if (C.Reminders) C.Reminders.open({ focus: true }); else C.toast('Timed notes did not open.'); } },
    { id: 'reminders', group: 'Studio', ic: 'bell', label: 'Timed notes', run: function () { if (C.Reminders) C.Reminders.open(); else C.toast('Timed notes did not open.'); } },
    { id: 'demo', group: 'Chat', ic: 'spark', label: 'Try a hosted answer', run: function () { if (C.Demo) C.Demo.open(); else C.toast('The hosted answer did not open.'); } },
    { id: 'skills', group: 'Studio', ic: 'grid', label: 'Ready skills', run: function () { if (C.Skills) C.Skills.open(); else C.toast('Skills did not open.'); } },
    { id: 'rooms', group: 'Studio', ic: 'globe', label: 'Rooms', run: function () { if (C.Rooms) C.Rooms.open(); else C.toast('Rooms did not open.'); } },
    { id: 'recap', group: 'Studio', ic: 'file', label: 'Your week', run: function () { if (C.Recap) C.Recap.open(); else C.toast('Your week did not open.'); } },
    { id: 'charts', group: 'Studio', ic: 'grid', label: 'Numbers so far', run: function () { if (C.Charts) C.Charts.open(); else C.toast('The numbers did not open.'); } },
    { id: 'resetPanels', group: 'Studio', ic: 'refresh', label: 'Reset the panel layout', run: function () { if (C.Panels) C.Panels.reset(); else C.toast('The panel layout did not open.'); } },
    { id: 'tour', group: 'Help', ic: 'spark', label: 'Take the short tour', run: function () { if (C.Tour) C.Tour.start(); else C.toast('The tour did not start.'); } }
  ];

  function openCategories() {
    var items = [
      { icon: 'grid', title: 'Home', detail: 'Where you left off, plus recent chats and projects', run: function () { if (C.Shell) C.Shell.goHome(); } },
      { icon: 'chat', title: 'Every chat', detail: 'Find and reopen a conversation', run: function () { if (C.Shell) C.Shell.openThreads(); } },
      { icon: 'folder', title: 'Projects', detail: 'Chats put together by project', run: function () { if (C.Shell) C.Shell.openProjects(); } },
      { icon: 'plus', title: 'New chat', detail: 'Begin with a clean page', run: function () { if (C.Shell) C.Shell.newThread(''); } },
      { icon: 'code', title: 'Studio', detail: 'Files and the live preview', run: function () { showView('build'); } },
      { icon: 'plug', title: 'Linked tools', detail: 'Tools and MCP servers you added', run: function () { showView('conn'); } },
      { icon: 'list', title: 'Guides', detail: 'Connect a model, step by step', run: function () { showView('guide'); } },
      { icon: 'brain', title: 'What Classic keeps', detail: 'Your notes and the rules it learnt', run: function () { showView('mem'); } },
      { icon: 'gear', title: 'Settings', detail: 'Models, look and how the app behaves', run: function () { if (C.Settings) C.Settings.open('general'); else showView('settings'); } },
      { icon: 'search', title: 'Find a command', detail: 'Jump straight to an action', run: function () { openPal(); } }
    ];
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Places to go'));
    sheet.appendChild(C.el('p', 'sd', 'Every room in Classic, on one page.'));
    var input = C.el('input', 'category-search');
    input.type = 'search';
    input.placeholder = 'Search places…';
    sheet.appendChild(input);
    var list = C.el('div', 'category-list');
    sheet.appendChild(list);
    function paint(query) {
      list.textContent = '';
      var q = String(query || '').toLowerCase().trim();
      items.filter(function (item) {
        return !q || (item.title + ' ' + item.detail).toLowerCase().indexOf(q) >= 0;
      }).forEach(function (item) {
        var row = C.el('button', 'category-row');
        row.type = 'button';
        row.appendChild(C.icon(item.icon));
        var copy = C.el('span', 'category-copy');
        copy.appendChild(C.el('b', null, item.title));
        copy.appendChild(C.el('small', null, item.detail));
        row.appendChild(copy);
        row.appendChild(C.el('span', 'category-arrow', '›'));
        row.onclick = function () { closeSheet(); item.run(); };
        list.appendChild(row);
      });
      if (!list.children.length) list.appendChild(C.el('p', 'mini', 'Nothing here fits that word.'));
    }
    input.oninput = function () { paint(input.value); };
    paint('');
  }

  var palState = { items: [], index: 0 };

  function palRecent() {
    var ids = C.load('palRecent', []);
    return Array.isArray(ids) ? ids : [];
  }
  function rememberPal(id) {
    var ids = palRecent().filter(function (x) { return x !== id; });
    ids.unshift(id);
    C.save('palRecent', ids.slice(0, 5));
  }
  function fuzzyScore(text, q) {
    text = String(text || '').toLowerCase();
    q = String(q || '').toLowerCase();
    if (!q) return 1;
    var ti = 0, score = 0, streak = 0;
    for (var qi = 0; qi < q.length; qi++) {
      var found = text.indexOf(q.charAt(qi), ti);
      if (found < 0) return -1;
      if (found === ti) { streak++; score += 3 + streak; }
      else { streak = 0; score += 1; }
      ti = found + 1;
    }
    return score - text.length * 0.01;
  }
  function palGroups(q) {
    var groups = [];
    function push(title, items) { if (items.length) groups.push({ title: title, items: items }); }
    if (!q) {
      var recent = palRecent().map(function (id) {
        return ACTIONS.filter(function (a) { return a.id === id; })[0];
      }).filter(Boolean);
      push('Recent', recent);
    }
    ['Go', 'Chat', 'Studio', 'AI', 'Look', 'Help'].forEach(function (group) {
      var items = ACTIONS.filter(function (a) { return (a.group || 'Go') === group; })
        .map(function (a) { return { a: a, score: fuzzyScore(a.label, q) }; })
        .filter(function (x) { return x.score >= 0; })
        .sort(function (x, y) { return y.score - x.score; })
        .map(function (x) { return x.a; });
      push(group, items);
    });
    return groups;
  }
  function selectPal(i) {
    if (!palState.items.length) return;
    palState.index = Math.max(0, Math.min(palState.items.length - 1, i));
    var rows = $$('#palList .palitem[data-idx]');
    rows.forEach(function (row) {
      var on = Number(row.dataset.idx) === palState.index;
      row.classList.toggle('sel', on);
      row.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var active = rows[palState.index];
    if (active) {
      $('#palIn').setAttribute('aria-activedescendant', active.id);
      try { active.scrollIntoView({ block: 'nearest' }); } catch (e) { }
    }
  }
  function runPal(i) {
    var a = palState.items[typeof i === 'number' ? i : palState.index];
    if (!a) return;
    rememberPal(a.id);
    closePal();
    a.run();
  }
  function openPal() {
    $('#pal').classList.remove('hide');
    var inp = $('#palIn');
    inp.value = '';
    inp.setAttribute('role', 'combobox');
    inp.setAttribute('aria-expanded', 'true');
    inp.setAttribute('aria-controls', 'palList');
    paintPal('');
    setTimeout(function () { inp.focus(); }, 30);
  }
  function closePal() {
    $('#pal').classList.add('hide');
    var inp = $('#palIn');
    if (inp) inp.setAttribute('aria-expanded', 'false');
  }

  function paintPal(q) {
    var host = $('#palList');
    host.textContent = '';
    host.setAttribute('role', 'listbox');
    palState.items = [];
    palState.index = 0;
    palGroups(String(q || '').trim()).forEach(function (group) {
      host.appendChild(C.el('div', 'palgroup', group.title));
      group.items.forEach(function (a) {
        var idx = palState.items.length;
        var row = C.el('div', 'palitem');
        row.id = 'palitem-' + idx;
        row.dataset.idx = String(idx);
        row.setAttribute('role', 'option');
        row.appendChild(C.icon(a.ic));
        row.appendChild(document.createTextNode(a.label));
        row.appendChild(C.el('span', 'k', a.hint || '↵'));
        row.onmouseenter = function () { selectPal(idx); };
        row.onclick = function () { runPal(idx); };
        host.appendChild(row);
        palState.items.push(a);
      });
    });
    if (!palState.items.length) {
      host.appendChild(C.el('div', 'palitem', 'Nothing here. Try “theme”, “focus” or “settings”.'));
    }
    selectPal(0);
  }

  /* ============================================================
     settings
     ============================================================ */
  function settings() {
    var sheet = openSheet();
    sheet.appendChild(C.el('h3', null, 'Link a model'));
    sheet.appendChild(C.el('p', 'sd', 'Pick a provider, then paste its API key. The key stays in this browser and goes only to that provider.'));

    var providerLabel = C.el('label', 'fl', 'Provider');
    sheet.appendChild(providerLabel);
    var provider = C.el('select');
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom') return;
      var p0 = C.PROVIDERS[k];
      var option = C.el('option', null, p0.label);
      option.value = k;
      if (k === S.cfg.provider) option.selected = true;
      provider.appendChild(option);
    });
    sheet.appendChild(provider);
    provider.onchange = function () {
      S.cfg.provider = provider.value;
      S.cfg.model = C.defaultModel(provider.value);
      S.cfg.base = '';
      C.persist();
      closeSheet();
      settings();
      renderModelBar();
      updateChip();
    };

    var p = C.PROVIDERS[S.cfg.provider] || C.PROVIDERS.google;
    var keyLabel = C.el('label', 'fl', p.oauth ? 'Public app key' : 'API key');
    sheet.appendChild(keyLabel);
    var key = C.el('input');
    key.type = 'password';
    key.autocomplete = 'off';
    key.spellcheck = false;
    key.value = p.oauth ? (S.cfg.pollinationsAppKey || '') : (C.keyFor(S.cfg) || '');
    key.placeholder = p.oauth ? 'pk_…' : (p.keyless ? 'No key needed here' : (p.hint || 'Paste the API key'));
    key.disabled = !!p.keyless;
    sheet.appendChild(key);

    var keyHelp = C.el('p', 'mini', p.oauth
      ? 'This is a public app key, not a private key.'
      : p.keyless ? 'Nothing to paste here. This provider needs no key.' : 'The key stays on this device. Check the provider’s prices and limits before you use a paid model.');
    sheet.appendChild(keyHelp);
    if (p.keys) {
      var keyLink = C.el('a', 'setup-key-link', 'Get a key: ' + p.label);
      keyLink.href = p.keys;
      keyLink.target = '_blank';
      keyLink.rel = 'noopener noreferrer';
      sheet.appendChild(keyLink);
    }

    var modelLabel = C.el('label', 'fl', 'Model');
    sheet.appendChild(modelLabel);
    var model = C.el('select');
    var modelSeen = {};
    (p.models || []).forEach(function (m) {
      modelSeen[m.id] = true;
      var option = C.el('option', null, m.name + (m.free ? ' · free tier' : ' · paid key') + (m.tools ? ' · tools' : ''));
      option.value = m.id;
      if (m.id === S.cfg.model) option.selected = true;
      model.appendChild(option);
    });
    (((S.cfg.lists || {})[S.cfg.provider]) || []).forEach(function (id) {
      if (modelSeen[id]) return;
      var details = (((S.cfg.modelDetails || {})[S.cfg.provider]) || {})[id] || {};
      var option = C.el('option', null, (details.name || id) + (details.free ? ' · Free' : '') + (details.tools ? ' · tools' : ''));
      option.value = id;
      if (id === S.cfg.model) option.selected = true;
      model.appendChild(option);
    });
    if (!modelSeen[S.cfg.model] && !(((S.cfg.lists || {})[S.cfg.provider]) || []).includes(S.cfg.model)) {
      var current = C.el('option', null, S.cfg.model);
      current.value = S.cfg.model;
      current.selected = true;
      model.appendChild(current);
    }
    sheet.appendChild(model);

    var advanced = C.el('details', 'setup-advanced');
    var summary = C.el('summary', null, 'More options');
    advanced.appendChild(summary);
    var nameLabel = C.el('label', 'fl', 'Your name (optional)');
    var nameInput = C.el('input');
    nameInput.value = S.cfg.name || '';
    nameInput.placeholder = 'Used in the welcome line';
    nameInput.maxLength = 32;
    advanced.appendChild(nameLabel);
    advanced.appendChild(nameInput);

    var customLabel = C.el('label', 'fl', 'Model ID (optional)');
    var customModel = C.el('input');
    customModel.value = '';
    customModel.placeholder = 'Leave it empty to keep the model above';
    advanced.appendChild(customLabel);
    advanced.appendChild(customModel);

    var baseLabel = C.el('label', 'fl', 'API address (optional)');
    var base = C.el('input');
    base.value = S.cfg.base || '';
    base.placeholder = p.base || 'https://provider.example/v1';
    advanced.appendChild(baseLabel);
    advanced.appendChild(base);

    var loadModels = C.el('button', 'btn ghost sm setup-load-models', 'List the models this key can use');
    loadModels.type = 'button';
    loadModels.onclick = async function () {
      var apiKey = key.value.trim();
      if (!apiKey) { C.toast('Add the key first'); key.focus(); return; }
      loadModels.disabled = true;
      loadModels.textContent = 'Loading…';
      try {
        var ids = [];
        var names = {};
        if (S.cfg.provider === 'google') {
          var response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
            headers: { 'x-goog-api-key': apiKey, accept: 'application/json' },
            cache: 'no-store'
          });
          if (!response.ok) throw new Error('Google returned HTTP ' + response.status);
          var catalog = await response.json();
          (catalog.models || []).forEach(function (item) {
            var methods = item.supportedGenerationMethods || [];
            if (methods.indexOf('generateContent') < 0) return;
            var id = String(item.name || '').replace(/^models\//, '');
            if (!id) return;
            ids.push(id);
            names[id] = { name: item.displayName || id, note: item.description || '' };
          });
        } else {
          var endpoint = (base.value.trim() || p.base || '').replace(/\/+$/, '');
          if (!endpoint) throw new Error('This provider needs an API address.');
          var headers = { accept: 'application/json' };
          if (apiKey) headers.authorization = 'Bearer ' + apiKey;
          var response2 = await fetch(endpoint + '/models', { headers: headers, cache: 'no-store' });
          if (!response2.ok) throw new Error('Provider returned HTTP ' + response2.status);
          var catalog2 = await response2.json();
          (catalog2.data || catalog2.models || []).forEach(function (item) {
            var id = item.id || item.name;
            if (id) { ids.push(id); names[id] = { name: item.name || id }; }
          });
        }
        if (!ids.length) throw new Error('No chat models came back.');
        S.cfg.lists = S.cfg.lists || {};
        S.cfg.modelDetails = S.cfg.modelDetails || {};
        S.cfg.lists[S.cfg.provider] = ids;
        S.cfg.modelDetails[S.cfg.provider] = names;
        C.persist();
        closeSheet();
        settings();
        C.toast(ids.length + ' models added to the list');
      } catch (error) {
        C.toast('The model list did not load: ' + (error.message || 'unknown reason'));
      } finally {
        loadModels.disabled = false;
        loadModels.textContent = 'List the models this key can use';
      }
    };
    advanced.appendChild(loadModels);

    var searchLabel = C.el('label', 'fl', 'Search provider');
    var searchProvider = C.el('select');
    [['', 'Free built-in search'], ['firecrawl', 'Firecrawl Search'], ['tavily', 'Tavily'], ['brave', 'Brave Search']].forEach(function (item) {
      var option = C.el('option', null, item[1]);
      option.value = item[0];
      if ((S.search.provider || '') === item[0]) option.selected = true;
      searchProvider.appendChild(option);
    });
    var searchKey = C.el('input');
    searchKey.type = 'password';
    searchKey.autocomplete = 'off';
    searchKey.value = S.search.key || '';
    searchKey.placeholder = S.search.provider === 'firecrawl' ? 'Optional Firecrawl API key' : 'Provider API key';
    var firecrawlNote = 'Firecrawl offers limited keyless access; add your own API key for your account limits and higher usage. Keys stay in this browser.';
    var searchNote = C.el('p', 'mini', S.search.provider === 'firecrawl' ? firecrawlNote : 'Search keys are saved only in this browser. Check your provider’s pricing and limits.');
    searchProvider.onchange = function () {
      searchNote.textContent = searchProvider.value === 'firecrawl' ? firecrawlNote : 'Search keys are saved only in this browser. Check your provider’s pricing and limits.';
      searchKey.placeholder = searchProvider.value === 'firecrawl' ? 'Optional Firecrawl API key' : 'Provider API key';
    };
    advanced.appendChild(searchLabel);
    advanced.appendChild(searchProvider);
    advanced.appendChild(searchKey);
    advanced.appendChild(searchNote);

    var voiceRow = C.el('div', 'switch');
    voiceRow.appendChild(C.el('span', null, 'Read replies aloud'));
    var voiceToggle = C.el('div', 'toggle' + (S.speak ? ' on' : ''));
    voiceToggle.onclick = function () {
      S.speak = !S.speak;
      S.cfg.speak = S.speak;
      voiceToggle.classList.toggle('on', S.speak);
      C.persist();
      if (!S.speak && window.speechSynthesis) speechSynthesis.cancel();
    };
    voiceRow.appendChild(voiceToggle);
    advanced.appendChild(voiceRow);

    var backup = C.el('button', 'btn ghost sm', 'Save a backup');
    backup.type = 'button';
    backup.onclick = function () {
      var blob = new Blob([JSON.stringify({
        cfg: S.cfg, turns: S.turns, files: S.files, mem: S.mem,
        lessons: S.lessons, instr: S.instr, mcp: S.mcp
      }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'classic-backup.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1200);
    };
    advanced.appendChild(backup);

    var githubBox = C.el('div', 'setup-github-box');
    githubBox.appendChild(C.el('label', 'fl', 'Send code to GitHub'));
    var githubStatus = C.el('p', 'mini', 'Link GitHub so Classic can read your repositories and open pull requests on new branches. It never writes to main on its own.');
    githubBox.appendChild(githubStatus);
    var githubButton = C.el('button', 'btn ghost sm', 'Link GitHub');
    githubButton.type = 'button';
    githubButton.onclick = async function () {
      if (!window.GH) { C.toast('The GitHub link did not load. Reload the page and try again.'); return; }
      if (location.hostname === 'sleepy-classic.github.io') {
        C.toast('Opening the secure GitHub link in the Classic web app.');
        GH.login();
        return;
      }
      try {
        var connected = await GH.status();
        if (connected) {
          await GH.logout();
          githubStatus.textContent = 'GitHub is no longer linked.';
          githubButton.textContent = 'Link GitHub';
          C.toast('GitHub not linked');
        } else {
          GH.login();
        }
      } catch (error) {
        C.toast('The GitHub link failed: ' + (error.message || 'unknown error'));
      }
    };
    githubBox.appendChild(githubButton);
    if (location.hostname === 'sleepy-classic.github.io') {
      githubStatus.textContent = 'Linking needs the Classic web app, where the sign-in stays secure. The iPhone Home Screen app opens it when you tap Connect.';
      githubButton.textContent = 'Continue in the web app';
    } else if (window.GH) {
      GH.status().then(function (connected) {
        githubStatus.textContent = connected
          ? 'Linked as ' + (GH.user.login || 'a GitHub user') + '. Classic can prepare pull requests for you to review.'
          : 'Not linked. The GitHub token stays in an encrypted cookie the page cannot read.';
        githubButton.textContent = connected ? 'Unlink GitHub' : 'Link GitHub';
      }).catch(function () {});
    }
    advanced.appendChild(githubBox);
    sheet.appendChild(advanced);

    var actions = C.el('div', 'sact');
    var save = C.el('button', 'btn', 'Keep the connection');
    save.type = 'button';
    save.onclick = function () {
      if (p.oauth) S.cfg.pollinationsAppKey = key.value.trim();
      else if (!p.keyless) C.setKey(S.cfg, S.cfg.provider, key.value.trim());
      S.cfg.name = nameInput.value.trim();
      S.cfg.model = customModel.value.trim() || model.value;
      if (!p.oauth) S.cfg.base = base.value.trim();
      S.search = { provider: searchProvider.value, key: searchKey.value.trim() };
      C.save('search', S.search);
      C.persist();
      closeSheet();
      renderModelBar();
      updateChip();
      C.toast('Connection kept');
    };
    actions.appendChild(save);

    if (p.oauth) {
      var connect = C.el('button', 'btn ghost', C.Pollinations.connected() ? 'Link the account again' : 'Link the account');
      connect.type = 'button';
      connect.onclick = async function () {
        var appKey = key.value.trim();
        if (!/^pk_[A-Za-z0-9_-]+$/.test(appKey)) { C.toast('Add a valid public app key first'); key.focus(); return; }
        S.cfg.pollinationsAppKey = appKey;
        C.persist();
        connect.disabled = true;
        connect.textContent = 'Opening the sign-in…';
        try { await C.Pollinations.authorize(); }
        catch (error) { connect.disabled = false; connect.textContent = 'Link the account'; C.toast(error.message || 'The sign-in did not start'); }
      };
      actions.appendChild(connect);
    }
    sheet.appendChild(actions);
  }

  /* ============================================================
     model chip + status
     ============================================================ */
  function updateChip() {
    var chip = $('#modelChip');
    var provider = C.PROVIDERS[S.cfg.provider] || {};
    if (chip) {
      var free = C.isFree(S.cfg);
      chip.textContent = C.modelName(S.cfg);
      chip.classList.toggle('free', free);
      chip.title = provider.label + ' · ' + S.cfg.model +
        (provider.oauth ? ' · billed to your account' : free ? ' · free' : ' · paid, billed by the provider');
    }
    var sub = $('#tbSub');
    if (sub) {
      var ready = !!C.keyFor(S.cfg) || C.keyless(S.cfg);
      sub.textContent = ready
        ? (provider.oauth ? 'connected · ' : C.isFree(S.cfg) ? 'free · ' : 'paid · ') +
          C.Tools.count() + ' tools · ' +
          S.mcp.filter(function (s) { return s.status === 'on'; }).length + ' connectors · ready'
        : provider.oauth ? 'link Pollinations in Settings' : 'no key yet · open Settings';
    }
  }

  // Called after cloud state is restored; repaint views without a full-page reload.
  C.onCloudDataLoaded = function () {
    renderThread();
    renderModes();
    renderModelBar();
    renderFiles();
    refreshPreview();
    updateChip();
    if (C.Shell && C.Shell.isHome()) C.Shell.renderHome($('#homeDashboard'));
  };

  C.onAccountProfileLoaded = function () {
    if (C.Shell && C.Shell.isHome()) C.Shell.renderHome($('#homeDashboard'));
    updateChip();
  };

  // Built-in tools call this after updating the persisted live model catalog.
  C.onModelsChanged = function () {
    renderModelBar();
    updateChip();
  };

  /* ============================================================
     onboarding
     ============================================================ */
  var onProvider = 'google';

  function selectedProviderReady() {
    var provider = C.PROVIDERS[S.cfg.provider] || {};
    if (provider.keyless) return true;
    if (provider.oauth) return !!(C.Pollinations && C.Pollinations.connected());
    return !!C.keyFor(S.cfg);
  }

  function showModelSetup(force) {
    var panel = $('#onboard');
    if (!panel) return;
    if (C.Auth && !C.Auth.current()) {
      panel.classList.add('hide');
      return;
    }
    if (selectedProviderReady()) {
      panel.classList.add('hide');
      return;
    }
    var user = C.Auth && C.Auth.current();
    var dismissedFor = S.cfg.setupDismissedFor || '';
    if (!force && user && dismissedFor === user.id) {
      panel.classList.add('hide');
      return;
    }
    paintOnboard();
    panel.classList.remove('hide');
  }

  C.onAuthReady = function (account) {
    if (account) {
      showModelSetup(false);
      renderThread();
      updateChip();
    } else {
      $('#onboard').classList.add('hide');
    }
  };

  function paintOnboard() {
    var select = $('#onProviderSelect');
    var keys = Object.keys(C.PROVIDERS).filter(function (k) { return k !== 'custom'; });
    if (select) {
      select.textContent = '';
      keys.forEach(function (k) {
        var option = C.el('option', null, C.PROVIDERS[k].label);
        option.value = k;
        select.appendChild(option);
      });
      select.value = onProvider;
      select.onchange = function () {
        onProvider = select.value;
        paintOnboard();
      };
    }

    var p = C.PROVIDERS[onProvider] || C.PROVIDERS.google;
    var keyLabel = $('#onKeyLabel');
    if (keyLabel) keyLabel.textContent = p.oauth ? 'Public app key' : 'Your key';
    var key = $('#onKey');
    key.style.display = '';
    key.disabled = !!p.keyless;
    key.value = p.oauth ? (S.cfg.pollinationsAppKey || '') :
      (C.keyFor({ provider: onProvider, key: S.cfg.key, keys: S.cfg.keys }) || '');
    key.placeholder = p.oauth ? 'pk_…' : p.keyless ? 'No key needed here' : 'Paste the API key';
    key.autocomplete = 'off';
    key.spellcheck = false;

    var keyHint = $('#keyHint');
    if (keyHint) keyHint.textContent = p.keyless
      ? 'No key needed'
      : p.oauth ? 'Shows the provider which app is asking' : 'Stays in this browser';

    var link = $('#onKeyLink');
    if (link) {
      if (p.keys) {
        link.href = p.keys;
        link.textContent = 'Get a key: ' + p.label;
        link.classList.remove('hide');
      } else {
        link.classList.add('hide');
      }
    }

    var model = $('#onModel');
    model.textContent = '';
    (p.models || []).forEach(function (m) {
      var option = C.el('option', null, m.name);
      option.value = m.id;
      model.appendChild(option);
    });
    var desired = onProvider === S.cfg.provider ? S.cfg.model : C.defaultModel(onProvider);
    if ((p.models || []).some(function (m) { return m.id === desired; })) model.value = desired;
    else if (p.models && p.models.length) model.value = p.models[0].id;

    var go = $('#onGo');
    if (go && go.firstChild) go.firstChild.nodeValue = p.oauth ? 'Link this account' : 'Keep going';
  }

  function wireOnboarding() {
    $('#onGo').onclick = async function () {
      var key = $('#onKey').value.trim();
      var model = $('#onModel').value;
      var provider = C.PROVIDERS[onProvider] || {};
      S.cfg.provider = onProvider;
      S.cfg.model = model || C.defaultModel(onProvider);
      if (provider.oauth) {
        if (!/^pk_[A-Za-z0-9_-]+$/.test(key)) {
          C.toast('Add a valid public app key first');
          $('#onKey').focus();
          return;
        }
        S.cfg.pollinationsAppKey = key;
        C.persist();
        try { await C.Pollinations.authorize(); }
        catch (error) { C.toast(error.message || 'Could not start secure sign-in'); }
        return;
      }
      if (!key && !provider.keyless) {
        C.toast('Paste your API key to connect this provider.');
        $('#onKey').focus();
        return;
      }
      if (!provider.keyless) C.setKey(S.cfg, onProvider, key);
      S.seen = true;
      var account = C.Auth && C.Auth.current();
      if (account) S.cfg.setupDismissedFor = account.id;
      C.persist();
      $('#onboard').classList.add('hide');
      updateChip();
      renderModelBar();
      C.toast('Classic is set up');
      setTimeout(function () { $('#in').focus(); }, 180);
    };
    $('#onSkip').onclick = function () {
      S.seen = true;
      var account = C.Auth && C.Auth.current();
      if (account) S.cfg.setupDismissedFor = account.id;
      C.persist();
      $('#onboard').classList.add('hide');
      updateChip();
      renderThread();
    };
    $('#onKey').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('#onGo').click();
    });
  }

  async function boot() {
    wireOnboarding();

    // Wait for the account check, not for slow model-provider redirects.
    if (C.Auth && C.Auth.ready) {
      try { await C.Auth.ready; }
      catch (error) {
        console.warn('Classic account check did not finish:', error && error.message);
      }
    }

    if (C.Pollinations) {
      C.Pollinations.handleRedirect().catch(function (error) {
        console.error('Pollinations redirect could not be completed:', error);
        C.toast('The provider sign-in did not finish. You can try again in Settings.');
      });
    }

    try {
      C.setTheme(C.getTheme());
      if (C.load('focusMode', false)) focusMode(true, true);
      C.paintIcons();
      if (S.cfg.provider && C.PROVIDERS[S.cfg.provider]) onProvider = S.cfg.provider;
      paintOnboard();
      wire();
      // Saved look and behaviour settings must apply before the first paint,
      // not only when Settings is opened.
      if (C.Settings && C.Settings.init) C.Settings.init(true);

      // The email account is required. Model setup is progressive and only
      // appears for a signed-in user who has not connected the chosen provider.
      if (C.Auth && !C.Auth.current()) $('#onboard').classList.add('hide');
      else showModelSetup(false);

      var selectedProvider = C.PROVIDERS[S.cfg.provider] || {};
      $('#onKey').value = selectedProvider.oauth
        ? (S.cfg.pollinationsAppKey || '')
        : (C.keyFor(S.cfg) || '');

      renderThread();
      renderModes();
      renderModelBar();
      if (C.Health && C.Health.onChange) C.Health.onChange(paintHealthDots);
      if (!window.__healthTimer) {
        window.__healthTimer = setInterval(function () {
          var chat = $('#v-chat');
          if (chat && !chat.classList.contains('hide')) paintHealthDots();
        }, 60000);
      }
      renderFiles();
      refreshPreview();
      updateChip();
      setBusy(false);
      if (!C.Workspace.entry()) {
        var empty = $('#buildEmpty');
        if (empty) empty.classList.remove('hide');
      }
      if (!SR) $('#mic').classList.add('hide');
      S.mcp.forEach(function (server) {
        if (server.url) C.Tools.connect(server).then(function () {
          renderConnectors();
          updateChip();
        }).catch(function () {});
      });
      if (C.Shell) C.Shell.init();
      if (C.Schedules && C.Schedules.boot) C.Schedules.boot();
      // The tour stays a choice in Settings; it never takes the first screen.
    } catch (error) {
      console.error('Classic startup failed:', error);
      var panel = $('#onboard');
      if (panel) panel.classList.add('hide');
              C.toast('Classic did not finish loading: ' + (error && error.message ? error.message : 'unknown reason') + '. Reload the page to try again.');
    }
    // A share link waits for this: the app is painted and its views exist.
    window.__classicReady = true;
    try { document.dispatchEvent(new CustomEvent('classic:ready')); } catch (e) { /* older engines */ }
  }

  /* ============================================================
     wiring
     ============================================================ */
  function wire() {
    // A page that has just loaded has no request in flight, even when the last
    // one ended with a reload. Without this, the saved-step button does nothing.
    busy = false;
    // Keep the app at the layout viewport size. On iOS Home Screen PWAs,
    // visualViewport.height can report only the keyboard-visible area; using
    // it as the app height collapses the entire interface above the keyboard.
    var chatInput = $('#in');
    var chatInputFocused = false;
    function syncViewport() {
      var vv = window.visualViewport;
      var layoutHeight = window.innerHeight || document.documentElement.clientHeight;
      var visibleHeight = vv && vv.height ? vv.height : layoutHeight;
      var visibleTop = vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0;
      var keyboardInset = chatInputFocused
        ? Math.max(0, Math.round(layoutHeight - visibleHeight - visibleTop))
        : 0;
      var root = document.documentElement;
      root.style.setProperty('--app-height', Math.round(layoutHeight) + 'px');
      root.style.setProperty('--keyboard-inset', keyboardInset + 'px');
      if (chatInputFocused) root.classList.add('keyboard-open');
      else root.classList.remove('keyboard-open');
      // Keep the message box and the newest message in view above the keyboard.
      if (chatInputFocused) requestAnimationFrame(function () { scrollBottom(true); });
    }
    syncViewport();
    var threadBox = $('#thread');
    if (threadBox) threadBox.addEventListener('scroll', paintBackTop, { passive: true });
    var topBtn = $('#backTop');
    if (topBtn) topBtn.onclick = function () {
      if (threadBox) threadBox.scrollTo({ top: 0, behavior: 'smooth' });
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* older engines */ }
    };
    window.addEventListener('scroll', paintBackTop, { passive: true });
    window.addEventListener('resize', syncViewport, { passive: true });
    window.addEventListener('orientationchange', syncViewport, { passive: true });
    window.addEventListener('pageshow', syncViewport, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport, { passive: true });
      window.visualViewport.addEventListener('scroll', syncViewport, { passive: true });
    }
    if (chatInput) {
      chatInput.addEventListener('focus', function () {
        chatInputFocused = true;
        syncViewport();
        requestAnimationFrame(syncViewport);
        setTimeout(syncViewport, 120);
        setTimeout(syncViewport, 350);
      });
      chatInput.addEventListener('blur', function () {
        chatInputFocused = false;
        syncViewport();
        setTimeout(syncViewport, 150);
      });
    }

    $$('.railbtn[data-view]').forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.view === 'menu' && C.Shell) C.Shell.goHome();
        else showView(b.dataset.view);
      };
    });
    var guideAsk = $('#guideAsk');
    if (guideAsk) guideAsk.onclick = function () {
      showView('chat');
      var input = $('#in');
      input.value = "Walk me through connecting an AI provider and adding models to Classic one step at a time. Explain every term simply and wait for me after each step.";
      input.focus();
    };
    $$('.railbtn[data-act]').forEach(function (b) {
      b.onclick = function () { openCategories(); };
    });

    $('#palBtn').onclick = openPal;
    var oldThemeButton = $('#themeBtn');
    if (oldThemeButton) oldThemeButton.onclick = function () {
      if (C.Settings) C.Settings.open('appearance');
      else themePicker();
    };
    $('#palIn').oninput = function (e) { paintPal(e.target.value); };
    $('#palIn').onkeydown = function (e) {
      if (e.key === 'Escape') { closePal(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); selectPal(palState.index + 1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); selectPal(palState.index - 1); return; }
      if (e.key === 'Home') { e.preventDefault(); selectPal(0); return; }
      if (e.key === 'End') { e.preventDefault(); selectPal(palState.items.length - 1); return; }
      if (e.key === 'Enter') { e.preventDefault(); runPal(); }
    };
    $('#pal').onclick = function (e) { if (e.target.id === 'pal') closePal(); };

    $('#modelChip').onclick = function () {
      if (C.Settings) C.Settings.open('ai');
      else settings();
    };

    var input = $('#in');
    input.addEventListener('input', function () {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 190) + 'px';
    });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !C.Settings || !C.Settings.get('enterToSend')) return;
      e.preventDefault();
      send();
    });
    // Enter inserts a line break by default; Enter-to-send is an optional preference.
    // This keeps multi-line prompts natural on desktop and iOS keyboards.
    $('#composer').onsubmit = function (e) { e.preventDefault(); send(); };
    $('#send').onclick = function (e) {
      if (busy) { e.preventDefault(); stop(); return; }
      e.preventDefault();
      send();
    };
    var histIndex = -1, histDraft = '';
    input.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); return; }
      if (!C.ChatPro || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      var hist = C.ChatPro.history();
      if (!hist.length) return;
      if (e.key === 'ArrowUp') {
        if (histIndex === -1) {
          if (input.value && input.selectionStart > 0) return;
          histDraft = input.value;
        }
        if (histIndex >= hist.length - 1) return;
        histIndex++;
        e.preventDefault();
        input.value = hist[hist.length - 1 - histIndex];
      } else {
        if (histIndex < 0) return;
        e.preventDefault();
        histIndex--;
        input.value = histIndex < 0 ? histDraft : hist[hist.length - 1 - histIndex];
      }
      input.dispatchEvent(new Event('input'));
    });
    var slashBox = null;
    function closeSlash() {
      if (slashBox && slashBox._close) slashBox._close();
      slashBox = null;
    }
    input.addEventListener('input', function () {
      if (!C.ChatPro) return;
      var items = C.ChatPro.slashMatch(input.value);
      if (!items) { closeSlash(); return; }
      slashBox = C.ChatPro.slashMenu($('.composer-wrap'), items, function (item) {
        closeSlash();
        input.value = '';
        C.ChatPro.runSlash(item.cmd, C.ChatUI.slashContext());
      });
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSlash();
    });
    input.addEventListener('input', function () { if (C.Answer) C.Answer.estimate(); });
    var toolsBtn = $('#ansTools');
    if (toolsBtn) toolsBtn.onclick = function () { if (C.Answer) C.Answer.toolsSheet(null); };
    var spaceBtn = $('#spaceBtn');
    if (spaceBtn) spaceBtn.onclick = function () { if (C.Space) C.Space.open(); };
    if (C.ChatPro) C.ChatPro.wireDrop(addFiles);
    var keysBtn = $('#keys');
    if (keysBtn) keysBtn.onclick = function () { C.ChatPro.shortcuts(); };
    document.addEventListener('keydown', function (e) {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
      e.preventDefault();
      if (C.ChatPro) C.ChatPro.shortcuts();
    });
    $('#pin').onclick = function () { $('#file').click(); };
    $('#file').onchange = function (e) {
      addFiles(e.target.files);
      e.target.value = '';
    };
    var micBtn = $('#mic');
    var voiceLine = $('#voiceLine');
    var voiceTimer = null;
    function voiceSay(text, ms) {
      if (!voiceLine) return;
      voiceLine.textContent = text || '';
      voiceLine.classList.toggle('hide', !text);
      clearTimeout(voiceTimer);
      if (text && ms) voiceTimer = setTimeout(function () { voiceLine.classList.add('hide'); }, ms);
    }
    function voiceIdle() {
      if (micBtn) {
        micBtn.classList.remove('listening');
        micBtn.setAttribute('aria-pressed', 'false');
      }
      voiceSay('');
    }
    if (micBtn) {
      micBtn.setAttribute('aria-pressed', 'false');
      micBtn.onclick = function () {
        if (!C.Voice || !C.Voice.dictate) return;
        if (C.Voice.dictating()) {
          C.Voice.stopDictation();
          voiceIdle();
          return;
        }
        var base = input.value.trim();
        micBtn.classList.add('listening');
        micBtn.setAttribute('aria-pressed', 'true');
        voiceSay('Listening…');
        C.Voice.dictate({
          onText: function (text) {
            var clean = String(text || '').trim();
            input.value = (base ? base + ' ' : '') + clean;
            input.dispatchEvent(new Event('input'));
          },
          onState: function (state) {
            if (state === 'idle') voiceIdle();
          },
          onDenied: function () {
            voiceIdle();
            voiceSay('Microphone is off. Turn it on in your phone settings.', 8000);
          },
          onError: function () {
            voiceIdle();
            voiceSay('Nothing was heard. Try again.', 4000);
          }
        });
      };
    }
    var cam = $('#cam');
    if (cam) cam.onclick = function () { if (C.Camera) C.Camera.open(); };

    $$('.chip.act[data-seed]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.seed;
        C.Workspace.scaffold(k === 'bot' ? 'discordbot' : k);
        refreshPreview();
        showView('chat');
        input.value = k === 'website'
          ? 'I started a website skeleton. Take it further: choose one strong direction and write the real files.'
          : k === 'game'
            ? 'I started a game skeleton. Make it properly fun: a real loop, a score and some finish.'
            : 'I started a Discord bot skeleton. Finish it with real slash commands and a README.';
        input.focus();
      };
    });

    $('#btnNewProj').onclick = newProject;
    var visualEditButton = $('#btnVisualEdit');
    if (visualEditButton && C.Studio) {
      visualEditButton.textContent = C.Studio.visualEditEnabled ? 'Leave visual edit' : 'Edit on the page';
      visualEditButton.classList.toggle('on', C.Studio.visualEditEnabled);
      visualEditButton.onclick = function () { C.Studio.toggleVisualEdit(); };
    }
    $('#btnRefresh').onclick = function () { refreshPreview(); C.toast('Preview started again'); };
    $('#btnZip').onclick = function () { C.Workspace.download(); };
    var mapBtn = $('#btnProjectMap');
    if (mapBtn) mapBtn.onclick = openProjectMap;
    $('#btnOpenPage').onclick = function () {
      var html = C.Workspace.assemble();
      if (!html) { C.toast('Nothing to open yet'); return; }
      var blob = new Blob([html], { type: 'text/html' });
      window.open(URL.createObjectURL(blob), '_blank');
    };
    $('#btnAddMcp').onclick = addMcp;
    $('#btnEvolve').onclick = evolve;



    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openPal();
      }
      if (e.key === 'Escape') {
        var modalOpen = $('#modal') && !$('#modal').classList.contains('hide');
        var palOpen = $('#pal') && !$('#pal').classList.contains('hide');
        if (!modalOpen && !palOpen && document.documentElement.classList.contains('focus-mode')) {
          focusMode(false);
          return;
        }
        closePal(); closeSheet();
      }
    });

    addEventListener('error', function (e) {
      if (e && e.message) console.error(e.message);
    });

    C.onFilesChanged = function () {
      renderFiles();
      refreshPreview();
      updateChip();
    };
  }

  C.ChatUI = {
    busy: function () { return busy; },
    stop: stop,
    slashContext: function () {
      return {
        newChat: function () { if (C.Shell) C.Shell.newThread(S.proj || ''); },
        clear: function () {
          S.turns = [];
          C.persist();
          if (C.Shell) C.Shell.saveActive();
          renderThread();
        },
        exportChat: function () {
          var t = C.Shell && C.Shell.activeThread ? C.Shell.activeThread() : null;
          if (t) C.ChatPro.exportThread(t);
          else C.toast('This chat has nothing to export yet.');
        },
        pin: function () {
          var t = C.Shell && C.Shell.activeThread ? C.Shell.activeThread() : null;
          if (t) { C.ChatPro.pin(t.id); C.toast('Pinned'); }
        },
        search: function () { if (C.Shell) C.Shell.openThreads(''); },
        theme: function () { if (C.Settings) C.Settings.open('appearance'); else themePicker(); }
      };
    },
    isLastUser: function (turn) {
      for (var i = S.turns.length - 1; i >= 0; i--) {
        if (S.turns[i].role === 'user') return S.turns[i] === turn;
      }
      return false;
    },
    retry: function (turn) {
      if (busy) return;
      var i = S.turns.indexOf(turn);
      if (i < 0) return;
      S.turns = S.turns.slice(0, i);
      C.persist();
      if (C.Shell) C.Shell.saveActive();
      renderThread();
      agent();
    },
    editLast: function () {
      if (busy) return;
      var i = -1;
      for (var k = S.turns.length - 1; k >= 0; k--) {
        if (S.turns[k].role === 'user') { i = k; break; }
      }
      if (i < 0) return;
      var text = S.turns[i].display || S.turns[i].text || '';
      S.turns = S.turns.slice(0, i);
      C.persist();
      if (C.Shell) C.Shell.saveActive();
      renderThread();
      var input = $('#in');
      input.value = text;
      input.focus();
      input.dispatchEvent(new Event('input'));
    },
    remove: function (turn) {
      if (busy) return;
      var i = S.turns.indexOf(turn);
      if (i < 0) return;
      S.turns.splice(i, 1);
      C.persist();
      if (C.Shell) C.Shell.saveActive();
      renderThread();
      C.toast('Message removed');
    }
  };

  C.UI = {
    sendUserText: function (text) {
      var inp = $('#in');
      if (!inp) return;
      inp.value = text;
      inp.dispatchEvent(new Event('input'));
      send();
    },
    showView: showView,
    renderThread: renderThread,
    renderFiles: renderFiles,
    refreshPreview: refreshPreview,
    renderModelBar: renderModelBar,
    updateChip: updateChip,
    openSheet: openSheet,
    refreshPreview: refreshPreview,
    closeSheet: closeSheet,
    settings: settings,
    themePicker: themePicker,
    focusMode: focusMode
  };

  /* go */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.C);
