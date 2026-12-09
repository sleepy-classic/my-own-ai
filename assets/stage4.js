/* ============================================================
   classic / stage 4 — card transitions, build burst, project map
   ============================================================ */
(function (C) {
  'use strict';

  function reduced() {
    return !!(C.Motion && C.Motion.reduced && C.Motion.reduced());
  }
  function drop(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  /* 24 — shared-element transition: the card becomes the stage. */
  var Morph = {
    open: function (card, run, targetSelector) {
      if (typeof run !== 'function') return;
      var thumb = card && card.querySelector ? (card.querySelector('.studio-project-thumb') || card) : null;
      if (!thumb || reduced()) { run(); return; }
      var from = thumb.getBoundingClientRect();
      if (!from.width || !from.height) { run(); return; }

      var ghost = thumb.cloneNode(true);
      ghost.removeAttribute('id');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.className = 'st4-fly ' + (thumb.className || '');
      ghost.style.left = from.left + 'px';
      ghost.style.top = from.top + 'px';
      ghost.style.width = from.width + 'px';
      ghost.style.height = from.height + 'px';
      document.body.appendChild(ghost);

      run();

      requestAnimationFrame(function () {
        var to = document.querySelector(targetSelector);
        var rect = to ? to.getBoundingClientRect() : null;
        if (!rect || !rect.width || !rect.height) { drop(ghost); return; }
        var sx = rect.width / from.width;
        var sy = rect.height / from.height;
        var dx = rect.left - from.left;
        var dy = rect.top - from.top;
        var move = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';

        var anim = ghost.animate([
          { transform: 'translate(0,0) scale(1,1)', opacity: 1 },
          { transform: move, opacity: 1, offset: 0.7 },
          { transform: move, opacity: 0 }
        ], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' });
        anim.onfinish = function () { drop(ghost); };
        anim.oncancel = function () { drop(ghost); };

        to.animate([
          { opacity: 0.35, transform: 'scale(.994)' },
          { opacity: 1, transform: 'scale(1)' }
        ], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
      });
    }
  };

  /* 33 — a short particle burst when a build finishes. */
  var Burst = {
    play: function (anchor) {
      if (reduced() || document.hidden) return;
      var rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
      var x = rect && rect.width ? rect.left + Math.min(56, rect.width / 2) : window.innerWidth / 2;
      var y = rect && rect.height ? rect.top + 24 : 96;
      var layer = document.createElement('div');
      layer.className = 'st4-burst';
      layer.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 14; i++) {
        var dot = document.createElement('i');
        dot.className = 'st4-dot' + (i % 5 === 0 ? ' ok' : '');
        dot.style.left = x + 'px';
        dot.style.top = y + 'px';
        layer.appendChild(dot);
        var a = (Math.PI * 2 * i) / 14 + Math.random() * 0.5;
        var d = 30 + Math.random() * 50;
        dot.animate([
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + (Math.cos(a) * d).toFixed(1) + 'px), calc(-50% + ' +
            (Math.sin(a) * d + 20).toFixed(1) + 'px)) scale(.35)', opacity: 0 }
        ], { duration: 620 + Math.random() * 220, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
      document.body.appendChild(layer);
      setTimeout(function () { drop(layer); }, 1000);
    }
  };

  /* 35 — a readable orbit of project files. Drag turns it; no auto-spin. */
  function Orbit(host, opts) {
    if (!host) return;
    if (host.__st4off) { host.__st4off(); host.__st4off = null; }
    host.textContent = '';
    opts = opts || {};
    var all = Array.isArray(opts.files) ? opts.files.slice() : [];
    var shown = all.slice(0, 10);
    var total = all.length;
    var project = opts.project || 'Current project';

    var ring = document.createElement('div');
    ring.className = 'st4-orbit';
    ring.setAttribute('role', 'group');
    ring.setAttribute('aria-label', 'Project map. Drag the ring to turn, then select a file.');

    var core = document.createElement('div');
    core.className = 'st4-core';
    var name = document.createElement('b');
    name.textContent = project;
    var count = document.createElement('small');
    count.textContent = total + (total === 1 ? ' file' : ' files');
    core.appendChild(name);
    core.appendChild(count);
    ring.appendChild(core);

    var angle = -Math.PI / 2;
    var chips = [];
    shown.forEach(function (path) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'st4-file';
      var base = String(path).split('/').pop();
      var dot = base.lastIndexOf('.');
      var stem = dot > 0 ? base.slice(0, dot) : base;
      var ext = dot > 0 ? base.slice(dot + 1).toUpperCase() : 'FILE';
      var label = document.createElement('span');
      label.textContent = stem.length > 11 ? stem.slice(0, 10) + '…' : stem;
      var meta = document.createElement('small');
      meta.textContent = ext;
      chip.title = path;
      chip.setAttribute('aria-label', path);
      chip.appendChild(label);
      chip.appendChild(meta);
      chip.onclick = function () {
        if (dragged) { dragged = false; return; }
        if (opts.onOpen) opts.onOpen(path);
      };
      ring.appendChild(chip);
      chips.push(chip);
    });

    function place() {
      var w = ring.clientWidth;
      var h = ring.clientHeight;
      if (!w || !h) return;
      var r = Math.max(84, Math.min(w, h) / 2 - 46);
      chips.forEach(function (chip, i) {
        var a = angle + (i * Math.PI * 2) / chips.length;
        var x = Math.cos(a) * r;
        var y = Math.sin(a) * r;
        chip.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      });
    }

    var drag = null;
    var dragged = false;
    function down(e) {
      if (e.button) return;
      drag = { x: e.clientX, a: angle, moved: 0 };
      dragged = false;
      ring.classList.add('dragging');
      try { ring.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function move(e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      angle = drag.a + dx * 0.012;
      place();
    }
    function up() {
      if (!drag) return;
      dragged = drag.moved > 6;
      drag = null;
      ring.classList.remove('dragging');
      if (dragged) setTimeout(function () { dragged = false; }, 320);
    }
    ring.addEventListener('pointerdown', down);
    ring.addEventListener('pointermove', move);
    ring.addEventListener('pointerup', up);
    ring.addEventListener('pointercancel', up);

    function onResize() { place(); }
    window.addEventListener('resize', onResize, { passive: true });

    host.appendChild(ring);
    var hint = document.createElement('p');
    hint.className = 'st4-hint';
    hint.textContent = total > shown.length
      ? 'Showing 10 of ' + total + ' files. Drag to turn. Select a file to open it.'
      : 'Drag the ring to turn. Select a file to open it.';
    host.appendChild(hint);

    place();
    requestAnimationFrame(place);
    if (!reduced()) {
      chips.forEach(function (chip, i) {
        chip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: i * 22, easing: 'ease-out', fill: 'backwards' });
      });
    }

    host.__st4off = function () { window.removeEventListener('resize', onResize); };
  }

  C.Morph = Morph;
  C.Burst = Burst;
  C.Orbit = { render: Orbit };
})(window.C);
