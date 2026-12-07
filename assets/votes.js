(function (C) {
  'use strict';

  var S = C.state;
  var el = C.el;

  /* ---------------- votes ---------------- */

  function card(input) {
    var q = String((input && input.question) || 'Which one?');
    var opts = (input && input.options) || [];
    if (!Array.isArray(opts)) opts = [];
    opts = opts.map(function (o) { return String(o); }).slice(0, 6);

    var wrap = el('div', 'vote-card');
    wrap.appendChild(el('div', 'vote-q', q));
    var list = el('div', 'vote-opts');
    var done = false;

    opts.forEach(function (text) {
      var b = el('button', 'vote-opt');
      b.type = 'button';
      var label = el('span', 'vote-label', text);
      b.appendChild(label);
      var bar = el('span', 'vote-bar');
      b.appendChild(bar);
      var count = el('span', 'vote-count', '');
      b.appendChild(count);
      b.onclick = function () {
        if (done) return;
        done = true;
        wrap.classList.add('voted');
        b.classList.add('on');
        Array.prototype.forEach.call(list.children, function (x) {
          if (x !== b) x.classList.add('dim');
        });
        if (C.UI && C.UI.sendUserText) C.UI.sendUserText('I vote for: ' + text);
      };
      list.appendChild(b);
    });
    wrap.appendChild(list);
    wrap.appendChild(el('div', 'vote-foot', opts.length > 1
      ? 'Pick one — Classic continues with your choice.'
      : 'Pick one — Classic continues with your choice.'));
    return wrap;
  }

  function ask(input) {
    var host = C.$('#thread');
    if (!host) return { content: 'A vote was requested, but the chat is not open.', isError: true };
    var wrap = card(input);
    host.appendChild(wrap);
    try { host.scrollTop = host.scrollHeight; } catch (e) { }
    return {
      content: 'A vote card was shown to the user with these options: ' +
        ((input && input.options) || []).join(' | ') +
        '. The user will pick one and Classic will continue from their choice. Do not ask the question again in text.',
      isError: false
    };
  }

  /* ---------------- artifacts ---------------- */

  function download(name, body) {
    var blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.split('/').pop() || 'file.txt';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1200);
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Artifacts'));
    sheet.appendChild(el('p', 'sd', 'Everything Classic has written in this workspace. Preview, copy or download any file.'));
    var files = (C.Workspace && C.Workspace.paths) ? C.Workspace.paths() : Object.keys(S.files || {});
    if (!files.length) {
      sheet.appendChild(el('p', 'mini', 'No artifacts yet. Ask Classic to build a page, a game or a bot.'));
      var empty = el('div', 'sact');
      var b = el('button', 'btn sm', 'Start a build');
      b.onclick = function () { C.UI.closeSheet(); };
      empty.appendChild(b);
      sheet.appendChild(empty);
      return;
    }
    files.forEach(function (p) {
      var row = el('div', 'st-row');
      var txt = el('div', 'st-txt');
      txt.appendChild(el('b', null, p));
      txt.appendChild(el('span', 'hx-sub', C.fmtBytes((S.files[p] || '').length)));
      row.appendChild(txt);
      var copy = el('button', 'iconbtn xs');
      copy.type = 'button';
      copy.innerHTML = C.iconHTML('copy');
      copy.title = 'Copy';
      copy.onclick = function () { C.copy(String(S.files[p] || '')); };
      var save = el('button', 'iconbtn xs');
      save.type = 'button';
      save.innerHTML = C.iconHTML('download');
      save.title = 'Download';
      save.onclick = function () { download(p, String(S.files[p] || '')); };
      row.appendChild(copy);
      row.appendChild(save);
      sheet.appendChild(row);
    });
    var act = el('div', 'sact');
    var prev = el('button', 'btn sm', 'Preview the build');
    prev.onclick = function () {
      C.UI.closeSheet();
      var btn = C.$('#previewBtn');
      if (btn) btn.click();
    };
    var zip = el('button', 'btn ghost sm', 'Download all as .zip');
    zip.onclick = function () { C.Workspace.download(); };
    act.appendChild(prev);
    act.appendChild(zip);
    sheet.appendChild(act);
  }

  function init() {
    if (!C.Tools || !Array.isArray(C.Tools.builtins)) return;
    var exists = C.Tools.builtins.some(function (t) { return t.name === 'ask_vote'; });
    if (exists) return;
    C.Tools.builtins.push({
      name: 'ask_vote',
      icon: 'check',
      label: 'Ask for a vote',
      desc: 'Show the user a short multiple-choice vote and continue from their pick. Use it when two or three directions are genuinely good and the choice changes the work.',
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'One short question, no preamble' },
          options: { type: 'array', items: { type: 'string' }, description: 'Two to six short options' }
        },
        required: ['question', 'options']
      },
      run: function (input) { return ask(input); }
    });
  }

  C.Votes = { ask: ask, init: init };
  C.Artifacts = { open: open };
  init();
})(window.C);
