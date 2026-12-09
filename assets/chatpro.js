/* ============================================================
   classic / chat pro — message actions, pins, folders, history,
   slash commands, shortcuts, export and import
   Static file only. Storage stays on classic2_ keys.
   ============================================================ */
(function (C) {
  'use strict';

  var PINS = 'chatPins';
  var FOLDERS = 'chatFolders';
  var HIST = 'promptHistory';

  function listOf(key) {
    var a = C.load(key, []);
    return Array.isArray(a) ? a : [];
  }

  /* ---------- pins ---------- */
  function isPinned(id) { return !!id && listOf(PINS).indexOf(id) >= 0; }
  function pin(id, on) {
    if (!id) return false;
    var a = listOf(PINS).filter(function (x) { return x !== id; });
    var next = on === false ? false : true;
    if (next) a.unshift(id);
    C.save(PINS, a.slice(0, 40));
    return next;
  }
  function togglePin(id) { return pin(id, !isPinned(id)); }
  function pinnedOrder() { return listOf(PINS); }

  /* ---------- folders ---------- */
  function folderMap() {
    var o = C.load(FOLDERS, {});
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  }
  function folderOf(id) { return folderMap()[id] || ''; }
  function setFolder(id, name) {
    if (!id) return;
    var o = folderMap();
    var clean = String(name || '').trim().slice(0, 40);
    if (clean) o[id] = clean;
    else delete o[id];
    C.save(FOLDERS, o);
  }
  function folderNames() {
    var o = folderMap(), seen = {}, out = [];
    Object.keys(o).forEach(function (k) {
      var n = String(o[k] || '').trim();
      if (n && !seen[n]) { seen[n] = 1; out.push(n); }
    });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function forgetThread(id) {
    var a = listOf(PINS).filter(function (x) { return x !== id; });
    C.save(PINS, a);
    var o = folderMap();
    if (o[id]) { delete o[id]; C.save(FOLDERS, o); }
  }

  /* ---------- prompt history ---------- */
  function history() { return listOf(HIST); }
  function remember(text) {
    var t = String(text || '').trim();
    if (!t || t.length > 12000) return;
    var a = history().filter(function (x) { return x !== t; });
    a.push(t);
    C.save(HIST, a.slice(-60));
  }

  /* ---------- small helpers ---------- */
  function icon(name) {
    var s = C.el('span', 'ic');
    s.innerHTML = C.iconHTML(name);
    return s;
  }
  function iconButton(name, label, onPress, extra) {
    var b = C.el('button', 'ma-btn' + (extra ? ' ' + extra : ''));
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.appendChild(icon(name));
    b.appendChild(C.el('span', 'ma-label', label));
    b.onclick = function (e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      onPress();
    };
    return b;
  }

  /* ---------- message actions ---------- */
  function actions(host, turn, role) {
    var api = C.ChatUI;
    if (!host || !turn || !api) return null;
    var last = host.querySelector('.ma-row');
    if (last && last.getAttribute('data-turn') === String(turn.ts || '')) return last;
    var row = C.el('div', 'ma-row');
    row.setAttribute('data-turn', String(turn.ts || ''));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Message actions');

    if (role === 'assistant') {
      row.appendChild(iconButton('copy', 'Copy', function () {
        C.copy(turn.text || '');
        C.toast('Copied');
      }));
      row.appendChild(iconButton('refresh', 'Retry', function () { api.retry(turn); }));
      if (api.busy && api.busy()) {
        row.appendChild(iconButton('stop', 'Stop', function () { api.stop(); }, 'warn'));
      }
    } else {
      var isLastUser = !!(api.isLastUser && api.isLastUser(turn));
      row.appendChild(iconButton('copy', 'Copy', function () {
        C.copy(turn.display || turn.text || '');
        C.toast('Copied');
      }));
      if (isLastUser) {
        row.appendChild(iconButton('pencil', 'Edit', function () { api.editLast(); }));
      }
    }
    row.appendChild(iconButton('trash', 'Delete', function () { api.remove(turn); }));
    host.appendChild(row);
    return row;
  }

  /* ---------- drop and paste into the composer ---------- */
  function wireDrop(onFiles) {
    if (typeof onFiles !== 'function') return;
    var zone = C.$('.composer-wrap') || C.$('#v-chat');
    if (!zone) return;
    var depth = 0;
    function hasFiles(e) {
      var t = e.dataTransfer;
      if (!t) return false;
      var types = t.types || [];
      for (var i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
      return false;
    }
    zone.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      zone.classList.add('drop-on');
    });
    zone.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    zone.addEventListener('dragleave', function () {
      depth = Math.max(0, depth - 1);
      if (!depth) zone.classList.remove('drop-on');
    });
    zone.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      zone.classList.remove('drop-on');
      if (e.dataTransfer.files && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
    });
    document.addEventListener('paste', function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [];
      var files = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          var f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) onFiles(files);
    });
  }

  /* ---------- shortcut sheet ---------- */
  var SHORTCUTS = [
    { keys: 'Enter', note: 'Send, when "Enter sends" is on' },
    { keys: 'Shift + Enter', note: 'Add a line' },
    { keys: 'Ctrl / ⌘ + K', note: 'Find a screen or a chat' },
    { keys: 'Ctrl / ⌘ + Enter', note: 'Send from anywhere in the box' },
    { keys: '↑  ↓', note: 'Walk back through your prompts' },
    { keys: '/', note: 'Open slash commands' },
    { keys: 'Esc', note: 'Close a sheet or the command finder' },
    { keys: '?', note: 'Open this sheet' },
    { keys: 'Ctrl / ⌘ + B', note: 'The room (workspace)' }
  ];

  function shortcuts() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Keyboard shortcuts'));
    sheet.appendChild(C.el('p', 'sd', 'Keys work on a computer. On a phone, use the menu buttons.'));
    var list = C.el('div', 'cp-keys');
    SHORTCUTS.forEach(function (s) {
      var row = C.el('div', 'cp-key');
      var k = C.el('kbd', null, s.keys);
      row.appendChild(k);
      row.appendChild(C.el('span', null, s.note));
      list.appendChild(row);
    });
    sheet.appendChild(list);
    var acts = C.el('div', 'sact');
    var close = C.el('button', 'btn', 'Close');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    acts.appendChild(close);
    sheet.appendChild(acts);
  }

  /* ---------- slash commands ---------- */
  var SLASH = [
    { cmd: 'new', label: 'New chat', note: 'Start a fresh thread' },
    { cmd: 'clear', label: 'Clear this chat', note: 'Remove every message here' },
    { cmd: 'export', label: 'Export this chat', note: 'Download it as JSON' },
    { cmd: 'pin', label: 'Pin this chat', note: 'Keep it at the top of the list' },
    { cmd: 'search', label: 'Search chats', note: 'Find words inside every chat' },
    { cmd: 'shortcuts', label: 'Keyboard shortcuts', note: 'See every key' },
    { cmd: 'theme', label: 'Theme', note: 'Open the theme picker' }
  ];

  function slashMatch(value) {
    var text = String(value || '');
    if (text.charAt(0) !== '/') return null;
    var head = text.slice(1).split(/\s/)[0].toLowerCase();
    var hits = SLASH.filter(function (s) { return s.cmd.indexOf(head) === 0; });
    return hits.length ? hits : null;
  }

  function slashMenu(host, items, onPick) {
    if (!host) return null;
    var old = host.querySelector('.cp-slash');
    if (old) old.parentNode.removeChild(old);
    if (!items || !items.length) return null;
    var box = C.el('div', 'cp-slash');
    box.setAttribute('role', 'listbox');
    items.forEach(function (s, i) {
      var row = C.el('button', 'cp-slash-item');
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.appendChild(C.el('b', null, '/' + s.cmd));
      row.appendChild(C.el('span', null, s.note));
      if (!i) row.classList.add('on');
      row.onclick = function (e) {
        e.preventDefault();
        remove();
        onPick(s);
      };
      box.appendChild(row);
    });
    function remove() { if (box.parentNode) box.parentNode.removeChild(box); }
    box._close = remove;
    host.appendChild(box);
    return box;
  }

  function runSlash(cmd, ctx) {
    ctx = ctx || {};
    switch (cmd) {
      case 'new': if (ctx.newChat) ctx.newChat(); break;
      case 'clear': if (ctx.clear) ctx.clear(); break;
      case 'export': if (ctx.exportChat) ctx.exportChat(); break;
      case 'pin': if (ctx.pin) ctx.pin(); break;
      case 'search': if (ctx.search) ctx.search(); break;
      case 'shortcuts': shortcuts(); break;
      case 'theme': if (ctx.theme) ctx.theme(); break;
    }
  }

  /* ---------- export and import ---------- */
  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type || 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return true;
    } catch (e) {
      C.toast('This browser could not make the file.');
      return false;
    }
  }

  function safeName(title) {
    return String(title || 'chat').replace(/[^\w\d -]+/g, '').trim().slice(0, 48).replace(/\s+/g, '-').toLowerCase() || 'chat';
  }

  function exportThread(thread) {
    if (!thread) return false;
    var payload = {
      app: 'classic',
      kind: 'chat',
      version: 1,
      title: thread.title || 'Chat',
      project: thread.project || '',
      updated: thread.updated || C.now(),
      exported: new Date().toISOString(),
      turns: (thread.turns || []).map(function (t) {
        return {
          role: t.role,
          text: t.text || '',
          display: t.display || '',
          images: t.images || [],
          calls: t.calls || [],
          sources: t.sources || [],
          ts: t.ts || 0
        };
      })
    };
    return download(safeName(thread.title) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  }

  function exportMarkdown(thread) {
    if (!thread) return false;
    var out = ['# ' + (thread.title || 'Chat'), ''];
    if (thread.project) out.push('_Project: ' + thread.project + '_', '');
    (thread.turns || []).forEach(function (t) {
      if (!t || t.role === 'tool') return;
      out.push(t.role === 'assistant' ? '## Classic' : '## You', '');
      out.push(String(t.text || t.display || '').trim() || '_(no text)_', '');
    });
    return download(safeName(thread.title) + '.md', out.join('\n'), 'text/markdown');
  }

  function readImport(file, done) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { C.toast('That file is too large to import.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var data = null;
      try { data = JSON.parse(String(reader.result || '')); } catch (e) { data = null; }
      if (!data || !Array.isArray(data.turns) || !data.turns.length) {
        C.toast('That file is not a Classic chat.');
        return;
      }
      var turns = data.turns.filter(function (t) {
        return t && (t.role === 'user' || t.role === 'assistant') && (t.text || t.display);
      }).map(function (t) {
        return {
          role: t.role,
          text: String(t.text || t.display || '').slice(0, 200000),
          display: String(t.display || '').slice(0, 2000),
          images: Array.isArray(t.images) ? t.images.slice(0, 4) : [],
          ts: Number(t.ts) || C.now()
        };
      });
      if (!turns.length) { C.toast('That file has no messages.'); return; }
      done({ title: String(data.title || 'Imported chat').slice(0, 80), project: String(data.project || '').slice(0, 60), turns: turns });
    };
    reader.onerror = function () { C.toast('Could not read that file.'); };
    reader.readAsText(file);
  }

  C.ChatPro = {
    isPinned: isPinned,
    pin: pin,
    togglePin: togglePin,
    pinnedOrder: pinnedOrder,
    folderOf: folderOf,
    setFolder: setFolder,
    folderNames: folderNames,
    forgetThread: forgetThread,
    history: history,
    remember: remember,
    actions: actions,
    wireDrop: wireDrop,
    shortcuts: shortcuts,
    slashMatch: slashMatch,
    slashMenu: slashMenu,
    runSlash: runSlash,
    exportThread: exportThread,
    exportMarkdown: exportMarkdown,
    readImport: readImport,
    download: download
  };
})(window.C);
