/* ============================================================
   classic / fullscreen — a small toggle in the top bar
   If the browser has no fullscreen API, no button is added and
   the page is left as it is. A refused request is ignored.
   ============================================================ */
(function (C) {
  'use strict';

  var ID = 'fsBtn';

  function fullElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function supported() {
    return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  }

  function paint(on) {
    var b = document.getElementById(ID);
    if (!b) return;
    b.innerHTML = C.iconHTML(on ? 'collapse' : 'expand');
    b.title = on ? 'Leave fullscreen' : 'Fullscreen';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function sync() { paint(!!fullElement()); }

  function toggle() {
    var on = !!fullElement();
    try {
      if (on) {
        var out = document.exitFullscreen ? document.exitFullscreen()
          : (document.webkitExitFullscreen ? document.webkitExitFullscreen() : null);
        if (out && out.catch) out.catch(function () { /* leave the page as it is */ });
        return;
      }
      var root = document.documentElement;
      var req = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' })
        : (root.webkitRequestFullscreen ? root.webkitRequestFullscreen() : null);
      if (!req) return;
      if (req.catch) req.catch(function () { /* refused: leave the page as it is */ });
    } catch (e) { /* refused: no message, no change */ }
  }

  /* ---- first run: say how to get a real full screen ---- */
  var HINT_KEY = 'a2hsDone';

  function isStandalone() {
    try {
      if (window.navigator.standalone === true) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
    } catch (e) { /* no matchMedia: keep the hint */ }
    return false;
  }

  function hideHint() {
    var el = document.getElementById('a2hsHint');
    if (el) el.classList.add('hide');
    document.documentElement.classList.remove('a2hs-on');
  }

  function showHint() {
    var el = document.getElementById('a2hsHint');
    if (!el) return;
    if (isStandalone() || C.load(HINT_KEY, false)) { hideHint(); return; }
    el.classList.remove('hide');
    document.documentElement.classList.add('a2hs-on');
    var close = document.getElementById('a2hsClose');
    if (close) {
      close.onclick = function () {
        C.save(HINT_KEY, true);
        hideHint();
      };
    }
    setTimeout(hideHint, 20000);
  }

  function init() {
    showHint();                                     // works with or without the API
    if (!supported()) return;                       // no API: show nothing
    var bar = document.querySelector('.tb-r');
    if (!bar) return;
    if (document.getElementById(ID)) { sync(); return; }
    var b = document.createElement('button');
    b.className = 'iconbtn';
    b.id = ID;
    b.type = 'button';
    b.onclick = toggle;
    var palette = document.getElementById('palBtn');
    if (palette) bar.insertBefore(b, palette);
    else bar.appendChild(b);
    sync();
  }

  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (name) {
    document.addEventListener(name, sync);
  });

  C.Fullscreen = { init: init, toggle: toggle, supported: supported, hint: showHint, standalone: isStandalone, active: function () { return !!fullElement(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})(window.C);
