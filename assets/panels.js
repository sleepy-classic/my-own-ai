/* ============================================================
   classic / panels — the workspace layout (Stage 13, feature 32)
   The file panel can move to either side and change width, and the
   chat preview can change height. Drag with a pointer, or use the
   keyboard on the separator. The layout stays in this browser under
   panelLayout, and Reset puts it back.
   ============================================================ */
(function (C) {
  'use strict';

  var KEY = 'panelLayout';
  var DEFAULT = { files: 236, side: 'left', preview: 42 };
  var MIN_W = 160, MAX_W = 480, MIN_P = 20, MAX_P = 70;
  var layout = read();

  function read() {
    var saved = C.load(KEY, null);
    if (!saved || typeof saved !== 'object') return Object.assign({}, DEFAULT);
    return {
      files: clamp(Number(saved.files) || DEFAULT.files, MIN_W, MAX_W),
      side: saved.side === 'right' ? 'right' : 'left',
      preview: clamp(Number(saved.preview) || DEFAULT.preview, MIN_P, MAX_P)
    };
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function save() { C.save(KEY, layout); }

  function wide() { return window.innerWidth > 760; }

  function preview() { return document.getElementById('inlinePreview'); }
  function grid() { return document.querySelector('.buildgrid'); }
  function files() { return document.querySelector('.files'); }
  function stage() { return document.querySelector('.stage'); }

  function apply() {
    var g = grid(), f = files(), s = stage(), pv = preview();
    if (g && f && s) {
      if (wide()) {
        g.style.gridTemplateColumns = layout.side === 'left'
          ? layout.files + 'px minmax(0,1fr)'
          : 'minmax(0,1fr) ' + layout.files + 'px';
        f.style.order = layout.side === 'left' ? '1' : '2';
        s.style.order = layout.side === 'left' ? '2' : '1';
        f.style.maxHeight = '';
        f.style.borderRight = layout.side === 'left' ? '' : '0';
        f.style.borderLeft = layout.side === 'right' ? '' : '0';
      } else {
        g.style.gridTemplateColumns = '';
        f.style.order = '';
        s.style.order = '';
        f.style.borderLeft = '';
        f.style.borderRight = '';
      }
    }
    var grip = document.getElementById('panelGrip');
    if (grip && wide()) {
      grip.style.left = layout.side === 'left' ? 'auto' : '-5px';
      grip.style.right = layout.side === 'left' ? '-5px' : 'auto';
    }
    if (pv) {
      if (wide()) {
        pv.style.height = layout.preview + 'dvh';
        pv.style.maxHeight = 'none';
      } else {
        pv.style.height = '';
        pv.style.maxHeight = '';
      }
    }
  }

  function setWidth(next, quiet) {
    layout.files = clamp(Math.round(next), MIN_W, MAX_W);
    apply();
    if (!quiet) save();
  }

  function setPreview(next, quiet) {
    layout.preview = clamp(Math.round(next), MIN_P, MAX_P);
    apply();
    if (!quiet) save();
  }

  function swapSide() {
    layout.side = layout.side === 'left' ? 'right' : 'left';
    save();
    apply();
    C.toast(layout.side === 'left' ? 'File panel moved to the left.' : 'File panel moved to the right.');
  }

  function reset() {
    layout = Object.assign({}, DEFAULT);
    C.save(KEY, null);
    apply();
    C.toast('Panel layout reset.');
  }

  function mountGrip() {
    var f = files();
    if (!f || document.getElementById('panelGrip')) return;
    f.classList.add('panel-host');
    var grip = C.el('div', 'panel-grip');
    grip.id = 'panelGrip';
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', 'Resize the file panel');
    grip.tabIndex = 0;
    grip.title = 'Drag to resize. Arrow keys also work.';
    f.appendChild(grip);

    grip.addEventListener('pointerdown', function (e) {
      if (!wide() || e.button > 0) return;
      e.preventDefault();
      var startX = e.clientX, startW = layout.files;
      var g = grid().getBoundingClientRect();
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('drag');
      function move(ev) {
        var delta = ev.clientX - startX;
        if (layout.side === 'right') delta = -delta;
        setWidth(startW + delta, true);
      }
      function up() {
        grip.classList.remove('drag');
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        save();
        C.announce && C.announce('File panel width ' + layout.files + ' pixels.');
      }
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
    });

    grip.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 48 : 16;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setWidth(layout.files + (layout.side === 'left' ? -step : step));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setWidth(layout.files + (layout.side === 'left' ? step : -step));
      } else if (e.key === 'Home') {
        e.preventDefault(); setWidth(MIN_W);
      } else if (e.key === 'End') {
        e.preventDefault(); setWidth(MAX_W);
      }
    });
  }

  function mountPreviewGrip() {
    var pv = preview();
    if (!pv || document.getElementById('pvGrip')) return;
    var grip = C.el('div', 'pv-grip');
    grip.id = 'pvGrip';
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('aria-label', 'Resize the chat preview');
    grip.tabIndex = 0;
    grip.title = 'Drag to resize. Arrow keys also work.';
    pv.insertBefore(grip, pv.firstChild);

    grip.addEventListener('pointerdown', function (e) {
      if (!wide() || e.button > 0) return;
      e.preventDefault();
      var startY = e.clientY, startH = layout.preview;
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('drag');
      function move(ev) {
        var delta = ((startY - ev.clientY) / window.innerHeight) * 100;
        setPreview(startH + delta, true);
      }
      function up() {
        grip.classList.remove('drag');
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        save();
      }
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
    });

    grip.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 8 : 3;
      if (e.key === 'ArrowUp') { e.preventDefault(); setPreview(layout.preview + step); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setPreview(layout.preview - step); }
      else if (e.key === 'Home') { e.preventDefault(); setPreview(MIN_P); }
      else if (e.key === 'End') { e.preventDefault(); setPreview(MAX_P); }
    });
  }

  function mountDragHeader() {
    var head = document.querySelector('.fileshead');
    if (!head || head.dataset.panelDrag) return;
    head.dataset.panelDrag = '1';
    head.title = 'Drag across the stage to move this panel to the other side.';
    head.addEventListener('pointerdown', function (e) {
      if (!wide() || e.button > 0) return;
      var startX = e.clientX;
      var ghost = C.el('div', 'panel-ghost');
      ghost.textContent = 'File panel';
      document.body.appendChild(ghost);
      function move(ev) {
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
      }
      function up(ev) {
        head.classList.remove('dragging');
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        ghost.remove();
        if (Math.abs(ev.clientX - startX) > 90) swapSide();
      }
      head.classList.add('dragging');
      move(e);
      head.setPointerCapture(e.pointerId);
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
    });
  }

  function mountReset() {
    var acts = document.querySelector('#v-build .hact');
    if (!acts || document.getElementById('btnResetLayout')) return;
    var b = C.el('button', 'btn ghost sm', 'Reset layout');
    b.id = 'btnResetLayout';
    b.type = 'button';
    b.onclick = reset;
    acts.appendChild(b);
  }

  function mount() {
    mountGrip();
    mountPreviewGrip();
    mountDragHeader();
    mountReset();
    apply();
  }

  window.addEventListener('resize', apply, { passive: true });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
  // The shell may build these panels after the first paint.
  var tries = 0;
  var timer = setInterval(function () {
    mount();
    if (++tries > 20) clearInterval(timer);
  }, 500);

  C.Panels = { apply: apply, mount: mount, reset: reset, swapSide: swapSide, layout: function () { return Object.assign({}, layout); } };
})(window.C);
