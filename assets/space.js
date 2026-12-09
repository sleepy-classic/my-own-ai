/* ============================================================
   classic / personal space — chats, prompts, templates, digest,
   stats, quiet hours and the look controls. Static, local only.
   ============================================================ */
(function (C) {
  'use strict';

  var K = {
    prompts: 'spacePrompts',
    tpl: 'spaceTemplates',
    stats: 'spaceStats',
    quiet: 'spaceQuiet',
    look: 'spaceLook',
    digest: 'spaceDigest'
  };

  var PANES = [
    { id: 'chats', label: 'Chats' },
    { id: 'prompts', label: 'Prompts' },
    { id: 'templates', label: 'Templates' },
    { id: 'today', label: 'Today' },
    { id: 'look', label: 'Look' }
  ];

  function list(key, fallback) {
    var v = C.load(key, fallback);
    return Array.isArray(v) ? v : fallback;
  }
  function obj(key, fallback) {
    var v = C.load(key, fallback);
    return v && typeof v === 'object' ? v : fallback;
  }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function dayKey(d) {
    var t = d instanceof Date ? d : new Date(d || Date.now());
    return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }
  function shortDate(ts) {
    if (!ts) return 'No date';
    try {
      return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return 'No date'; }
  }
  function hhmm(iso) {
    try {
      return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso || ''; }
  }

  /* ---------------- chats library ---------------- */
  function chats() {
    return list('threads', []).map(function (t) {
      var turns = Array.isArray(t.turns) ? t.turns : [];
      var lastTs = t.ts || t.updated || (turns[turns.length - 1] || {}).ts || 0;
      return {
        id: t.id,
        title: t.title || (turns[0] && String(turns[0].text || '').slice(0, 60)) || 'Untitled chat',
        model: t.model || t.modelName || t.provider || 'Model not recorded',
        ts: lastTs,
        turns: turns.length
      };
    }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  }

  function openChat(id) {
    if (!id) return;
    C.UI.closeSheet();
    if (C.Shell && C.Shell.switchTo) C.Shell.switchTo(id);
    else if (C.UI && C.UI.renderThread) C.UI.renderThread();
  }

  /* ---------------- saved prompts ---------------- */
  function prompts() { return list(K.prompts, []); }
  function savePrompt(text, tags) {
    var body = String(text || '').trim();
    if (!body) return null;
    var row = {
      id: uid('p'),
      text: body,
      tags: String(tags || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean),
      at: Date.now()
    };
    var all = prompts();
    all.unshift(row);
    C.save(K.prompts, all.slice(0, 200));
    return row;
  }
  function dropPrompt(id) {
    C.save(K.prompts, prompts().filter(function (p) { return p.id !== id; }));
  }
  function searchPrompts(q, tag) {
    var s = String(q || '').trim().toLowerCase();
    var t = String(tag || '').toLowerCase();
    return prompts().filter(function (p) {
      if (t && (p.tags || []).indexOf(t) < 0) return false;
      if (!s) return true;
      return (p.text + ' ' + (p.tags || []).join(' ')).toLowerCase().indexOf(s) >= 0;
    });
  }
  function allTags() {
    var seen = {}, out = [];
    prompts().forEach(function (p) {
      (p.tags || []).forEach(function (t) {
        if (t && !seen[t]) { seen[t] = 1; out.push(t); }
      });
    });
    return out.sort();
  }
  function usePrompt(text) {
    C.UI.closeSheet();
    if (C.Composer && C.Composer.setText) C.Composer.setText(text);
    else {
      var inp = C.$('#in');
      if (inp) { inp.value = text; inp.dispatchEvent(new Event('input')); inp.focus(); }
    }
  }

  /* ---------------- my templates ---------------- */
  function templates() { return list(K.tpl, []); }
  function fieldsOf(body) {
    var out = [], m, re = /\{\{\s*([^{}]+?)\s*\}\}/g;
    while ((m = re.exec(String(body || '')))) {
      var f = m[1].trim();
      if (out.indexOf(f) < 0) out.push(f);
    }
    return out;
  }
  function saveTemplate(name, body) {
    var text = String(body || '').trim();
    if (!text) return null;
    var row = { id: uid('t'), name: String(name || 'My template').trim() || 'My template', body: text, at: Date.now() };
    var all = templates();
    all.unshift(row);
    C.save(K.tpl, all.slice(0, 100));
    return row;
  }
  function dropTemplate(id) {
    C.save(K.tpl, templates().filter(function (t) { return t.id !== id; }));
  }
  function fillTemplate(body, values) {
    return String(body || '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, function (all, name) {
      var v = values[name.trim()];
      return v == null || v === '' ? all : v;
    });
  }

  /* ---------------- quick schedule picker ---------------- */
  var QUICK = [
    { id: 'daily8', label: 'Every day at 8', text: 'every day at 8, ' },
    { id: 'monday', label: 'Every Monday', text: 'every Monday at 9, ' },
    { id: 'week', label: 'In one week', text: 'remind me in a week to ' }
  ];

  function quickTime(id) {
    // Opens the schedule screen with the words already in the box.
    if (C.UI.closeSheet) C.UI.closeSheet();
    if (!C.Schedules || !C.Schedules.open) { C.toast('Schedules are not loaded.'); return; }
    C.Schedules.open();
    var q = QUICK.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    setTimeout(function () {
      var box = document.querySelector('.sched-input');
      if (box) {
        box.value = q.text;
        box.dispatchEvent(new Event('input'));
        box.focus();
        try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) { }
      }
    }, 90);
  }

  /* ---------------- plain words to a reminder ---------------- */
  function addReminder(sentence) {
    if (!C.Reminders || !C.Reminders.parse) { C.toast('Reminders are not loaded.'); return null; }
    var parsed = C.Reminders.parse(sentence);
    if (!parsed.ok) { C.toast(parsed.error || 'I cannot read that time.'); return null; }
    var rows = list('reminders', []);
    rows.unshift({
      id: uid('r'),
      task: parsed.task,
      prompt: parsed.prompt || parsed.task,
      due: new Date(parsed.due).toISOString(),
      action: parsed.action || 'none',
      actionLabel: parsed.actionLabel || '',
      done: false,
      notified: false,
      held: false,
      created: Date.now(),
      updated: Date.now()
    });
    C.save('reminders', rows);
    return parsed;
  }

  /* ---------------- quiet hours ---------------- */
  function quiet() {
    return Object.assign({ on: false, start: '22:00', end: '07:00' }, obj(K.quiet, {}));
  }
  function setQuiet(patch) {
    var q = Object.assign(quiet(), patch || {});
    if (!/^\d{2}:\d{2}$/.test(q.start)) q.start = '22:00';
    if (!/^\d{2}:\d{2}$/.test(q.end)) q.end = '07:00';
    C.save(K.quiet, q);
    holdDue();
    return q;
  }
  function mins(hhmmText) {
    var p = String(hhmmText || '0:0').split(':');
    return (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0);
  }
  function quietActive(now) {
    var q = quiet();
    if (!q.on) return false;
    var d = now instanceof Date ? now : new Date(now || Date.now());
    var m = d.getHours() * 60 + d.getMinutes();
    var a = mins(q.start), b = mins(q.end);
    return a === b ? false : (a < b ? (m >= a && m < b) : (m >= a || m < b));
  }
  function nextQuietEnd(now) {
    var q = quiet();
    var d = now instanceof Date ? new Date(now.getTime()) : new Date();
    var endM = mins(q.end);
    var target = new Date(d.getTime());
    target.setSeconds(0, 0);
    target.setHours(Math.floor(endM / 60), endM % 60, 0, 0);
    if (target.getTime() <= d.getTime()) target.setDate(target.getDate() + 1);
    return target;
  }
  // A due reminder waits for the end of quiet hours, then shows.
  function holdDue(now) {
    var when = now instanceof Date ? now : new Date(now || Date.now());
    if (!quietActive(when)) return 0;
    var end = nextQuietEnd(when);
    var rows = list('reminders', []), changed = 0;
    rows.forEach(function (r) {
      if (r.done || r.notified) return;
      var due = Date.parse(r.due);
      if (!isFinite(due) || due > when.getTime()) return;
      r.due = end.toISOString();
      r.held = true;
      r.updated = Date.now();
      changed++;
    });
    if (changed) C.save('reminders', rows);
    return changed;
  }

  /* ---------------- stats, streak, digest ---------------- */
  var today = function () { return dayKey(new Date()); };

  function stats() {
    var s = obj(K.stats, { replies: 0, days: {} });
    if (!s.days || typeof s.days !== 'object') s.days = {};
    var dayList = Object.keys(s.days).sort();
    return {
      chats: chats().length,
      replies: Number(s.replies) || 0,
      daysUsed: dayList.length,
      first: dayList[0] || '',
      streak: streakOf(s.days)
    };
  }
  function streakOf(days) {
    var n = 0, d = new Date();
    // today can still be empty; the streak then counts back from yesterday
    if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
    for (var i = 0; i < 400; i++) {
      if (!days[dayKey(d)]) break;
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function noteReply() {
    var s = obj(K.stats, { replies: 0, days: {} });
    if (!s.days || typeof s.days !== 'object') s.days = {};
    s.replies = (Number(s.replies) || 0) + 1;
    s.days[dayKey(new Date())] = (s.days[dayKey(new Date())] || 0) + 1;
    C.save(K.stats, s);
  }
  function digest(days) {
    var n = Number(days) || 7;
    var out = [];
    var threads = list('threads', []);
    for (var i = 0; i < n; i++) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var key = dayKey(d);
      var chatsN = 0, repliesN = 0;
      threads.forEach(function (t) {
        (t.turns || []).forEach(function (turn) {
          if (!turn.ts) return;
          if (dayKey(turn.ts) !== key) return;
          if (turn.role === 'assistant') repliesN++;
          else if (turn.role === 'user') chatsN++;
        });
      });
      out.push({ key: key, label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : new Date(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }), chats: chatsN, replies: repliesN });
    }
    return out;
  }

  /* ---------------- look controls ---------------- */
  function look() {
    return Object.assign({ font: 1, density: 'comfy', motion: 'system', saver: false }, obj(K.look, {}));
  }
  function setLook(patch) {
    var l = Object.assign(look(), patch || {});
    C.save(K.look, l);
    applyLook();
    return l;
  }
  function applyLook() {
    var l = look();
    var root = document.documentElement;
    if (!root) return;
    root.setAttribute('data-font', ['sm', 'md', 'lg'][Number(l.font) || 0] || 'md');
    root.classList.toggle('data-saver', !!l.saver);
    var body = document.body;
    if (body) body.classList.toggle('settings-compact', l.density === 'compact');
    // keep the old settings in step
    var ui = obj('uiSettings', {});
    ui.compact = l.density === 'compact';
    ui.reduceMotion = l.motion === 'less';
    if (C.Motion) C.Motion.apply();
    if (l.motion === 'full' && root) {
      root.setAttribute('data-motion', 'full');
      root.classList.remove('reduce-motion');
    }
    C.save('uiSettings', ui);
  }
  function motionMode() {
    if (C.Motion && C.Motion.system && C.Motion.system() && look().motion === 'system') return 'system (less)';
    return look().motion;
  }

  /* ---------------- UI ---------------- */
  function chip(label, on, fn) {
    var b = C.el('button', 'sp-chip' + (on ? ' on' : ''), label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function row(title, sub) {
    var box = C.el('div', 'sp-row');
    box.appendChild(C.el('b', null, title));
    if (sub) box.appendChild(C.el('span', 'sp-sub', sub));
    return box;
  }
  function empty(text) { return C.el('p', 'sp-empty', text); }

  function paneChats(host) {
    var all = chats();
    host.appendChild(C.el('p', 'sp-lede', 'Every chat saved in this browser, with its model and its date.'));
    if (!all.length) { host.appendChild(empty('No chats yet. Send one message and it shows here.')); return; }
    var box = C.el('div', 'sp-list');
    all.forEach(function (t) {
      var b = C.el('button', 'sp-item');
      b.type = 'button';
      var main = C.el('div', 'sp-item-main');
      main.appendChild(C.el('b', null, t.title));
      main.appendChild(C.el('span', 'sp-sub', t.model + ' · ' + shortDate(t.ts) + (t.turns ? ' · ' + t.turns + ' messages' : '')));
      b.appendChild(main);
      var go = C.el('span', 'ic');
      go.innerHTML = C.iconHTML('arrow');
      b.appendChild(go);
      b.onclick = function () { openChat(t.id); };
      box.appendChild(b);
    });
    host.appendChild(box);
  }

  function panePrompts(host) {
    host.appendChild(C.el('p', 'sp-lede', 'Save a prompt once, give it tags, and find it again.'));
    var form = C.el('div', 'sp-form');
    var text = C.el('textarea', 'sp-input');
    text.rows = 3;
    text.placeholder = 'Write the prompt you reuse…';
    var tags = C.el('input', 'sp-input');
    tags.type = 'text';
    tags.placeholder = 'Tags, comma separated';
    var add = C.el('button', 'btn primary sm', 'Save prompt');
    add.type = 'button';
    add.onclick = function () {
      if (!text.value.trim()) { C.toast('Write the prompt first.'); return; }
      savePrompt(text.value, tags.value);
      C.toast('Prompt saved.');
      open('prompts');
    };
    form.appendChild(text); form.appendChild(tags); form.appendChild(add);
    host.appendChild(form);

    var search = C.el('input', 'sp-input');
    search.type = 'search';
    search.placeholder = 'Search prompts and tags';
    host.appendChild(search);

    var tagRow = C.el('div', 'sp-chips');
    var active = '';
    var listHost = C.el('div', 'sp-list');
    function paint() {
      listHost.textContent = '';
      var items = searchPrompts(search.value, active);
      if (!items.length) {
        if (C.Finish && C.Finish.emptyState) {
          C.Finish.emptyState(listHost, prompts().length ? 'No prompt matches' : 'No saved prompts yet', prompts().length ? 'Search reads the prompt text and its tags.' : 'Save one above, or save the message you are writing.', prompts().length ? 'Clear the search' : 'Save the draft in the message box', function () {
            if (prompts().length) { search.value = ''; active = ''; paintTags(); paint(); }
            else { var inp = C.$('#in'); if (inp && inp.value.trim()) { savePrompt(inp.value, ''); paint(); } else { C.toast('Write a message first.'); } }
          });
        } else listHost.appendChild(empty('No prompt matches.'));
        return;
      }
      items.forEach(function (p) {
        var item = C.el('div', 'sp-item');
        var main = C.el('div', 'sp-item-main');
        main.appendChild(C.el('b', null, p.text.slice(0, 90)));
        main.appendChild(C.el('span', 'sp-sub', (p.tags || []).length ? p.tags.join(' · ') : 'No tags'));
        item.appendChild(main);
        var acts = C.el('div', 'sp-acts');
        var use = C.el('button', 'linky', 'Use');
        use.type = 'button';
        use.onclick = function () { usePrompt(p.text); };
        var del = C.el('button', 'linky warn', 'Remove');
        del.type = 'button';
        del.onclick = function () { dropPrompt(p.id); paint(); };
        acts.appendChild(use); acts.appendChild(del);
        item.appendChild(acts);
        listHost.appendChild(item);
      });
    }
    function paintTags() {
      tagRow.textContent = '';
      tagRow.appendChild(chip('All', !active, function () { active = ''; paintTags(); paint(); }));
      allTags().forEach(function (t) {
        tagRow.appendChild(chip(t, active === t, function () { active = active === t ? '' : t; paintTags(); paint(); }));
      });
    }
    search.oninput = paint;
    host.appendChild(tagRow);
    host.appendChild(listHost);
    paintTags();
    paint();

    var save = C.el('button', 'btn ghost sm', 'Save what I am writing now');
    save.type = 'button';
    save.onclick = function () {
      var inp = C.$('#in');
      if (!inp || !inp.value.trim()) { C.toast('The message box is empty.'); return; }
      savePrompt(inp.value, '');
      C.toast('Saved from the message box.');
      open('prompts');
    };
    host.appendChild(save);
  }

  function paneTemplates(host) {
    host.appendChild(C.el('p', 'sp-lede', 'A template is a prompt with fields. Fill the fields and reuse it.'));
    var form = C.el('div', 'sp-form');
    var name = C.el('input', 'sp-input');
    name.type = 'text';
    name.placeholder = 'Name';
    var body = C.el('textarea', 'sp-input');
    body.rows = 3;
    body.placeholder = 'Write the prompt. Use {{topic}} for a field.';
    var add = C.el('button', 'btn primary sm', 'Save template');
    add.type = 'button';
    add.onclick = function () {
      if (!body.value.trim()) { C.toast('Write the prompt first.'); return; }
      saveTemplate(name.value, body.value);
      C.toast('Template saved.');
      open('templates');
    };
    form.appendChild(name); form.appendChild(body); form.appendChild(add);
    host.appendChild(form);

    var all = templates();
    if (!all.length) { host.appendChild(empty('No templates yet. Save one above, with a field like {{topic}}.')); return; }
    all.forEach(function (t) {
      var item = C.el('div', 'sp-item');
      var main = C.el('div', 'sp-item-main');
      main.appendChild(C.el('b', null, t.name));
      var fields = fieldsOf(t.body);
      main.appendChild(C.el('span', 'sp-sub', fields.length ? 'Fields: ' + fields.join(', ') : 'No fields'));
      item.appendChild(main);
      var acts = C.el('div', 'sp-acts');
      var fill = C.el('button', 'linky', 'Fill in');
      fill.type = 'button';
      fill.onclick = function () { fillSheet(t); };
      var del = C.el('button', 'linky warn', 'Remove');
      del.type = 'button';
      del.onclick = function () { dropTemplate(t.id); open('templates'); };
      acts.appendChild(fill); acts.appendChild(del);
      item.appendChild(acts);
      host.appendChild(item);
    });
  }

  function fillSheet(t) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, t.name));
    sheet.appendChild(C.el('p', 'sd', 'Fill each field. The words stay as you write them.'));
    var fields = fieldsOf(t.body);
    var inputs = {};
    if (!fields.length) sheet.appendChild(C.el('p', 'sp-sub', 'This template has no fields. Use it as it is.'));
    fields.forEach(function (f) {
      var lab = C.el('label', 'sp-field');
      lab.appendChild(C.el('span', null, f));
      var inp = C.el('input', 'sp-input');
      inp.type = 'text';
      inp.oninput = function () {
        inputs[f] = inp.value;
        preview.textContent = fillTemplate(t.body, inputs);
      };
      inputs[f] = '';
      lab.appendChild(inp);
      sheet.appendChild(lab);
    });
    var preview = C.el('pre', 'sp-preview');
    preview.textContent = t.body;
    sheet.appendChild(preview);
    var acts = C.el('div', 'sact');
    var use = C.el('button', 'btn primary', 'Use it');
    use.type = 'button';
    use.onclick = function () { usePrompt(fillTemplate(t.body, inputs)); };
    var back = C.el('button', 'btn ghost', 'Back');
    back.type = 'button';
    back.onclick = function () { open('templates'); };
    acts.appendChild(use); acts.appendChild(back);
    sheet.appendChild(acts);
  }

  function paneToday(host) {
    var st = stats();
    var card = C.el('div', 'sp-stats');
    [['Chats', st.chats], ['Replies', st.replies], ['Days used', st.daysUsed], ['Streak', st.streak]].forEach(function (p) {
      var cell = C.el('div', 'sp-stat');
      cell.appendChild(C.el('b', null, String(p[1])));
      cell.appendChild(C.el('span', 'sp-sub', p[0]));
      card.appendChild(cell);
    });
    host.appendChild(card);

    host.appendChild(C.el('div', 'sectlabel mono', 'DAILY DIGEST'));
    var dg = C.el('div', 'sp-list');
    digest(7).forEach(function (d) {
      var item = C.el('div', 'sp-item');
      var main = C.el('div', 'sp-item-main');
      main.appendChild(C.el('b', null, d.label));
      main.appendChild(C.el('span', 'sp-sub', d.replies + (d.replies === 1 ? ' reply' : ' replies') + ' · ' + d.chats + (d.chats === 1 ? ' message' : ' messages') + ' sent'));
      item.appendChild(main);
      dg.appendChild(item);
    });
    host.appendChild(dg);

    host.appendChild(C.el('div', 'sectlabel mono', 'REMIND IN PLAIN WORDS'));
    var box = C.el('div', 'sp-form');
    var inp = C.el('input', 'sp-input');
    inp.type = 'text';
    inp.placeholder = 'remind me in a week to call Sam';
    var go = C.el('button', 'btn primary sm', 'Set it');
    go.type = 'button';
    go.onclick = function () {
      var parsed = addReminder(inp.value);
      if (!parsed) return;
      C.toast('Reminder set for ' + hhmm(parsed.due) + ' on ' + new Date(parsed.due).toLocaleDateString() + '.');
      inp.value = '';
      open('today');
    };
    box.appendChild(inp); box.appendChild(go);
    host.appendChild(box);
    host.appendChild(C.el('p', 'sp-note', 'A reminder shows when Classic is open. A closed tab cannot wake itself.'));

    var rowsNow = list('reminders', []).filter(function (r) { return !r.done; });
    if (rowsNow.length) {
      host.appendChild(C.el('div', 'sectlabel mono', 'COMING UP'));
      var rl = C.el('div', 'sp-list');
      rowsNow.slice(0, 6).forEach(function (r) {
        var item = C.el('div', 'sp-item');
        var main = C.el('div', 'sp-item-main');
        main.appendChild(C.el('b', null, r.task));
        main.appendChild(C.el('span', 'sp-sub', shortDate(r.due) + ' · ' + hhmm(r.due) + (r.held ? ' · held in quiet hours' : '')));
        item.appendChild(main);
        rl.appendChild(item);
      });
      host.appendChild(rl);
    }

    var q = quiet();
    host.appendChild(C.el('div', 'sectlabel mono', 'QUIET HOURS'));
    var qrow = C.el('div', 'sp-row');
    var qb = chip(q.on ? 'On' : 'Off', q.on, function () { setQuiet({ on: !q.on }); open('today'); });
    qrow.appendChild(qb);
    host.appendChild(qrow);
    if (q.on) {
      var times = C.el('div', 'sp-form sp-times');
      ['start', 'end'].forEach(function (key) {
        var lab = C.el('label', 'sp-field');
        lab.appendChild(C.el('span', null, key === 'start' ? 'Hold from' : 'Release at'));
        var t = C.el('input', 'sp-input');
        t.type = 'time';
        t.value = q[key];
        t.onchange = function () { setQuiet({ on: true, [key]: t.value }); open('today'); };
        lab.appendChild(t);
        times.appendChild(lab);
      });
      host.appendChild(times);
      host.appendChild(C.el('p', 'sp-note', 'A reminder that falls in quiet hours waits until the release time, then shows.'));
    }
  }

  function paneLook(host) {
    var l = look();
    host.appendChild(C.el('div', 'sectlabel mono', 'THEMES'));
    var themes = C.el('div', 'sp-themes');
    (C.THEMES || []).forEach(function (t) {
      var now = C.getTheme ? C.getTheme() : (C.state && C.state.theme);
      var b = C.el('button', 'sp-theme' + (now === t.id ? ' on' : ''));
      b.type = 'button';
      var sw = C.el('span', 'sp-swatch');
      sw.style.background = 'linear-gradient(135deg,' + t.swatch[0] + ' 0 50%,' + t.swatch[1] + ' 50% 100%)';
      b.appendChild(sw);
      b.appendChild(C.el('span', 'sp-theme-name', t.name));
      b.onclick = function () { if (C.setTheme) C.setTheme(t.id, true); open('look'); };
      themes.appendChild(b);
    });
    host.appendChild(themes);

    host.appendChild(C.el('div', 'sectlabel mono', 'DENSITY'));
    var dens = C.el('div', 'sp-chips');
    dens.appendChild(chip('Comfortable', l.density !== 'compact', function () { setLook({ density: 'comfy' }); open('look'); }));
    dens.appendChild(chip('Compact', l.density === 'compact', function () { setLook({ density: 'compact' }); open('look'); }));
    host.appendChild(dens);

    host.appendChild(C.el('div', 'sectlabel mono', 'TEXT SIZE'));
    var font = C.el('div', 'sp-chips');
    [['Small', 0], ['Normal', 1], ['Large', 2]].forEach(function (p) {
      font.appendChild(chip(p[0], Number(l.font) === p[1], function () { setLook({ font: p[1] }); open('look'); }));
    });
    host.appendChild(font);

    host.appendChild(C.el('div', 'sectlabel mono', 'MOTION'));
    var mo = C.el('div', 'sp-chips');
    [['Follow the system', 'system'], ['Less motion', 'less'], ['Full motion', 'full']].forEach(function (p) {
      mo.appendChild(chip(p[0], l.motion === p[1], function () { setLook({ motion: p[1] }); open('look'); }));
    });
    host.appendChild(mo);
    host.appendChild(C.el('p', 'sp-note', 'Follow the system uses the reduce-motion setting of your phone or computer.'));

    host.appendChild(C.el('div', 'sectlabel mono', 'DATA SAVER'));
    var ds = C.el('div', 'sp-chips');
    ds.appendChild(chip('Normal', !l.saver, function () { setLook({ saver: false }); open('look'); }));
    ds.appendChild(chip('Save data', l.saver, function () { setLook({ saver: true }); open('look'); }));
    host.appendChild(ds);
    host.appendChild(C.el('p', 'sp-note', 'Save data turns off the background art and the blur. Text stays the same.'));
  }

  function open(pane) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Personal space'));
    var nav = C.el('div', 'sp-nav');
    var body = C.el('div', 'sp-body');
    var current = pane || 'chats';
    function paint(id) {
      current = id;
      body.textContent = '';
      nav.querySelectorAll('.sp-chip').forEach(function (b) { b.classList.toggle('on', b.dataset.pane === id); });
      if (id === 'chats') paneChats(body);
      else if (id === 'prompts') panePrompts(body);
      else if (id === 'templates') paneTemplates(body);
      else if (id === 'today') paneToday(body);
      else paneLook(body);
      sheet.scrollTop = 0;
    }
    PANES.forEach(function (p) {
      var b = chip(p.label, p.id === current, function () { paint(p.id); });
      b.dataset.pane = p.id;
      nav.appendChild(b);
    });
    sheet.appendChild(nav);
    sheet.appendChild(body);
    paint(current);
    return sheet;
  }

  function start() {
    applyLook();
    holdDue();
    setInterval(function () { holdDue(); }, 60000);
  }

  C.Space = {
    open: open,
    chats: chats,
    openChat: openChat,
    prompts: prompts,
    savePrompt: savePrompt,
    dropPrompt: dropPrompt,
    searchPrompts: searchPrompts,
    allTags: allTags,
    usePrompt: usePrompt,
    templates: templates,
    saveTemplate: saveTemplate,
    dropTemplate: dropTemplate,
    fillTemplate: fillTemplate,
    fieldsOf: fieldsOf,
    quickTime: quickTime,
    quickOptions: function () { return QUICK.slice(); },
    addReminder: addReminder,
    quiet: quiet,
    setQuiet: setQuiet,
    quietActive: quietActive,
    nextQuietEnd: nextQuietEnd,
    holdDue: holdDue,
    stats: stats,
    digest: digest,
    noteReply: noteReply,
    look: look,
    setLook: setLook,
    applyLook: applyLook,
    motionMode: motionMode,
    start: start
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window.C);
