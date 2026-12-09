/* ============================================================
   classic / skills — the curated skill gallery (Stage 12, feature 7)
   A short fixed list, no public submissions. One tap installs a skill.
   An installed skill is a ready prompt: "Use" puts it in the message box.
   Everything stays in this browser under skillsInstalled.
   ============================================================ */
(function (C) {
  'use strict';

  var STORE = 'skillsInstalled';

  var CATALOG = [
    {
      id: 'review', name: 'Code check', ic: 'code',
      what: 'Finds the bugs that would break the code you paste, worst first.',
      prompt: 'Look at the code I paste next. Name the bugs that would really break it, worst first, and give the line for each one. Then show the smallest change that fixes each bug. Do not rewrite the file.'
    },
    {
      id: 'release', name: 'What changed', ic: 'file',
      what: 'Turns a list of changes into notes a user can read.',
      prompt: 'Take the changes I paste next and write notes for the people who use the app. One short heading, then a few plain lines about what is different for them. Leave the internal detail out.'
    },
    {
      id: 'debug', name: 'Find the fault', ic: 'warn',
      what: 'Asks for the error, then checks one cause and fixes it.',
      prompt: 'Help me find a fault. Ask for the exact error text and the smallest example if I have not given them. Give the most likely cause, one test that proves it, and a fix for it.'
    },
    {
      id: 'landing', name: 'Page words', ic: 'globe',
      what: 'Writes the words for one page, from the headline to the button.',
      prompt: 'Write the words for one page about this product. Give a headline, one short line under it, three short blocks and one button. Use real text only, no placeholders.'
    },
    {
      id: 'brief', name: 'Meeting plan', ic: 'file',
      what: 'Sets the agenda, the questions and the call to make at the end.',
      prompt: 'Plan a short meeting on this subject. Give three agenda lines, four questions to ask, and the one decision the group must make before the meeting ends.'
    },
    {
      id: 'study', name: 'Learn it', ic: 'brain',
      what: 'Teaches one topic in plain words, then tests you on it.',
      prompt: 'Teach me this topic in plain words. Start with the core idea, show one worked example, then ask me five questions and put the answers at the end.'
    },
    {
      id: 'reply', name: 'Answer this', ic: 'chat',
      what: 'Writes a calm answer to a message you paste.',
      prompt: 'Write an answer to the message I paste next. Keep it calm and plain, reply to every question in it, and say what happens next. Do not pad it.'
    },
    {
      id: 'tidy', name: 'Clean table', ic: 'grid',
      what: 'Turns messy pasted data into one clean table.',
      prompt: 'Turn the data I paste next into one table. Use short column names, one row per item, and mark any value you had to guess.'
    }
  ];

  function installed() {
    var a = C.load(STORE, []);
    return Array.isArray(a) ? a.filter(function (id) { return CATALOG.some(function (s) { return s.id === id; }); }) : [];
  }
  function has(id) { return installed().indexOf(id) !== -1; }
  function install(id) {
    if (!CATALOG.some(function (s) { return s.id === id; })) return false;
    if (has(id)) return true;
    C.save(STORE, installed().concat([id]));
    return true;
  }
  function remove(id) {
    C.save(STORE, installed().filter(function (x) { return x !== id; }));
  }
  function byId(id) {
    return CATALOG.filter(function (s) { return s.id === id; })[0] || null;
  }

  function use(id) {
    var skill = byId(id);
    if (!skill) return;
    C.UI.closeSheet();
    C.UI.showView('chat');
    var input = document.getElementById('in');
    if (input) {
      input.value = skill.prompt + '\n\n';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { }
    }
    C.toast('Ready in the message box.');
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.add('skills-sheet');
    sheet.appendChild(C.el('h3', null, 'Ready skills'));
    sheet.appendChild(C.el('p', 'sd', 'A short shelf, picked for Classic. No public uploads. Add one with a tap, then use it here.'));

    var mine = installed();
    if (mine.length) {
      sheet.appendChild(C.el('div', 'sectlabel mono', 'ON YOUR SHELF'));
      mine.forEach(function (id) {
        var skill = byId(id);
        var row = C.el('div', 'skill-row');
        var copy = C.el('div', 'skill-copy');
        copy.appendChild(C.el('b', null, skill.name));
        copy.appendChild(C.el('span', 'hx-sub', skill.what));
        row.appendChild(copy);
        var acts = C.el('div', 'skill-acts');
        var useBtn = C.el('button', 'btn sm', 'Use');
        useBtn.type = 'button';
        useBtn.onclick = function () { use(id); };
        var rm = C.el('button', 'linky', 'Remove');
        rm.type = 'button';
        rm.onclick = function () {
          remove(id);
          C.toast('Taken off the shelf.');
          open();
        };
        acts.appendChild(useBtn);
        acts.appendChild(rm);
        row.appendChild(acts);
        sheet.appendChild(row);
      });
    }

    sheet.appendChild(C.el('div', 'sectlabel mono', 'EVERY SKILL'));
    CATALOG.forEach(function (skill) {
      var card = C.el('div', 'skill-card' + (has(skill.id) ? ' on' : ''));
      var head = C.el('div', 'skill-head');
      var ic = C.el('span', 'skill-ic');
      ic.innerHTML = C.iconHTML(skill.ic);
      head.appendChild(ic);
      head.appendChild(C.el('b', null, skill.name));
      if (has(skill.id)) head.appendChild(C.el('span', 'skill-pill', 'ADDED'));
      card.appendChild(head);
      card.appendChild(C.el('p', 'skill-what', skill.what));
      var row = C.el('div', 'sact');
      var installBtn = C.el('button', has(skill.id) ? 'btn ghost sm' : 'btn sm', has(skill.id) ? 'Added' : 'Add');
      installBtn.type = 'button';
      installBtn.disabled = has(skill.id);
      installBtn.onclick = function () {
        install(skill.id);
        C.toast(skill.name + ' is on your shelf.');
        open();
      };
      row.appendChild(installBtn);
      if (has(skill.id)) {
        var go = C.el('button', 'btn ghost sm', 'Use it');
        go.type = 'button';
        go.onclick = function () { use(skill.id); };
        row.appendChild(go);
      }
      card.appendChild(row);
      sheet.appendChild(card);
    });

    var foot = C.el('div', 'sact');
    var close = C.el('button', 'btn ghost', 'Done');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    foot.appendChild(close);
    sheet.appendChild(foot);
  }

  C.Skills = { open: open, catalog: CATALOG, installed: installed, install: install, remove: remove, has: has, use: use };
})(window.C);
