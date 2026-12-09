/* ============================================================
   classic / share — an answer as a link, in the URL itself
   The text is deflated and base64url-encoded in the hash. No
   account, no server, no upload. A link that is too long for an
   address bar is refused with a plain message.
   ============================================================ */
(function (C) {
  'use strict';

  var LIMIT = 1800;          // safe length for an address bar and most chat apps
  var MAX_TEXT = 120000;     // refuse absurd input before we build a giant URL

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
    if (typeof CompressionStream !== 'function') return null;
    try { return pipe(bytes, new CompressionStream('deflate-raw')); } catch (e) { return null; }
  }

  function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open this kind of link.');
    try { return pipe(bytes, new DecompressionStream('deflate-raw')); }
    catch (e) { throw new Error('This browser cannot open this kind of link.'); }
  }

  function baseUrl() {
    return location.origin + location.pathname;
  }

  function encode(text, title) {
    var body = String(text || '');
    if (!body.trim()) return Promise.resolve({ error: 'Nothing here to share.' });
    if (body.length > MAX_TEXT) return Promise.resolve({ error: 'This answer is too big to fit in a link.' });
    var payload = JSON.stringify({ v: 1, t: String(title || '').slice(0, 140), m: body, at: new Date().toISOString() });
    var bytes = new TextEncoder().encode(payload);
    return Promise.resolve(deflate(bytes)).then(function (packed) {
      var compressed = !!packed;
      if (packed) bytes = packed;
      var url = baseUrl() + '#s=' + (compressed ? 'z' : 'r') + bytesToB64(bytes);
      return { url: url, length: url.length, tooLong: url.length > LIMIT, original: body.length };
    });
  }

  function decode(hash) {
    var m = /^#s=([zr])([A-Za-z0-9_-]+)$/.exec(hash || '');
    if (!m) return Promise.resolve(null);
    var bytes;
    try { bytes = b64ToBytes(m[2]); } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(m[1] === 'z' ? inflate(bytes) : bytes).then(function (raw) {
      var data = JSON.parse(new TextDecoder().decode(raw));
      if (!data || data.v !== 1 || typeof data.m !== 'string') return null;
      return data;
    }).catch(function () { return null; });
  }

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
          LIMIT.toLocaleString() + '. Nothing was sent. Copy the text instead, or share a shorter reply.'));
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
      sheet.appendChild(C.el('p', 'mini', result.length.toLocaleString() + ' characters · the limit is ' + LIMIT.toLocaleString()));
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

  function boot() {
    if (!/^#s=[zr][A-Za-z0-9_-]+$/.test(location.hash || '')) return;
    decode(location.hash).then(function (data) {
      if (!data) {
        C.toast('This link is broken or incomplete.');
        return;
      }
      showShared(data);
    });
  }

  C.Share = { LIMIT: LIMIT, encode: encode, decode: decode, open: open, boot: boot };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})(window.C);
