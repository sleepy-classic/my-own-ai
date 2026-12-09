/* ============================================================
   classic / reminders — plain words to a due reminder
   "remind me in a week to connect github" becomes {due, task}.
   Reminders live in this browser. A web page cannot wake itself
   when it is closed: a reminder shows when the app is next
   opened, and as a notification while a tab or worker is alive.
   ============================================================ */
(function (C) {
  'use strict';

  var KEY = 'reminders';
  var CHECK_MS = 30000;
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

  function rows() {
    var a = C.load(KEY, []);
    return Array.isArray(a) ? a : [];
  }
  function save(a) { C.save(KEY, a); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function when(date) {
    var now = new Date();
    var sameDay = date.toDateString() === now.toDateString();
    var t = pad(date.getHours()) + ':' + pad(date.getMinutes());
    var tomorrow = new Date(now.getTime() + 86400000);
    if (sameDay) return t + ' today';
    if (date.toDateString() === tomorrow.toDateString()) return t + ' tomorrow';
    return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + t;
  }

  function relative(ms) {
    var mins = Math.round(ms / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return 'in ' + mins + ' min';
    var hours = Math.round(mins / 60);
    if (hours < 24) return 'in ' + hours + (hours === 1 ? ' hour' : ' hours');
    var days = Math.round(hours / 24);
    return 'in ' + days + (days === 1 ? ' day' : ' days');
  }

  function actionFor(task) {
    var t = String(task || '').toLowerCase();
    if (/\bgithub\b/.test(t)) return { key: 'github', label: 'Go to GitHub' };
    if (/\b(publish|pages)\b/.test(t)) return { key: 'publish', label: 'Open publishing' };
    if (/\b(settings?|setup|preferences)\b/.test(t)) return { key: 'settings', label: 'Open settings' };
    if (/\barena\b/.test(t)) return { key: 'arena', label: 'Open the arena' };
    if (/\bschedules?\b/.test(t)) return { key: 'schedules', label: 'Open scheduled runs' };
    if (/\b(memory|mind)\b/.test(t)) return { key: 'memory', label: 'Open memory' };
    // A task with a real verb can start a chat. Anything else shows only its text.
    if (/\b(run|check|review|write|call|email|send|read|fix|update|test|deploy|restart|clean|plan|buy|book|pay|reply|ask|rename|move|merge|backup|summarise|summarize)\b/.test(t)) {
      return { key: 'chat', label: 'Ask Classic' };
    }
    return { key: 'none', label: '' };
  }

  // Returns { ok, due, task, prompt, human, action, actionLabel } or { ok:false, error }.
  function parse(input, base) {
    var raw = String(input || '').trim();
    if (!raw) return { ok: false, error: 'Say what to remember.' };
    var now = base ? new Date(base) : new Date();
    var low = raw.toLowerCase();
    var start = new Date(now.getTime());
    var used = [];
    var hasDay = false;
    var hasTime = false;
    var hour = null;
    var minute = 0;

    // Explicit clock time: "at 9", "at 18:30", "9am", "9:15 pm".
    var tm = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(low);
    if (!tm) tm = /\bat\s+(\d{1,2})(?::(\d{2}))?\b/.exec(low);
    if (tm) {
      hour = parseInt(tm[1], 10);
      minute = tm[2] ? parseInt(tm[2], 10) : 0;
      var mark = tm[3] || '';
      if (mark === 'pm' && hour < 12) hour += 12;
      if (mark === 'am' && hour === 12) hour = 0;
      if (hour > 23 || minute > 59) return { ok: false, error: 'That clock time does not exist. Hours run 0 to 23.' };
      hasTime = true;
      used.push(tm[0]);
    }

    // Time span: "in a week", "in 3 days", "in 2 hours".
    var dm = /\bin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(minutes?|mins?|hours?|hrs?|days?|weeks?)\b/.exec(low);
    if (dm) {
      var n = NUM[dm[1]] || parseInt(dm[1], 10) || 1;
      var unit = dm[2];
      used.push(dm[0]);
      if (/^min/.test(unit)) start = new Date(now.getTime() + n * 60000);
      else if (/^h/.test(unit)) start = new Date(now.getTime() + n * 3600000);
      else if (/^d/.test(unit)) start = new Date(now.getTime() + n * 86400000);
      else start = new Date(now.getTime() + n * 7 * 86400000);
      if (!hasTime && /^[dw]/.test(unit)) {
        start.setHours(9, 0, 0, 0);
        if (start.getTime() <= now.getTime()) start = new Date(start.getTime() + 86400000);
      }
      hasDay = true;
    } else {
      var word = /\b(today|tomorrow|tonight|next week)\b/.exec(low);
      var dayName = null;
      DAYS.forEach(function (d) { if (!dayName && new RegExp('\\b' + d + '\\b').test(low)) dayName = d; });
      if (word) {
        used.push(word[0]);
        hasDay = true;
        var w = word[1];
        if (w === 'tomorrow') start.setDate(start.getDate() + 1);
        else if (w === 'next week') start.setDate(start.getDate() + 7);
        else if (w === 'tonight') {
          start.setHours(20, 0, 0, 0);
          if (hasTime) start.setHours(hour, minute, 0, 0);
          if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1);
        }
        if (w === 'tomorrow' || w === 'next week') start.setHours(9, 0, 0, 0);
      } else if (dayName) {
        used.push(dayName);
        hasDay = true;
        var target = DAYS.indexOf(dayName);
        var add = (target - now.getDay() + 7) % 7;
        start.setDate(start.getDate() + add);
        start.setHours(9, 0, 0, 0);
        if (add === 0 && start.getTime() <= now.getTime()) start.setDate(start.getDate() + 7);
      }
    }

    if (!hasDay) {
      start.setHours(hasTime ? hour : 9, hasTime ? minute : 0, 0, 0);
      if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1);
      if (!hasTime) {
        // A bare time-less reminder defaults to 09:00 tomorrow.
      }
    } else if (hasTime) {
      start.setHours(hour, minute, 0, 0);
      if (start.getTime() <= now.getTime() && !/next week|tomorrow|tonight/.test(low)) {
        // A named day or span that already passed rolls forward by a week for a weekday.
        if (!dm) start.setDate(start.getDate() + 7);
      }
    }

    if (start.getTime() <= now.getTime()) {
      start.setDate(start.getDate() + 1);
      start.setHours(9, 0, 0, 0);
    }

    var restText = raw;
    used.forEach(function (piece) {
      restText = restText.replace(new RegExp(piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
    });
    var task = restText
      .replace(/^\s*remind\s+me\s*/i, ' ')
      .replace(/^\s*on\s+/i, ' ')
      .replace(/^\s*(to|that)\s+/i, ' ')
      .replace(/^\s*[,;:–—-]+\s*/, '')
      .replace(/[\s,;:–—-]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (task.length < 2) return { ok: false, error: 'Add the task after the time, like "tomorrow at 9, run the tests".' };

    var action = actionFor(task);
    return {
      ok: true,
      due: start.toISOString(),
      task: task.slice(0, 300),
      prompt: raw.slice(0, 300),
      human: when(start) + ' · ' + task,
      sub: when(start) + ' (' + relative(start.getTime() - now.getTime()) + ')',
      action: action.key,
      actionLabel: action.label
    };
  }

  function dueNow(now) {
    var t = (now || Date.now());
    return rows().filter(function (r) { return !r.done && Date.parse(r.due) <= t; });
  }

  function notifyDue(list) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    list.forEach(function (r) {
      if (r.notified) return;
      try {
        var n = new Notification('Classic · due now', { body: r.task, tag: 'reminder-' + r.id, icon: 'favicon.png' });
        n.onclick = function () { window.focus(); n.close(); };
      } catch (e) { /* notifications can be blocked */ }
    });
  }

  function markDone(id) {
    var all = rows().map(function (r) { return r.id === id ? Object.assign({}, r, { done: true, doneAt: Date.now() }) : r; });
    save(all);
    paintBar();
  }

  function runAction(row) {
    markDone(row.id);
    var key = row.action;
    if (key === 'github') return openGithubSheet();
    if (key === 'publish') {
      if (C.Publish) return C.Publish.open('pr');
      return C.toast('Publishing did not open.');
    }
    if (key === 'settings') {
      if (C.Settings) return C.Settings.open('general');
      return C.toast('Settings did not open.');
    }
    if (key === 'arena') {
      if (C.Arena) return C.Arena.open();
      return C.toast('The arena did not open.');
    }
    if (key === 'schedules') {
      if (C.Schedules) return C.Schedules.open();
      return C.toast('Scheduled runs did not open.');
    }
    if (key === 'memory') {
      C.UI.showView('mem');
      return;
    }
    if (key !== 'chat') return;
    C.UI.showView('chat');
    var input = document.getElementById('in');
    if (input) {
      input.value = String(row.task || '').slice(0, 4000);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    }
  }

  function openGithubSheet() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'GitHub'));
    var connected = !!(window.GH && window.GH.on);
    sheet.appendChild(C.el('p', 'sd', connected
      ? 'Signed in to GitHub as ' + ((window.GH.user && window.GH.user.login) || 'your account') + '.'
      : 'This browser is not signed in to GitHub. Connect it to read repositories and prepare pull requests.'));
    var row = C.el('div', 'sact');
    if (connected) {
      var publish = C.el('button', 'btn', 'Open publishing');
      publish.type = 'button';
      publish.onclick = function () { C.UI.closeSheet(); if (C.Publish) C.Publish.open('pr'); };
      row.appendChild(publish);
    } else if (window.GH) {
      var connect = C.el('button', 'btn', 'Connect GitHub');
      connect.type = 'button';
      connect.onclick = function () { C.UI.closeSheet(); window.GH.login(); };
      row.appendChild(connect);
    }
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = C.UI.closeSheet;
    row.appendChild(close);
    sheet.appendChild(row);
  }

  function el(tag, cls, text) { return C.el(tag, cls, text); }

  function paintBar() {
    var bar = document.getElementById('remBar');
    var due = dueNow();
    if (!bar || !due.length) { if (bar) bar.classList.add('hide'); return; }
    bar.textContent = '';
    var head = el('div', 'rem-bar-head');
    head.appendChild(el('span', 'rem-bar-kicker mono', 'DUE NOW'));
    var open = el('button', 'linky', 'Open the list');
    open.type = 'button';
    open.onclick = function () { openScreen(); };
    head.appendChild(open);
    bar.appendChild(head);
    due.slice(0, 2).forEach(function (r) {
      var row = el('div', 'rem-bar-row');
      var copy = el('div', 'rem-bar-copy');
      copy.appendChild(el('b', null, r.task));
      copy.appendChild(el('span', 'hx-sub', 'Due ' + when(new Date(r.due))));
      row.appendChild(copy);
      if (r.action !== 'none') {
        var go = el('button', 'btn sm', r.actionLabel || 'Open');
        go.type = 'button';
        go.onclick = function () { runAction(r); };
        row.appendChild(go);
      }
      var x = el('button', 'iconbtn xs');
      x.type = 'button';
      x.innerHTML = C.iconHTML('x');
      x.title = 'Mark as done';
      x.onclick = function () { markDone(r.id); };
      row.appendChild(x);
      bar.appendChild(row);
    });
    if (due.length > 2) {
      var more = el('button', 'linky', (due.length - 2) + ' more are due');
      more.type = 'button';
      more.onclick = function () { openScreen(); };
      bar.appendChild(more);
    }
    bar.classList.remove('hide');
  }

  function check() {
    var due = dueNow();
    notifyDue(due);
    if (due.length) {
      var all = rows();
      var changed = false;
      due.forEach(function (r) {
        if (r.notified) return;
        var at = all.map(function (x) { return x.id === r.id ? Object.assign({}, x, { notified: true }) : x; });
        all = at;
        changed = true;
      });
      if (changed) save(all);
    }
    paintBar();
  }

  function persistDue(row, patch) {
    var all = rows().map(function (r) { return r.id === row.id ? Object.assign({}, r, patch) : r; });
    save(all);
    paintBar();
  }

  function editRow(host, row) {
    host.textContent = '';
    var wrap = el('div', 'rem-edit');
    var input = el('input', 'rem-edit-input');
    input.value = row.prompt || row.task;
    wrap.appendChild(input);
    var preview = el('p', 'mini', '');
    wrap.appendChild(preview);
    var actions = el('div', 'sact');
    var saveBtn = el('button', 'btn sm', 'Keep');
    saveBtn.type = 'button';
    var cancel = el('button', 'btn ghost sm', 'Leave it');
    cancel.type = 'button';
    actions.appendChild(saveBtn);
    actions.appendChild(cancel);
    wrap.appendChild(actions);
    host.appendChild(wrap);

    var parsed = null;
    function update() {
      parsed = parse(input.value);
      preview.textContent = parsed.ok ? parsed.sub + (parsed.actionLabel ? ' · ' + parsed.actionLabel : ' · shows the text only') : parsed.error;
      preview.className = 'mini ' + (parsed.ok ? 'sched-ok' : 'sched-bad');
      saveBtn.disabled = !parsed.ok;
    }
    input.oninput = update;
    update();
    saveBtn.onclick = function () {
      if (!parsed || !parsed.ok) return;
      persistDue(row, {
        task: parsed.task, prompt: parsed.prompt, due: parsed.due,
        action: parsed.action, actionLabel: parsed.actionLabel,
        done: false, notified: false, updated: Date.now()
      });
      openScreen();
      C.toast('Note updated.');
    };
    cancel.onclick = function () { openScreen(); };
    input.focus();
  }

  function formatDue(iso) {
    var d = new Date(iso);
    return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function openScreen(options) {
    var sheet = C.UI.openSheet();
    sheet.classList.add('rem-sheet');
    sheet.appendChild(el('h3', null, 'Timed notes'));
    sheet.appendChild(el('p', 'sd', 'Give a time and a task. Classic keeps both on this device and shows the task when it is due.'));

    var stateBox = el('div');
    sheet.appendChild(stateBox);

    var form = el('div', 'rem-form');
    var input = el('input', 'rem-input');
    input.placeholder = 'in three days, renew the domain';
    input.maxLength = 300;
    form.appendChild(input);
    var preview = el('p', 'mini', 'The due time shows here.');
    form.appendChild(preview);
    var actions = el('div', 'sact');
    var add = el('button', 'btn', 'Keep this note');
    add.type = 'button';
    add.disabled = true;
    actions.appendChild(add);
    var allBtn = el('button', 'btn ghost', 'See the full list');
    allBtn.type = 'button';
    allBtn.onclick = function () { openScreen(); };
    actions.appendChild(allBtn);
    form.appendChild(actions);
    sheet.appendChild(form);

    var limit = el('p', 'lm-foot', 'A page cannot wake itself while it is closed. Classic shows a due note the next time you open it, and as a notification while a tab or worker is still alive. It cannot promise the exact minute.');
    sheet.appendChild(limit);

    var listHost = el('div', 'rem-list');
    sheet.appendChild(listHost);

    var parsed = null;
    function update() {
      parsed = parse(input.value);
      if (!input.value.trim()) { preview.textContent = 'The due time shows here.'; preview.className = 'mini'; add.disabled = true; return; }
      preview.textContent = parsed.ok ? parsed.human + (parsed.actionLabel ? ' · ' + parsed.actionLabel : ' · shows the text only') : parsed.error;
      preview.className = 'mini ' + (parsed.ok ? 'sched-ok' : 'sched-bad');
      add.disabled = !parsed.ok;
    }
    input.oninput = update;

    add.onclick = function () {
      if (!parsed || !parsed.ok) return;
      var row = {
        id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        task: parsed.task, prompt: parsed.prompt, due: parsed.due,
        action: parsed.action, actionLabel: parsed.actionLabel,
        done: false, notified: false, created: Date.now()
      };
      save(rows().concat([row]));
      input.value = '';
      update();
      paintList();
      C.toast('Note saved on this device.');
    };

    function paintList() {
      listHost.textContent = '';
      var all = rows().slice().sort(function (a, b) {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return Date.parse(a.due) - Date.parse(b.due);
      });
      var openRows = all.filter(function (r) { return !r.done; });
      var doneRows = all.filter(function (r) { return r.done; }).slice(0, 10);
      listHost.appendChild(el('div', 'sectlabel mono', 'COMING UP'));
      if (!openRows.length) listHost.appendChild(el('p', 'mini', 'Nothing is due yet.'));
      openRows.forEach(function (r) {
        var item = el('div', 'rem-row');
        var copy = el('div', 'rem-copy');
        copy.appendChild(el('b', null, r.task));
        copy.appendChild(el('span', 'hx-sub', formatDue(r.due) + (r.actionLabel ? ' · ' + r.actionLabel : '') + (r.held ? ' · held in quiet hours' : '')));
        copy.appendChild(el('span', 'rem-note', 'Needs the tab open'));
        item.appendChild(copy);
        var acts = el('div', 'rem-acts');
        if (r.action !== 'none') {
          var go = el('button', 'btn ghost sm', 'Open');
          go.type = 'button';
          go.onclick = function () { runAction(r); };
          acts.appendChild(go);
        }
        var edit = el('button', 'linky', 'Edit');
        edit.type = 'button';
        edit.onclick = function () { editRow(item, r); };
        acts.appendChild(edit);
        var del = el('button', 'iconbtn xs');
        del.type = 'button';
        del.innerHTML = C.iconHTML('x');
        del.title = 'Remove this note';
        del.onclick = function () {
          save(rows().filter(function (x) { return x.id !== r.id; }));
          paintList();
          C.toast('Note removed.');
        };
        acts.appendChild(del);
        item.appendChild(acts);
        listHost.appendChild(item);
      });
      if (doneRows.length) {
        listHost.appendChild(el('div', 'sectlabel mono', 'FINISHED'));
        doneRows.forEach(function (r) {
          var item = el('div', 'rem-row done');
          var copy = el('div', 'rem-copy');
          copy.appendChild(el('b', null, r.task));
          copy.appendChild(el('span', 'hx-sub', formatDue(r.due)));
          item.appendChild(copy);
          var del = el('button', 'iconbtn xs');
          del.type = 'button';
          del.innerHTML = C.iconHTML('x');
          del.title = 'Remove this note';
          del.onclick = function () {
            save(rows().filter(function (x) { return x.id !== r.id; }));
            paintList();
          };
          item.appendChild(del);
          listHost.appendChild(item);
        });
      }
    }

    var notifyRow = el('div', 'sact');
    var notifyBtn = el('button', 'btn ghost sm', 'Turn on notifications');
    notifyBtn.type = 'button';
    notifyBtn.onclick = function () {
      if (!('Notification' in window)) { C.toast('This browser cannot show notifications.'); return; }
      Notification.requestPermission().then(function (p) {
        C.toast(p === 'granted' ? 'Notifications are on while Classic is open.' : 'Notifications are still off. Due notes show inside the app.');
      });
    };
    notifyRow.appendChild(notifyBtn);
    var close = el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = C.UI.closeSheet;
    notifyRow.appendChild(close);
    sheet.appendChild(notifyRow);

    paintList();
    update();
    if (options && options.focus) setTimeout(function () { input.focus(); }, 60);
  }

  function mountBar() {
    if (document.getElementById('remBar')) return;
    var bar = document.createElement('div');
    bar.id = 'remBar';
    bar.className = 'rem-bar hide';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    document.body.appendChild(bar);
  }

  function init() {
    mountBar();
    setTimeout(check, 800);
    setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
    window.addEventListener('focus', function () { setTimeout(check, 300); });
  }

  C.Reminders = { open: openScreen, parse: parse, check: check, due: dueNow, rows: rows };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})(window.C);
