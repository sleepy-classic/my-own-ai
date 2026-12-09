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
      id: 'review', name: 'Code review', ic: 'code',
      what: 'Reads a file or a diff and lists bugs, risks and the order to fix them.',
      prompt: 'Review the code I paste next. List real bugs first, then risks, then a short fix order. Quote the line for each point. Do not rewrite the whole file.'
    },
    {
      id: 'release', name: 'Release notes', ic: 'file',
      what: 'Turns a list of changes into short release notes a person can read.',
      prompt: 'Write release notes from the changes I paste next. Use one short heading, then plain bullets. Say what changed for the person who uses the app, not how it was built.'
    },
    {
      id: 'debug', name: 'Debug helper', ic: 'warn',
      what: 'Asks for the error and the smallest example, then finds the cause.',
      prompt: 'Help me debug this. First ask for the exact error text and the smallest example if I did not give them. Then give the most likely cause and one test that proves it.'
    },
    {
      id: 'landing', name: 'Landing page', ic: 'globe',
      what: 'Writes one landing page with real copy and a clear next step.',
      prompt: 'Write a landing page for this product. Give a headline, one short subhead, three benefit blocks and one call to action. Real copy only, no placeholders.'
    },
    {
      id: 'brief', name: 'Meeting brief', ic: 'file',
      what: 'Makes a short agenda, the questions to ask and the decision to reach.',
      prompt: 'Make a meeting brief for this topic. Give a three-line agenda, four questions to ask and the one decision the meeting must reach. Keep it short.'
    },
    {
      id: 'study', name: 'Study guide', ic: 'brain',
      what: 'Explains a topic in plain words with one example and a short quiz.',
      prompt: 'Teach me this topic. Explain it in plain words, give one worked example, then five quiz questions with answers at the end.'
    },
    {
      id: 'reply', name: 'Email reply', ic: 'chat',
      what: 'Writes a calm, clear reply to a message you paste.',
      prompt: 'Write a reply to the message I paste next. Keep it calm and clear, answer every question, and say what happens next. No filler.'
    },
    {
      id: 'tidy', name: 'Tidy data', ic: 'grid',
      what: 'Turns messy pasted data into a clean table with short column names.',
      prompt: 'Turn the data I paste next into one clean table. Use short column names, one row per item, and note any value you had to guess.'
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
    C.toast('Skill ready in the message box.');
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.add('skills-sheet');
    sheet.appendChild(C.el('h3', null, 'Skill gallery'));
    sheet.appendChild(C.el('p', 'sd', 'A short list chosen by Classic. No public submissions. Install a skill with one tap, then use it from here.'));

    var mine = installed();
    if (mine.length) {
      sheet.appendChild(C.el('div', 'sectlabel mono', 'INSTALLED'));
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
          C.toast('Skill removed.');
          open();
        };
        acts.appendChild(useBtn);
        acts.appendChild(rm);
        row.appendChild(acts);
        sheet.appendChild(row);
      });
    }

    sheet.appendChild(C.el('div', 'sectlabel mono', 'ALL SKILLS'));
    CATALOG.forEach(function (skill) {
      var card = C.el('div', 'skill-card' + (has(skill.id) ? ' on' : ''));
      var head = C.el('div', 'skill-head');
      var ic = C.el('span', 'skill-ic');
      ic.innerHTML = C.iconHTML(skill.ic);
      head.appendChild(ic);
      head.appendChild(C.el('b', null, skill.name));
      if (has(skill.id)) head.appendChild(C.el('span', 'skill-pill', 'INSTALLED'));
      card.appendChild(head);
      card.appendChild(C.el('p', 'skill-what', skill.what));
      var row = C.el('div', 'sact');
      var installBtn = C.el('button', has(skill.id) ? 'btn ghost sm' : 'btn sm', has(skill.id) ? 'Installed' : 'Install');
      installBtn.type = 'button';
      installBtn.disabled = has(skill.id);
      installBtn.onclick = function () {
        install(skill.id);
        C.toast(skill.name + ' installed.');
        open();
      };
      row.appendChild(installBtn);
      if (has(skill.id)) {
        var go = C.el('button', 'btn ghost sm', 'Use skill');
        go.type = 'button';
        go.onclick = function () { use(skill.id); };
        row.appendChild(go);
      }
      card.appendChild(row);
      sheet.appendChild(card);
    });

    var foot = C.el('div', 'sact');
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    foot.appendChild(close);
    sheet.appendChild(foot);
  }

  C.Skills = { open: open, catalog: CATALOG, installed: installed, install: install, remove: remove, has: has, use: use };
})(window.C);
