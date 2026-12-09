/* ============================================================
   classic / schedules — plain words to a stored schedule
   "every weekday at 8, summarise my feeds" becomes
   { days: [1..5], time: "08:00", task, timezone }.
   The row can go to Supabase (supabase/migrations/20261211_schedules.sql).
   Until that migration exists, the screen says so and keeps the
   schedule in this browser only.
   ============================================================ */
(function (C) {
  'use strict';

  var URL = 'https://lwxtgbleoysggleccprd.supabase.co';
  var KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
  var LOCAL = 'schedulesLocal';

  var DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var DAY_INDEX = {
    monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7
  };

  function rows() {
    var a = C.load(LOCAL, []);
    return Array.isArray(a) ? a : [];
  }
  function saveRows(a) { C.save(LOCAL, a); }

  var RUNS_SEEN = 'scheduleRunsSeen';

  function runsPath(limit) {
    return 'schedule_runs?select=id,task,text,model,error,created_at&order=created_at.desc&limit=' + limit;
  }

  function newestRun(list) {
    return list && list[0] && list[0].created_at ? list[0].created_at : '';
  }

  function markRunsSeen(list) {
    var latest = newestRun(list);
    if (latest) C.save(RUNS_SEEN, latest);
  }

  function timeOf(iso) {
    try {
      return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function showRunBar(fresh) {
    var old = document.getElementById('bgBar');
    if (old) old.remove();
    var bar = C.el('div', 'rem-bar bg-bar');
    bar.id = 'bgBar';
    var head = C.el('div', 'rem-bar-head');
    head.appendChild(C.el('span', 'rem-bar-kicker', 'SCHEDULED RUNS'));
    var dismiss = C.el('button', 'linky', 'Hide');
    dismiss.type = 'button';
    head.appendChild(dismiss);
    bar.appendChild(head);
    var row = C.el('div', 'rem-bar-row');
    var copy = C.el('div', 'rem-bar-copy');
    copy.appendChild(C.el('b', null, fresh.length === 1 ? 'One run is ready' : fresh.length + ' runs are ready'));
    copy.appendChild(C.el('span', 'hx-sub', 'It ran while the app was closed.'));
    row.appendChild(copy);
    var open = C.el('button', 'btn sm', 'Read it');
    open.type = 'button';
    open.onclick = function () { bar.remove(); C.Schedules.open(); };
    row.appendChild(open);
    var x = C.el('button', 'iconbtn xs');
    x.type = 'button';
    x.innerHTML = C.iconHTML('x');
    x.title = 'Hide';
    x.onclick = function () { bar.remove(); };
    dismiss.onclick = function () { bar.remove(); };
    row.appendChild(x);
    bar.appendChild(row);
    document.body.appendChild(bar);
    var rem = document.getElementById('remBar');
    if (rem && !rem.classList.contains('hide')) {
      bar.style.top = (rem.getBoundingClientRect().bottom + 8) + 'px';
    }
  }

  function boot() {
    if (!C.Auth || typeof C.Auth.current !== 'function' || !C.Auth.current()) return;
    rest(runsPath(5)).then(function (data) {
      var list = Array.isArray(data) ? data : [];
      if (!list.length) return;
      var seen = C.load(RUNS_SEEN, '');
      var fresh = list.filter(function (r) { return String(r.created_at || '') > seen; });
      if (fresh.length) showRunBar(fresh);
    }).catch(function () { });
  }

  function tz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
    catch (e) { return 'UTC'; }
  }

  function daysLabel(days) {
    var d = days.slice().sort(function (a, b) { return a - b; });
    if (d.length === 7) return 'Each day';
    if (d.join(',') === '1,2,3,4,5') return 'Weekdays';
    if (d.join(',') === '6,7') return 'Weekends';
    if (d.length === 1) return 'Each ' + DAY_NAMES[d[0]];
    return d.map(function (n) { return DAY_NAMES[n].slice(0, 3); }).join(', ');
  }

  function parse(input) {
    var raw = String(input || '').trim();
    if (!raw) return { ok: false, error: 'Say when to run it, and what to run.' };
    var low = raw.toLowerCase();
    var days = null;
    if (/\bweekdays?\b/.test(low)) days = [1, 2, 3, 4, 5];
    else if (/\bweekends?\b/.test(low)) days = [6, 7];
    else if (/\b(every\s+day|daily)\b/.test(low)) days = [1, 2, 3, 4, 5, 6, 7];
    else {
      var found = [];
      Object.keys(DAY_INDEX).forEach(function (name) {
        if (new RegExp('\\b' + name + '\\b').test(low)) found.push(DAY_INDEX[name]);
      });
      if (found.length) days = found.filter(function (v, i) { return found.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    }
    if (!days) return { ok: false, error: 'Name the days: "every day", "weekdays" or a day.' };

    var m = /\b(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/.exec(low);
    if (!m) return { ok: false, error: 'Add a clock time, like "at 8" or "at 18:30".' };
    var h = parseInt(m[1], 10);
    var min = m[2] ? parseInt(m[2], 10) : 0;
    var mark = m[3] || '';
    if (mark === 'pm' && h < 12) h += 12;
    if (mark === 'am' && h === 12) h = 0;
    if (mark === 'pm' && h === 24) h = 12;
    if (h > 23 || min > 59) return { ok: false, error: 'That clock time does not exist. Hours run 0 to 23.' };
    var time = (h < 10 ? '0' : '') + h + ':' + (min < 10 ? '0' : '') + min;

    var rest = raw.slice(m.index + m[0].length).replace(/^[\s,;:–—-]+/, '').replace(/[\s,;:]+$/, '').trim();
    var task = rest;
    if (!task) {
      task = raw.replace(/\b(every|daily|at|day|days|weekdays?|weekends?)\b/gi, ' ')
        .replace(/\b(monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat|sunday|sun)\b/gi, ' ')
        .replace(/\b\d{1,2}(:\d{2})?\s*(am|pm)?\b/gi, ' ')
        .replace(/[\s,;:]+/g, ' ')
        .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '');
    }
    if (task.length < 3) return { ok: false, error: 'Add the task after the time, like "sum up my inbox".' };

    return {
      ok: true,
      days: days,
      time: time,
      task: task.slice(0, 2000),
      prompt: raw.slice(0, 2000),
      timezone: tz(),
      human: daysLabel(days) + ' at ' + time + ' · ' + task
    };
  }

  function token() {
    return C.Auth && C.Auth.getAccessToken ? C.Auth.getAccessToken() : Promise.resolve(null);
  }

  function rest(path, options) {
    options = options || {};
    return token().then(function (jwt) {
      if (!jwt) throw new Error('Sign in first.');
      var headers = { apikey: KEY, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' };
      if (options.prefer) headers.Prefer = options.prefer;
      return fetch(URL + '/rest/v1/' + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined
      }).then(function (r) {
        return r.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (!r.ok) {
            var err = new Error((data && (data.message || data.details)) || ('Supabase returned HTTP ' + r.status + '.'));
            err.status = r.status;
            err.code = data && data.code;
            throw err;
          }
          return data;
        });
      });
    });
  }

  function probe() {
    if (!C.Auth || typeof C.Auth.current !== 'function' || !C.Auth.current()) {
      return Promise.resolve({ state: 'no-account' });
    }
    return rest('schedules?select=id&limit=1').then(function () {
      return { state: 'ready' };
    }).catch(function (error) {
      var text = String(error.message || '') + ' ' + String(error.code || '');
      if (error.code === 'PGRST205' || /could not find the table|does not exist|relation .*schedules/i.test(text)) {
        return { state: 'missing' };
      }
      if (error.status === 401 || /jwt|session|sign in/i.test(text)) return { state: 'no-account' };
      return { state: 'error', message: error.message || 'The Supabase check did not finish.' };
    });
  }

  function setupText() {
    return [
      '1. Open the Supabase dashboard for this Classic project.',
      '2. Open SQL Editor, start a query and run supabase/migrations/20261211_schedules.sql once.',
      '3. Optional: save the Vault secrets classic_worker_url and classic_worker_key.',
      '4. Under Database, open Cron Jobs. classic-schedules runs every five minutes.',
      '5. Reload Classic and open this screen again.'
    ].join('\n');
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.add('sched-sheet');
    sheet.appendChild(C.el('h3', null, 'Scheduled runs'));
    sheet.appendChild(C.el('p', 'sd', 'Say the time and the task in your own words. Classic keeps both, and the Supabase worker can run them for you.'));

    var state = { backend: 'checking', message: '', remote: [], local: rows(), runs: [] };
    var statusBox = C.el('div', 'sched-state');
    var formBox = C.el('div', 'sched-form');
    var listBox = C.el('div', 'sched-list');
    var runsBox = C.el('div', 'sched-runs');
    sheet.appendChild(statusBox);
    sheet.appendChild(formBox);
    sheet.appendChild(listBox);
    sheet.appendChild(runsBox);

    function paintRuns() {
      runsBox.textContent = '';
      runsBox.appendChild(C.el('div', 'sectlabel mono', 'RUN BY THE WORKER'));
      var list = state.runs || [];
      if (!list.length) {
        runsBox.appendChild(C.el('p', 'mini', 'The worker has not run anything yet. After it is deployed it runs due schedules every five minutes.'));
        return;
      }
      list.forEach(function (r) {
        var item = C.el('div', 'sched-row sched-run');
        var copy = C.el('div', 'sched-copy');
        var top = C.el('div', 'sched-run-top');
        top.appendChild(C.el('b', null, r.task));
        top.appendChild(C.el('span', 'sched-pill', 'WORKER'));
        copy.appendChild(top);
        copy.appendChild(C.el('span', 'hx-sub', timeOf(r.created_at) + (r.model ? ' · ' + r.model : '')));
        if (r.error) copy.appendChild(C.el('p', 'mini sched-bad', r.error));
        if (r.text) {
          var details = C.el('details', 'sched-reply');
          details.appendChild(C.el('summary', null, 'Read the answer'));
          details.appendChild(C.el('div', 'sched-reply-text', r.text));
          copy.appendChild(details);
        }
        item.appendChild(copy);
        runsBox.appendChild(item);
      });
    }

    function loadRuns() {
      rest(runsPath(12)).then(function (data) {
        state.runs = Array.isArray(data) ? data : [];
        paintRuns();
        markRunsSeen(state.runs);
      }).catch(function () {
        state.runs = [];
        paintRuns();
      });
    }

    function paintStatus() {
      statusBox.textContent = '';
      var card = C.el('div', 'sched-banner ' + state.backend);
      var head = C.el('div', 'sched-banner-head');
      var dot = C.el('i', 'sched-dot');
      head.appendChild(dot);
      var title = C.el('b', null,
        state.backend === 'ready' ? 'Supabase is connected'
          : state.backend === 'checking' ? 'Checking the Supabase project…'
          : state.backend === 'missing' ? 'Not set up on this project'
          : state.backend === 'error' ? 'The Supabase check did not finish'
          : 'Not set up on this project');
      head.appendChild(title);
      card.appendChild(head);
      var text = state.backend === 'ready'
        ? 'Each new schedule is also sent to Supabase, so the worker can run it.'
        : state.backend === 'checking'
        ? 'Classic is looking for the schedules table in this Supabase project.'
        : state.backend === 'error'
        ? state.message
        : 'This Supabase project has no schedules table and no cron job. A schedule you add now stays on this device and does not run while the app is closed.';
      card.appendChild(C.el('p', null, text));
      statusBox.appendChild(card);

      if (state.backend === 'missing' || state.backend === 'no-account') {
        var details = C.el('details', 'sched-steps');
        details.appendChild(C.el('summary', null, 'See the setup steps'));
        var pre = C.el('pre', 'sched-code', setupText());
        details.appendChild(pre);
        var row = C.el('div', 'sact');
        var copy = C.el('button', 'btn ghost sm', 'Copy these steps');
        copy.type = 'button';
        copy.onclick = function () { C.copy(setupText()); };
        var again = C.el('button', 'btn ghost sm', 'Check the connection');
        again.type = 'button';
        again.onclick = check;
        row.appendChild(copy);
        row.appendChild(again);
        details.appendChild(row);
        statusBox.appendChild(details);
      }
    }

    function paintForm() {
      formBox.textContent = '';
      formBox.appendChild(C.el('label', 'fl', 'Say it plainly'));
      var input = C.el('input', 'sched-input');
      input.placeholder = 'weekdays at 8, sum up my inbox';
      input.maxLength = 300;
      formBox.appendChild(input);
      var preview = C.el('p', 'mini', 'The saved time shows here.');
      formBox.appendChild(preview);
      var row = C.el('div', 'sact');
      var save = C.el('button', 'btn', 'Keep this schedule');
      save.type = 'button';
      save.disabled = true;
      row.appendChild(save);
      formBox.appendChild(row);

      var parsed = null;
      function update() {
        parsed = parse(input.value);
        if (!input.value.trim()) {
          preview.textContent = 'The saved time shows here.';
          preview.className = 'mini';
          save.disabled = true;
          return;
        }
        if (!parsed.ok) {
          preview.textContent = parsed.error;
          preview.className = 'mini sched-bad';
          save.disabled = true;
          return;
        }
        preview.textContent = parsed.human + ' · ' + parsed.timezone;
        preview.className = 'mini sched-ok';
        save.disabled = false;
      }
      input.oninput = update;

      save.onclick = function () {
        if (!parsed || !parsed.ok) return;
        save.disabled = true;
        var item = {
          id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          prompt: parsed.prompt, task: parsed.task, days: parsed.days,
          time: parsed.time, timezone: parsed.timezone, human: parsed.human,
          enabled: true, created: Date.now(), remote: false
        };
        state.local = rows().concat([item]);
        saveRows(state.local);
        input.value = '';
        update();
        paintList();
        C.toast('Saved on this device.');
        if (state.backend !== 'ready') return;
        var user = C.Auth.current();
        if (!user || !user.id) return;
        rest('schedules', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            user_id: user.id,
            prompt: item.prompt,
            task: item.task,
            days: item.days,
            time_of_day: item.time + ':00',
            timezone: item.timezone,
            enabled: true
          }
        }).then(function (data) {
          var remoteId = data && data[0] ? data[0].id : '';
          state.local = rows().map(function (r) { return r.id === item.id ? Object.assign({}, r, { remote: true, remoteId: remoteId }) : r; });
          saveRows(state.local);
          paintList();
          C.toast('Also saved to Supabase.');
        }).catch(function (error) {
          C.toast('Kept here only. Supabase said: ' + (error.message || 'the request failed'));
        });
      };

      function paintList() {
        listBox.textContent = '';
        listBox.appendChild(C.el('div', 'sectlabel mono', 'WHAT YOU SCHEDULED'));
        var all = rows();
        var remoteRows = state.remote || [];
        if (!all.length && !remoteRows.length) {
          listBox.appendChild(C.el('p', 'mini', 'Nothing scheduled yet. Add the first one above.'));
          return;
        }
        all.forEach(function (r) {
          var item = C.el('div', 'sched-row');
          var copy = C.el('div', 'sched-copy');
          copy.appendChild(C.el('b', null, r.human || (r.task + ' · ' + r.time)));
          copy.appendChild(C.el('span', 'hx-sub', (r.timezone || 'UTC') + ' · ' + (r.remote ? 'kept by Supabase' : 'this device only')));
          item.appendChild(copy);
          var del = C.el('button', 'iconbtn xs');
          del.type = 'button';
          del.innerHTML = C.iconHTML('x');
          del.title = 'Remove this schedule';
          del.onclick = function () {
            state.local = rows().filter(function (x) { return x.id !== r.id; });
            saveRows(state.local);
            if (r.remote && r.remoteId && state.backend === 'ready') {
              rest('schedules?id=eq.' + encodeURIComponent(r.remoteId), { method: 'DELETE' }).catch(function () { });
            }
            paintList();
            C.toast('Schedule removed.');
          };
          item.appendChild(del);
          listBox.appendChild(item);
        });
        remoteRows.forEach(function (r) {
          if (all.some(function (x) { return x.remoteId === r.id; })) return;
          var item = C.el('div', 'sched-row');
          var copy = C.el('div', 'sched-copy');
          copy.appendChild(C.el('b', null, r.task));
          copy.appendChild(C.el('span', 'hx-sub', 'Supabase · ' + (r.time_of_day || '').slice(0, 5) + ' · ' + ((r.days || []).join(','))));
          item.appendChild(copy);
          item.appendChild(C.el('span', 'sched-pill', 'SYNCED'));
          listBox.appendChild(item);
        });
      }
      paintList();
      if (state.paintList) state.paintList = paintList;
      formBox._paintList = paintList;
      setTimeout(function () { input.focus(); }, 60);
    }

    function paintList() {
      if (formBox._paintList) formBox._paintList();
    }

    function check() {
      state.backend = 'checking';
      paintStatus();
      probe().then(function (result) {
        state.backend = result.state;
        state.message = result.message || '';
        paintStatus();
        if (result.state === 'ready') {
          rest('schedules?select=id,task,time_of_day,days,timezone&order=created_at.desc&limit=20')
            .then(function (data) { state.remote = Array.isArray(data) ? data : []; paintList(); })
            .catch(function () { });
          loadRuns();
        }
      });
    }

    paintStatus();
    paintForm();
    paintRuns();
    check();
  }

  C.Schedules = { open: open, parse: parse, probe: probe, boot: boot, runsPath: runsPath };
})(window.C);
