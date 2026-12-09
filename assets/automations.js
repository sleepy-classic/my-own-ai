(function (C) {
  'use strict';

  var S = C.state;
  var el = C.el;
  var KEY = 'tasks';

  function store() {
    var a = C.load(KEY, null);
    return a && typeof a === 'object' ? a : { reminders: [], checklist: [], lastCheck: '' };
  }
  function save(v) { C.save(KEY, v); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function clockText(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function dayKey(d) {
    var x = d || new Date();
    return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  }

  function notify(title, body) {
    try {
      if (!('Notification' in window)) return false;
      if (Notification.permission !== 'granted') return false;
      new Notification(title, { body: body, icon: 'favicon.png' });
      return true;
    } catch (e) { return false; }
  }

  function askPermission() {
    if (!('Notification' in window)) {
      C.toast('This browser has no notifications');
      return;
    }
    if (Notification.permission === 'granted') {
      C.toast('Notifications are already on');
      notify('Classic', 'Notifications are on. Reminders will appear here.');
      return;
    }
    if (Notification.permission === 'denied') {
      C.toast('Notifications are blocked — allow them in Settings');
      return;
    }
    Notification.requestPermission().then(function (state) {
      C.toast(state === 'granted' ? 'Notifications are on' : 'Notifications stayed off');
      if (state === 'granted') notify('Classic', 'Notifications are on.');
    });
  }

  function addReminder() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Remind me'));
    sheet.appendChild(el('p', 'sd', 'A reminder fires while Classic is open in a tab. A closed web page cannot run timers, so closed-app reminders need a server or a system alarm.'));
    sheet.appendChild(el('label', 'fl', 'What should Classic remind you about?'));
    var what = el('input');
    what.placeholder = 'Check the deploy, drink water, call Alex…';
    sheet.appendChild(what);
    sheet.appendChild(el('label', 'fl', 'How long from now?'));
    var picks = el('div', 'bg-picks');
    var minutes = 60;
    [['15 min', 15], ['30 min', 30], ['1 hour', 60], ['3 hours', 180], ['Tomorrow', 1440]].forEach(function (o) {
      var b = el('button', 'st-row');
      b.type = 'button';
      var t = el('div', 'st-txt');
      t.appendChild(el('b', null, o[0]));
      b.appendChild(t);
      if (o[1] === minutes) b.classList.add('on');
      b.onclick = function () {
        minutes = o[1];
        Array.prototype.forEach.call(picks.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
      picks.appendChild(b);
    });
    sheet.appendChild(picks);
    var row = el('div', 'sact');
    var add = el('button', 'btn sm', 'Add reminder');
    add.onclick = function () {
      var text = what.value.trim();
      if (!text) { what.focus(); return; }
      var v = store();
      v.reminders.push({ id: 'r' + Date.now(), text: text, at: Date.now() + minutes * 60000, done: false });
      save(v);
      C.UI.closeSheet();
      C.toast('Reminder set for ' + clockText(Date.now() + minutes * 60000));
      tick();
      render();
    };
    row.appendChild(add);
    sheet.appendChild(row);
    what.focus();
  }

  function tick() {
    var v = store();
    var now = Date.now();
    var changed = false;
    v.reminders.forEach(function (r) {
      if (r.done || r.at > now) return;
      r.done = true;
      changed = true;
      notify('Classic reminder', r.text);
      C.toast('Reminder: ' + r.text);
    });
    if (changed) save(v);
  }

  function addChecklistItem() {
    var name = prompt('What should be on your daily checklist?');
    if (!name || !name.trim()) return;
    var v = store();
    v.checklist.push({ id: 'c' + Date.now(), text: name.trim() });
    save(v);
    render();
  }

  function render() {
    var host = C.$('#automationBody');
    if (!host) return;
    host.textContent = '';
    var v = store();
    var today = dayKey();
    if (v.lastCheck !== today) {
      v.lastCheck = today;
      v.checks = {};
      save(v);
      notify('Your daily checklist', 'Open Classic and tick today’s list.');
    }

    host.appendChild(el('div', 'st-cat', 'NOTIFICATIONS'));
    var nrow = el('button', 'st-row');
    nrow.type = 'button';
    var ntxt = el('div', 'st-txt');
    ntxt.appendChild(el('b', null, 'Notifications'));
    var allowed = 'Notification' in window && Notification.permission === 'granted';
    ntxt.appendChild(el('span', 'hx-sub', allowed ? 'on — reminders appear when they land' : 'off — turn on to get a ping'));
    nrow.appendChild(ntxt);
    nrow.appendChild(el('span', 'st-pill' + (allowed ? ' ok' : ''), allowed ? 'ON' : 'OFF'));
    nrow.onclick = askPermission;
    host.appendChild(nrow);

    host.appendChild(el('div', 'st-cat', 'REMINDERS'));
    var active = v.reminders.filter(function (r) { return !r.done; }).sort(function (a, b) { return a.at - b.at; });
    if (!active.length) host.appendChild(el('p', 'mini', 'No reminders yet. Add one with any delay.'));
    active.forEach(function (r) {
      var row = el('div', 'st-row');
      var txt = el('div', 'st-txt');
      txt.appendChild(el('b', null, r.text));
      txt.appendChild(el('span', 'hx-sub', clockText(r.at) + ' · ' + (Math.max(0, Math.round((r.at - Date.now()) / 60000)) + ' min left')));
      row.appendChild(txt);
      var x = el('button', 'iconbtn xs');
      x.type = 'button';
      x.innerHTML = C.iconHTML('x');
      x.title = 'Cancel reminder';
      x.onclick = function () {
        var s = store();
        s.reminders = s.reminders.filter(function (y) { return y.id !== r.id; });
        save(s);
        render();
      };
      row.appendChild(x);
      host.appendChild(row);
    });
    var adr = el('div', 'sact');
    var ard = el('button', 'btn sm', 'Add reminder');
    ard.onclick = addReminder;
    adr.appendChild(ard);
    host.appendChild(adr);

    host.appendChild(el('div', 'st-cat', 'DAILY CHECKLIST'));
    var checks = v.checks || {};
    if (!v.checklist.length) host.appendChild(el('p', 'mini', 'Add items you want to tick off every day.'));
    v.checklist.forEach(function (item) {
      var on = !!checks[item.id];
      var row = el('button', 'st-row' + (on ? ' on' : ''));
      row.type = 'button';
      var txt = el('div', 'st-txt');
      txt.appendChild(el('b', null, (on ? '✓ ' : '') + item.text));
      txt.appendChild(el('span', 'hx-sub', on ? 'done today' : 'not yet today'));
      row.appendChild(txt);
      row.onclick = function () {
        var s = store();
        s.checks = s.checks || {};
        if (s.checks[item.id]) delete s.checks[item.id];
        else s.checks[item.id] = 1;
        s.lastCheck = dayKey();
        save(s);
        render();
      };
      host.appendChild(row);
    });
    var cdr = el('div', 'sact');
    var cadd = el('button', 'btn ghost sm', 'Add checklist item');
    cadd.onclick = addChecklistItem;
    cdr.appendChild(cadd);
    host.appendChild(cdr);

    host.appendChild(el('p', 'mini', 'Reminders and the daily checklist live on this device. A web page cannot run timers and notifications while it is closed: keep a Classic tab open, or add this site to your Home Screen so iOS can show the notification when you reopen it.'));
  }

  function open() {
    var sheet = C.UI.openSheet();
    var head = el('div', 'pf-head');
    var mark = el('div', 'pf-av');
    mark.innerHTML = C.iconHTML('bolt');
    head.appendChild(mark);
    var info = el('div', 'pf-info');
    info.appendChild(el('b', null, 'Automations'));
    info.appendChild(el('span', 'hx-sub', 'reminders and a daily checklist'));
    head.appendChild(info);
    var x = el('button', 'iconbtn xs');
    x.type = 'button';
    x.innerHTML = C.iconHTML('x');
    x.title = 'Close';
    x.onclick = C.UI.closeSheet;
    head.appendChild(x);
    sheet.appendChild(head);
    var plain = el('div', 'sact');
    var toReminders = el('button', 'btn ghost sm', 'Plain-word reminders');
    toReminders.type = 'button';
    toReminders.onclick = function () {
      C.UI.closeSheet();
      if (C.Reminders) C.Reminders.open({ focus: true });
    };
    plain.appendChild(toReminders);
    sheet.appendChild(plain);
    var body = el('div');
    body.id = 'automationBody';
    sheet.appendChild(body);
    render();
  }

  function init() {
    setInterval(tick, 20000);
    setTimeout(tick, 1200);
  }

  C.Automations = { open: open, render: render, tick: tick, init: init, notify: notify };
})(window.C);
