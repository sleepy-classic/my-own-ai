/* ============================================================
   classic / share — a chat as a link, in the URL itself
   The chat (title, messages, models and dates) is deflated and
   base64url-encoded in the hash after #s=. No account, no server,
   no upload. A chat that is too long for an address bar is
   refused with a plain message and a text copy instead.
   ============================================================ */
(function (C) {
  'use strict';

  var ANSWER_LIMIT = 1800;      // safe length for one answer link
  var CHAT_LIMIT = 30000;       // a whole chat must stay under this
  var MAX_TEXT = 120000;        // refuse absurd answer input first
  var MAX_CHAT_TURNS = 2000;    // the most messages one link carries
  var MAX_CHAT_CHARS = 700000;  // do not try to pack more than this
  var TOO_LONG = 'Too long to share. Share as text instead.';
  var READ_ONLY_TAG = 'Shared chat · read only';

  /* ---------- bytes, base64url ---------- */
  function bytesToB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64ToBytes(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var raw = atob(s);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()
      .then(function (buf) { return new Uint8Array(buf); });
  }

  function deflate(bytes) {
    if (typeof CompressionStream !== 'function') return Promise.resolve(null);
    try { return pipe(bytes, new CompressionStream('deflate-raw')).catch(function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }

  function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open this kind of link.');
    try { return pipe(bytes, new DecompressionStream('deflate-raw')); }
    catch (e) { throw new Error('This browser cannot open this kind of link.'); }
  }

  function baseUrl() {
    return location.origin + location.pathname;
  }

  /* One encoder for both kinds of link: the browser zips the bytes when it
     can, and a plain base64 copy is the fallback. The tag says which. */
  function encodeBytes(bytes) {
    return deflate(bytes).then(function (packed) {
      var out = packed || bytes;
      return 's=' + (packed ? 'z' : 'r') + bytesToB64(out);
    });
  }

  function decode(hash) {
    var m = /^#s=([zr])([A-Za-z0-9_-]+)$/.exec(hash || '');
    if (!m) return Promise.resolve(null);
    var bytes;
    try { bytes = b64ToBytes(m[2]); } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(m[1] === 'z' ? inflate(bytes) : bytes).then(function (raw) {
      var data = JSON.parse(new TextDecoder().decode(raw));
      if (!data) return null;
      if (data.v === 1 && typeof data.m === 'string') return data;
      if (data.v === 2 && Array.isArray(data.m)) return data;
      return null;
    }).catch(function () { return null; });
  }

  /* ---------- one answer (the old link, kept) ---------- */
  function encode(text, title) {
    var body = String(text || '');
    if (!body.trim()) return Promise.resolve({ error: 'Nothing here to share.' });
    if (body.length > MAX_TEXT) return Promise.resolve({ error: 'This answer is too big to fit in a link.' });
    var payload = JSON.stringify({ v: 1, t: String(title || '').slice(0, 140), m: body, at: new Date().toISOString() });
    var bytes = new TextEncoder().encode(payload);
    return encodeBytes(bytes).then(function (hash) {
      var url = baseUrl() + '#' + hash;
      return { url: url, length: url.length, tooLong: url.length > ANSWER_LIMIT, original: body.length };
    });
  }

  /* ---------- a whole chat ---------- */
  function modelName(turn) {
    if (turn.modelName) return String(turn.modelName).slice(0, 60);
    if (turn.model && C.modelName) {
      try { return String(C.modelName({ provider: turn.provider || '', model: turn.model })).slice(0, 60); }
      catch (e) { /* fall through */ }
    }
    if (turn.provider === 'local') return 'On-device model';
    return 'Classic';
  }

  /* Any chat shape becomes one plain shape: title, date, messages. */
  function toChat(thread) {
    var t = thread || {};
    var turns = (t.turns || []).filter(function (x) {
      return x && (x.role === 'user' || x.role === 'assistant') &&
        !x.error && String(x.text || x.display || '').trim();
    }).slice(-MAX_CHAT_TURNS);
    var title = String(t.title || t.project || 'Classic chat').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Classic chat';
    var messages = turns.map(function (x) {
      return {
        role: x.role,
        model: x.role === 'user' ? '' : modelName(x),
        ts: Number(x.ts) || 0,
        text: String(x.text || x.display || '')
      };
    });
    var at = '';
    for (var i = 0; i < messages.length; i++) {
      if (messages[i].ts) { at = new Date(messages[i].ts).toISOString(); break; }
    }
    return { title: title, at: at || new Date().toISOString(), messages: messages };
  }

  function fromData(d) {
    return {
      title: String(d.t || 'Shared chat').slice(0, 120),
      at: String(d.at || ''),
      messages: (d.m || []).map(function (row) {
        return {
          role: row && row[0] === 'user' ? 'user' : 'assistant',
          model: String((row && row[1]) || ''),
          ts: Number(row && row[2]) || 0,
          text: String((row && row[3]) || '')
        };
      })
    };
  }

  function dateText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) +
        ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function markdown(chat) {
    var c = chat && chat.messages ? chat : toChat(chat);
    var count = c.messages.length;
    var out = ['# ' + c.title, ''];
    var when = dateText(c.at);
    out.push('_' + (when ? when + ' · ' : '') + count + ' message' + (count === 1 ? '' : 's') + '_', '');
    c.messages.forEach(function (m) {
      out.push(m.role === 'user' ? '**You**' : '**' + (m.model || 'Classic') + '**', '');
      out.push(String(m.text || '').trim() || '_(no text)_', '');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function encodeChat(thread) {
    var chat = toChat(thread);
    var chars = chat.messages.reduce(function (n, m) { return n + m.text.length; }, 0);
    var data = {
      v: 2,
      t: chat.title,
      at: chat.at,
      m: chat.messages.map(function (m) { return [m.role, m.model, m.ts, m.text]; })
    };
    var text = markdown(chat);
    if (chars > MAX_CHAT_CHARS) {
      return Promise.resolve({ tooLong: true, length: 0, text: text, chat: chat, message: TOO_LONG });
    }
    var bytes = new TextEncoder().encode(JSON.stringify(data));
    return encodeBytes(bytes).then(function (hash) {
      var url = baseUrl() + '#' + hash;
      var tooLong = url.length > CHAT_LIMIT;
      return {
        url: tooLong ? '' : url,
        length: url.length,
        tooLong: tooLong,
        text: text,
        chat: chat,
        message: tooLong ? TOO_LONG : ''
      };
    });
  }

  function current() {
    var turns = (C.state && C.state.turns) || [];
    var title = (C.state && C.state.proj) || 'Classic chat';
    if (C.Shell && C.Shell.activeThread) {
      try {
        var t = C.Shell.activeThread();
        if (t && t.title) title = t.title;
      } catch (e) { /* keep the project name */ }
    }
    return { title: title, turns: turns };
  }

  /* ---------- the share sheet ---------- */
  function shareSheet(result, chat) {
    var sheet = C.UI.openSheet();
    sheet.classList.add('share-open');
    var modal = document.getElementById('modal');
    if (modal) modal.classList.add('share-only');

    sheet.appendChild(C.el('span', 'sectlabel mono', 'SHARE THIS CHAT'));
    sheet.appendChild(C.el('h3', null, chat.title));
    sheet.appendChild(C.el('p', 'sd',
      'The chat travels inside the link. No account and no server keep a copy. Anyone with the link can read it.'));
    if (result.tooLong) {
      var warn = C.el('p', 'share-warn', TOO_LONG);
      warn.setAttribute('role', 'status');
      sheet.appendChild(warn);
      sheet.appendChild(C.el('p', 'mini',
        'This chat is long. A link stays under ' + CHAT_LIMIT.toLocaleString() + ' characters.'));
    } else {
      var link = C.el('input', 'share-link');
      link.readOnly = true;
      link.value = result.url;
      link.setAttribute('aria-label', 'Link to this chat');
      link.onfocus = function () { link.select(); };
      sheet.appendChild(link);
      sheet.appendChild(C.el('p', 'mini',
        result.length.toLocaleString() + ' characters · the limit is ' + CHAT_LIMIT.toLocaleString()));
    }

    var row = C.el('div', 'sact share-actions');
    if (!result.tooLong) {
      var copyLink = C.el('button', 'btn', 'Copy link');
      copyLink.type = 'button';
      copyLink.setAttribute('aria-label', 'Copy the link to this chat');
      copyLink.onclick = function () { C.copy(result.url); };
      row.appendChild(copyLink);
    }
    var copyText = C.el('button', 'btn' + (result.tooLong ? '' : ' ghost'), 'Copy as text');
    copyText.type = 'button';
    copyText.setAttribute('aria-label', 'Copy this chat as plain text');
    copyText.onclick = function () { C.copy(result.text); };
    row.appendChild(copyText);

    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close the share sheet');
    close.onclick = C.UI.closeSheet;
    row.appendChild(close);
    sheet.appendChild(row);
  }

  function openChat(thread) {
    var chat = toChat(thread || current());
    if (!chat.messages.length) { C.toast('This chat has no messages yet.'); return Promise.resolve(null); }
    return encodeChat(thread || { title: chat.title, turns: (C.state && C.state.turns) || [] }).then(function (result) {
      shareSheet(result, chat);
      return result;
    });
  }

  /* keep the answer share from before */
  function note(host, text) {
    host.appendChild(C.el('p', 'lm-foot', text));
  }

  function open(turn) {
    var text = String((turn && turn.text) || '');
    if (!text.trim()) { C.toast('There is no text here to share.'); return; }
    var title = String((C.state && C.state.proj) || 'Classic answer').slice(0, 80);
    encode(text, title).then(function (result) {
      var sheet = C.UI.openSheet();
      if (result.error) {
        sheet.appendChild(C.el('h3', null, 'No link this time'));
        sheet.appendChild(C.el('p', 'sd', result.error + ' Copy the text instead.'));
        var only = C.el('div', 'sact');
        var cp = C.el('button', 'btn', 'Copy the text');
        cp.type = 'button';
        cp.onclick = function () { C.copy(text); };
        only.appendChild(cp);
        var shut = C.el('button', 'btn ghost', 'Done');
        shut.type = 'button';
        shut.onclick = C.UI.closeSheet;
        only.appendChild(shut);
        sheet.appendChild(only);
        return;
      }
      if (result.tooLong) {
        sheet.appendChild(C.el('h3', null, 'Too long for a link'));
        sheet.appendChild(C.el('p', 'sd',
          'This answer is ' + result.original.toLocaleString() + ' characters. The link would be ' +
          result.length.toLocaleString() + ', and an address bar holds about ' +
          ANSWER_LIMIT.toLocaleString() + '. Nothing was sent. Copy the text instead, or share a shorter reply.'));
        var longRow = C.el('div', 'sact');
        var copyLong = C.el('button', 'btn', 'Copy the text');
        copyLong.type = 'button';
        copyLong.onclick = function () { C.copy(text); };
        longRow.appendChild(copyLong);
        var longClose = C.el('button', 'btn ghost', 'Done');
        longClose.type = 'button';
        longClose.onclick = C.UI.closeSheet;
        longRow.appendChild(longClose);
        sheet.appendChild(longRow);
        return;
      }
      sheet.appendChild(C.el('h3', null, 'Send it as a link'));
      sheet.appendChild(C.el('p', 'sd', 'The whole answer travels inside the link. Anyone who opens the link can read it. No account, and no server keeps a copy.'));
      var link = C.el('input', 'share-link');
      link.readOnly = true;
      link.value = result.url;
      link.setAttribute('aria-label', 'Link to this answer');
      link.onfocus = function () { link.select(); };
      sheet.appendChild(link);
      sheet.appendChild(C.el('p', 'mini', result.length.toLocaleString() + ' characters · the limit is ' + ANSWER_LIMIT.toLocaleString()));
      var row = C.el('div', 'sact');
      var copyLink = C.el('button', 'btn', 'Copy the link');
      copyLink.type = 'button';
      copyLink.onclick = function () { C.copy(result.url); };
      row.appendChild(copyLink);
      var copyText = C.el('button', 'btn ghost', 'Copy the text');
      copyText.type = 'button';
      copyText.onclick = function () { C.copy(text); };
      row.appendChild(copyText);
      var close = C.el('button', 'btn ghost', 'Done');
      close.type = 'button';
      close.onclick = C.UI.closeSheet;
      row.appendChild(close);
      sheet.appendChild(row);
    });
  }

  /* ---------- open a shared chat, read only ---------- */
  var view = { active: false, chat: null };

  function readOnly() { return view.active; }

  function sharedTurns(chat) {
    return chat.messages.map(function (m) {
      return { role: m.role, text: m.text, display: m.text, ts: m.ts, modelName: m.model };
    });
  }

  function banner(chat) {
    var thread = document.getElementById('thread');
    if (!thread) return;
    var box = C.el('div', 'share-banner');
    box.setAttribute('role', 'status');
    box.appendChild(C.el('span', 'share-tag', READ_ONLY_TAG));
    box.appendChild(C.el('p', 'share-meta',
      [dateText(chat.at), chat.messages.length + ' message' + (chat.messages.length === 1 ? '' : 's')]
        .filter(Boolean).join(' · ')));
    var acts = C.el('div', 'share-banner-acts');
    var keep = C.el('button', 'btn sm', 'Copy to my chats');
    keep.type = 'button';
    keep.setAttribute('aria-label', 'Copy this shared chat to my chats');
    keep.onclick = adopt;
    acts.appendChild(keep);
    var back = C.el('button', 'btn ghost sm', 'Back to my chat');
    back.type = 'button';
    back.setAttribute('aria-label', 'Leave the shared chat and go back to my chat');
    back.onclick = function () { leave(); };
    acts.appendChild(back);
    box.appendChild(acts);
    // The banner sits above the messages and never covers them.
    if (thread.parentNode) thread.parentNode.insertBefore(box, thread);
  }

  function showChat(data) {
    if (view.active) leave(true);
    var chat = fromData(data);
    view.active = true;
    view.chat = chat;
    document.body.classList.add('shared-chat');
    var input = document.getElementById('in');
    if (input) {
      input.value = '';
      input.disabled = true;
      input.setAttribute('aria-disabled', 'true');
      input.setAttribute('placeholder', 'Shared chat · read only');
    }
    if (C.UI) C.UI.showView('chat');
    var real = C.state.turns;
    C.state.turns = sharedTurns(chat);
    try { if (C.UI && C.UI.renderThread) C.UI.renderThread(); }
    finally { C.state.turns = real; }
    banner(chat);
    var thread = document.getElementById('thread');
    if (thread) {
      thread.style.scrollBehavior = 'auto';
      thread.scrollTop = 0;
      requestAnimationFrame(function () { thread.style.scrollBehavior = ''; });
    }
  }

  function leave(quiet) {
    if (!view.active) return;
    view.active = false;
    view.chat = null;
    document.body.classList.remove('shared-chat');
    var input = document.getElementById('in');
    if (input) {
      input.disabled = false;
      input.removeAttribute('aria-disabled');
      input.setAttribute('placeholder', 'Tell Classic what you need…');
    }
    var box = document.querySelector('.share-banner');
    if (box && box.parentNode) box.parentNode.removeChild(box);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
    if (!quiet) {
      if (C.UI) { C.UI.showView('chat'); C.UI.renderThread(); }
      C.toast('Back to your chat.');
    }
  }

  function adopt() {
    if (!view.chat) return;
    var chat = view.chat;
    var turns = sharedTurns(chat);
    var title = chat.title;
    leave(true);
    if (C.Shell && C.Shell.adopt) {
      C.Shell.adopt({ title: title, turns: turns });
      C.toast('Saved to your chats.');
    } else {
      C.toast('Could not save this chat.');
    }
  }

  function boot() {
    if (!/^#s=[zr][A-Za-z0-9_-]+$/.test(location.hash || '')) return;
    decode(location.hash).then(function (data) {
      if (!data) {
        C.toast('This link is broken or incomplete.');
        return;
      }
      if (data.v === 2) showChat(data);
      else showShared(data);
    });
  }

  /* the old single-answer view, unchanged */
  function showShared(data) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('div', 'sectlabel mono', 'A SHARED ANSWER'));
    if (data.t) sheet.appendChild(C.el('h3', null, data.t));
    var body = C.el('div', 'share-body');
    body.appendChild(C.md(data.m));
    sheet.appendChild(body);
    note(sheet, 'This text came inside the link. No server holds a copy, and it is not in your memory. Open a chat to ask about it.');
    var row = C.el('div', 'sact');
    var ask = C.el('button', 'btn', 'Ask about it');
    ask.type = 'button';
    ask.onclick = function () {
      if (C.UI.closeSheet) C.UI.closeSheet();
      if (C.Shell && C.Shell.newThread) C.Shell.newThread('');
      C.UI.showView('chat');
      var input = document.getElementById('in');
      if (input) {
        input.value = 'Here is a shared answer. Help me use it:\n\n' + data.m.slice(0, 6000);
        input.focus();
      }
    };
    row.appendChild(ask);
    var copy = C.el('button', 'btn ghost', 'Copy the text');
    copy.type = 'button';
    copy.onclick = function () { C.copy(data.m); };
    row.appendChild(copy);
    var close = C.el('button', 'btn ghost', 'Done');
    close.type = 'button';
    close.onclick = function () {
      C.UI.closeSheet();
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
    };
    row.appendChild(close);
    sheet.appendChild(row);
  }

  function bindShareButton() {
    var btn = document.getElementById('shareChatBtn');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.onclick = function () { openChat(current()); };
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    bindShareButton();
    // A link pasted into a page that is already open must work too.
    window.addEventListener('hashchange', boot);
    boot();
  }

  function whenReady() {
    if (window.__classicReady) { setTimeout(start, 30); return; }
    document.addEventListener('classic:ready', function () { setTimeout(start, 30); }, { once: true });
    /* a page with no app event still offers the link after a short wait */
    setTimeout(start, 4000);
  }

  C.Share = {
    LIMIT: ANSWER_LIMIT,
    CHAT_LIMIT: CHAT_LIMIT,
    TOO_LONG: TOO_LONG,
    READ_ONLY_TAG: READ_ONLY_TAG,
    encode: encode,
    encodeChat: encodeChat,
    decode: decode,
    toChat: toChat,
    markdown: markdown,
    dateText: dateText,
    open: open,
    openChat: openChat,
    readOnly: readOnly,
    leave: leave,
    current: current,
    boot: boot
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', whenReady);
  else whenReady();
})(window.C);
