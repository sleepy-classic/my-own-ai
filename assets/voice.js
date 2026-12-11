/* ============================================================
   classic / voice — speech in, speech out, one bar
   ============================================================ */
(function (C) {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var bar = null, barText = null, barStop = null;
  var listening = false, recognition = null;
  var mode = C.load('voiceMode', false) === true;

  function ensureBar() {
    if (bar) return bar;
    bar = C.el('div', 'voice-bar hide');
    bar.id = 'voiceBar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.appendChild(C.el('span', 'voice-dot'));
    barText = C.el('span', 'voice-text', '');
    barStop = C.el('button', 'btn ghost sm', 'Stop');
    barStop.type = 'button';
    barStop.onclick = function () { C.Voice.stop(); };
    bar.appendChild(barText);
    bar.appendChild(barStop);
    document.body.appendChild(bar);
    return bar;
  }
  function show(state, text) {
    ensureBar();
    bar.classList.remove('hide');
    bar.dataset.state = state;
    barText.textContent = text;
  }
  function hide() { if (bar) bar.classList.add('hide'); }

  function stop() {
    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch (e) { }
      recognition = null;
    }
    listening = false;
    if (window.speechSynthesis) speechSynthesis.cancel();
    hide();
  }

  function plain(text) {
    var out = '';
    String(text || '').split('```').forEach(function (p, i) { if (i % 2 === 0) out += p; });
    return out.replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function say(text) {
    if (!window.speechSynthesis) return false;
    var clean = plain(text);
    if (!clean) return false;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(clean.slice(0, 900));
    u.lang = navigator.language || 'en-US';
    u.onend = function () {
      hide();
      if (mode && !document.hidden) setTimeout(function () { if (mode && !listening) listen({}); }, 350);
    };
    u.onerror = function () { hide(); };
    show('speaking', 'Reading aloud · ' + clean.slice(0, 60) + (clean.length > 60 ? '…' : ''));
    speechSynthesis.speak(u);
    return true;
  }

  function listen(opts) {
    opts = opts || {};
    if (!SR) {
      C.toast('This browser has no speech input.');
      return false;
    }
    stop();
    listening = true;
    recognition = new SR();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    var finalText = '';
    recognition.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      show('listening', (finalText || interim || 'Listening').trim());
    };
    recognition.onerror = function () {
      listening = false;
      hide();
      C.toast('Nothing was heard. Try again.');
    };
    recognition.onend = function () {
      listening = false;
      hide();
      var text = String(finalText || '').trim();
      if (!text) return;
      if (opts.onDone) opts.onDone(text);
      else if (C.Composer && C.Composer.setText) C.Composer.setText(text);
    };
    try {
      recognition.start();
      show('listening', 'Listening');
    } catch (e) {
      listening = false;
      hide();
      return false;
    }
    return true;
  }

  /* ---------- dictation: words land in the box as they come ---------- */
  var dict = { active: false, rec: null, handlers: null };

  function stopDictation() {
    var rec = dict.rec;
    var handlers = dict.handlers;
    dict.active = false;
    dict.rec = null;
    dict.handlers = null;
    if (rec) {
      try { rec.onend = null; rec.onresult = null; rec.onerror = null; rec.stop(); } catch (e) { /* already stopped */ }
    }
    if (handlers && handlers.onState) handlers.onState('idle');
  }

  function dictate(handlers) {
    handlers = handlers || {};
    if (!SR) {
      if (handlers.onState) handlers.onState('unsupported');
      return false;
    }
    if (dict.active) { stopDictation(); return true; }
    var rec;
    try { rec = new SR(); }
    catch (e) {
      if (handlers.onState) handlers.onState('unsupported');
      return false;
    }
    dict.active = true;
    dict.rec = rec;
    dict.handlers = handlers;
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = function (ev) {
      var text = '';
      var results = (ev && ev.results) || [];
      for (var i = 0; i < results.length; i++) {
        var r = results[i];
        if (r && r[0]) text += r[0].transcript || '';
      }
      if (handlers.onText) handlers.onText(text);
    };
    rec.onerror = function (ev) {
      var code = (ev && ev.error) || 'error';
      var wasActive = dict.active;
      dict.active = false;
      dict.rec = null;
      dict.handlers = null;
      if (handlers.onState) handlers.onState('idle');
      if (!wasActive) return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        if (handlers.onDenied) handlers.onDenied();
      } else if (code !== 'aborted' && code !== 'no-speech') {
        if (handlers.onError) handlers.onError(code);
      }
    };
    rec.onend = function () {
      if (!dict.active) return;
      dict.active = false;
      dict.rec = null;
      dict.handlers = null;
      if (handlers.onState) handlers.onState('idle');
    };
    try {
      rec.start();
    } catch (e) {
      dict.active = false;
      dict.rec = null;
      dict.handlers = null;
      if (handlers.onState) handlers.onState('idle');
      if (handlers.onError) handlers.onError('start');
      return false;
    }
    if (handlers.onState) handlers.onState('listening');
    return true;
  }

  function setMode(value) { mode = !!value; }
  function speaking() { return !!(window.speechSynthesis && speechSynthesis.speaking); }

  C.Voice = {
    supported: !!SR,
    outputSupported: !!window.speechSynthesis,
    say: say,
    stop: stop,
    listen: listen,
    dictate: dictate,
    stopDictation: stopDictation,
    dictating: function () { return dict.active; },
    listening: function () { return listening; },
    speaking: speaking,
    mode: function () { return mode; },
    setMode: setMode
  };

  window.addEventListener('beforeunload', function () { if (window.speechSynthesis) speechSynthesis.cancel(); });
})(window.C);
