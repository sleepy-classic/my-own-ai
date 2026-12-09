/* ============================================================
   classic / recap — the weekly recap (Stage 12, feature 20)
   In the app only, no email. Reads this browser's own history:
   chats in the last seven days, reminders, arena votes, schedules
   and installed skills. Nothing leaves the browser.
   ============================================================ */
(function (C) {
  'use strict';

  var WEEK = 7 * 86400000;

  function startOfWeek() {
    return Date.now() - WEEK;
  }

  function providerName(id) {
    if (!id) return 'Another model';
    var p = C.PROVIDERS && C.PROVIDERS[id];
    if (p && p.name) return p.name;
    if (id === 'openrouter') return 'OpenRouter';
    if (id === 'pollinations') return 'Pollinations';
    return id.charAt(0).toUpperCase() + id.slice(1);
  }

  function dayName(ts) {
    try { return new Date(ts).toLocaleDateString(undefined, { weekday: 'long' }); }
    catch (e) { return ''; }
  }

  function data() {
    var since = startOfWeek();
    var threads = C.load('threads', []);
    var out = {
      since: since,
      messages: 0,
      chats: 0,
      userMessages: 0,
      longest: null,
      top: null,
      providers: {},
      dayCounts: {},
      remindersDone: 0,
      arenaVotes: 0,
      schedules: 0,
      skills: 0
    };
    if (!Array.isArray(threads)) threads = [];

    threads.forEach(function (t) {
      var turns = Array.isArray(t.turns) ? t.turns : [];
      var recent = turns.filter(function (x) {
        return (x.role === 'user' || x.role === 'assistant') && Number(x.ts || 0) >= since;
      });
      if (!recent.length) return;
      out.chats++;
      out.messages += recent.length;
      recent.forEach(function (x) {
        if (x.role === 'user') out.userMessages++;
        if (x.role === 'assistant' && x.provider) {
          out.providers[x.provider] = (out.providers[x.provider] || 0) + 1;
        }
        if (x.ts) {
          var d = new Date(x.ts).toDateString();
          out.dayCounts[d] = (out.dayCounts[d] || 0) + 1;
        }
      });
      if (!out.longest || recent.length > out.longest.turns) {
        out.longest = { title: t.title || 'Untitled chat', turns: recent.length, id: t.id };
      }
    });

    var top = Object.keys(out.providers).sort(function (a, b) { return out.providers[b] - out.providers[a]; })[0];
    if (top) out.top = { id: top, name: providerName(top), count: out.providers[top] };

    var busiest = Object.keys(out.dayCounts).sort(function (a, b) { return out.dayCounts[b] - out.dayCounts[a]; })[0];
    if (busiest) out.busiest = { day: dayName(new Date(busiest).getTime()), count: out.dayCounts[busiest] };

    var reminders = C.load('reminders', []);
    if (Array.isArray(reminders)) {
      out.remindersDone = reminders.filter(function (r) { return r.done && Number(r.doneAt || 0) >= since; }).length;
    }
    var arena = C.load('arenaScores', {});
    if (arena && typeof arena === 'object') out.arenaVotes = Object.keys(arena).length;
    var schedules = C.load('schedulesLocal', []);
    if (Array.isArray(schedules)) out.schedules = schedules.length;
    if (C.Skills) out.skills = C.Skills.installed().length;

    var firstDay = new Date(since);
    out.from = firstDay.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    out.to = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return out;
  }

  function summary(d) {
    if (!d.messages) return 'No messages in the last seven days. Start a chat and this recap fills in.';
    var s = 'You sent ' + d.userMessages + ' message' + (d.userMessages === 1 ? '' : 's') +
      ' across ' + d.chats + ' chat' + (d.chats === 1 ? '' : 's') + ' this week.';
    if (d.top) s += ' ' + d.top.name + ' answered most often.';
    return s;
  }

  function row(box, label, value) {
    var r = C.el('div', 'recap-row');
    r.appendChild(C.el('span', 'recap-label', label));
    r.appendChild(C.el('b', null, String(value)));
    box.appendChild(r);
  }

  function open() {
    var d = data();
    var sheet = C.UI.openSheet();
    sheet.classList.add('recap-sheet');
    sheet.appendChild(C.el('h3', null, 'Weekly recap'));
    sheet.appendChild(C.el('p', 'sd', 'From this browser only, ' + d.from + ' to ' + d.to + '. Nothing is sent by email.'));

    var hero = C.el('div', 'recap-hero');
    hero.appendChild(C.el('b', null, d.messages ? String(d.messages) : '0'));
    hero.appendChild(C.el('span', null, d.messages === 1 ? 'message in 7 days' : 'messages in 7 days'));
    sheet.appendChild(hero);
    sheet.appendChild(C.el('p', 'recap-summary', summary(d)));

    if (d.messages) {
      var box = C.el('div', 'recap-rows');
      row(box, 'Chats', d.chats);
      if (d.top) row(box, 'Top model', d.top.name + ' · ' + d.top.count);
      if (d.busiest) row(box, 'Busiest day', d.busiest.day + ' · ' + d.busiest.count);
      if (d.longest) row(box, 'Longest chat', d.longest.title.slice(0, 40) + ' · ' + d.longest.turns);
      sheet.appendChild(box);
    }

    var extra = C.el('div', 'recap-rows');
    if (d.remindersDone) row(extra, 'Reminders done', d.remindersDone);
    if (d.arenaVotes) row(extra, 'Arena pairings', d.arenaVotes);
    if (d.schedules) row(extra, 'Schedules saved', d.schedules);
    if (d.skills) row(extra, 'Skills installed', d.skills);
    if (extra.childNodes.length) {
      sheet.appendChild(C.el('div', 'sectlabel mono', 'ALSO THIS WEEK'));
      sheet.appendChild(extra);
    }

    var foot = C.el('div', 'sact');
    var copy = C.el('button', 'btn ghost sm', 'Copy recap');
    copy.type = 'button';
    copy.onclick = function () {
      C.copy('Weekly recap (' + d.from + '–' + d.to + ')\n' + summary(d) +
        (d.top ? '\nTop model: ' + d.top.name : '') +
        (d.busiest ? '\nBusiest day: ' + d.busiest.day : '') +
        (d.remindersDone ? '\nReminders done: ' + d.remindersDone : ''));
      C.toast('Recap copied.');
    };
    foot.appendChild(copy);
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    foot.appendChild(close);
    sheet.appendChild(foot);
  }

  C.Recap = { open: open, data: data, summary: summary };
})(window.C);
