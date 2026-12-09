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
    show('speaking', 'Speaking · ' + clean.slice(0, 60) + (clean.length > 60 ? '…' : ''));
    speechSynthesis.speak(u);
    return true;
  }

  function listen(opts) {
    opts = opts || {};
    if (!SR) {
      C.toast('Speech input is not supported in this browser.');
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
      show('listening', (finalText || interim || 'Listening…').trim());
    };
    recognition.onerror = function () {
      listening = false;
      hide();
      C.toast('Could not hear that. Try again.');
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
      show('listening', 'Listening…');
    } catch (e) {
      listening = false;
      hide();
      return false;
    }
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
    listening: function () { return listening; },
    speaking: speaking,
    mode: function () { return mode; },
    setMode: setMode
  };

  window.addEventListener('beforeunload', function () { if (window.speechSynthesis) speechSynthesis.cancel(); });
})(window.C);
