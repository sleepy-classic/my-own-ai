/* ============================================================
   classic / hero — one small WebGL form on the landing screen
   ============================================================ */
(function (C) {
  'use strict';

  var current = null;

  function parseColor(value, fallback) {
    value = String(value || '').trim();
    var m = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    }
    m = value.match(/^rgba?\(([^)]+)\)/i);
    if (m) {
      var p = m[1].split(',').map(function (x) { return parseFloat(x); });
      return [p[0] / 255, p[1] / 255, p[2] / 255];
    }
    return fallback || [0.63, 0.63, 0.67];
  }

  var VERT = [
    'attribute vec3 aPos;',
    'attribute vec3 aNormal;',
    'uniform mat3 uRot;',
    'uniform float uAspect;',
    'varying vec3 vN;',
    'varying vec3 vP;',
    'void main() {',
    '  vec3 p = uRot * aPos;',
    '  vP = p;',
    '  vN = uRot * aNormal;',
    '  float z = p.z + 4.2;',
    '  gl_Position = vec4(p.x * 2.2 / (uAspect * z), p.y * 2.2 / z, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    'precision mediump float;',
    'varying vec3 vN;',
    'varying vec3 vP;',
    'uniform vec3 uColor;',
    'uniform vec3 uEdge;',
    'void main() {',
    '  vec3 n = normalize(vN);',
    '  vec3 v = normalize(-vP);',
    '  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.0);',
    '  float light = max(dot(n, normalize(vec3(0.35, 0.75, 0.55))), 0.0);',
    '  vec3 col = mix(uColor, uEdge, 0.34 + 0.46 * light) + fres * uEdge * 0.55;',
    '  float a = 0.20 + 0.26 * light + 0.38 * fres;',
    '  gl_FragColor = vec4(col, a);',
    '}'
  ].join('\n');

  var T = (1 + Math.sqrt(5)) / 2;
  var BASE = [
    [-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0],
    [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T],
    [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]
  ].map(function (p) {
    var l = Math.hypot(p[0], p[1], p[2]) || 1;
    return [p[0] / l, p[1] / l, p[2] / l];
  });

  var FACES = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];

  function geometry() {
    var pos = [];
    var nor = [];
    FACES.forEach(function (f) {
      var a = BASE[f[0]], b = BASE[f[1]], c = BASE[f[2]];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy;
      var ny = uz * vx - ux * vz;
      var nz = ux * vy - uy * vx;
      var len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      [a, b, c].forEach(function (p) {
        pos.push(p[0], p[1], p[2]);
        nor.push(nx, ny, nz);
      });
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), count: pos.length / 3 };
  }

  function rotation(rx, ry) {
    var cy = Math.cos(ry), sy = Math.sin(ry);
    var cx = Math.cos(rx), sx = Math.sin(rx);
    // column-major mat3 for Ry * Rx
    return new Float32Array([
      cy, 0, -sy,
      sy * sx, cx, cy * sx,
      sy * cx, -sx, cy * cx
    ]);
  }

  function shader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function destroy() {
    if (!current) return;
    current.stop();
    current = null;
  }

  function parallax(host, reduced) {
    if (reduced) {
      host.style.setProperty('--p', '0');
      return function () { host.style.removeProperty('--p'); };
    }
    var scroller = document.getElementById('homeDashboard');
    if (!scroller) return function () { };
    var ticking = false;
    function paint() {
      ticking = false;
      var y = scroller.scrollTop || 0;
      var p = Math.min(1, Math.max(0, y / 320));
      host.style.setProperty('--p', p.toFixed(3));
      document.body.classList.toggle('home-scrolled', y > 8);
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(paint);
    }
    scroller.addEventListener('scroll', onScroll, { passive: true });
    paint();
    return function () {
      scroller.removeEventListener('scroll', onScroll);
      document.body.classList.remove('home-scrolled');
      host.style.removeProperty('--p');
    };
  }

  function mount(host, canvas, fallback) {
    destroy();
    if (!host || !canvas) return;

    if (C.Motion) C.Motion.apply();
    var reduce = C.Motion && C.Motion.reduced();
    var motionReduced = reduce;
    var mqGlass = window.matchMedia ? window.matchMedia('(prefers-reduced-transparency: reduce)') : null;
    var glassless = !!(mqGlass && mqGlass.matches);
    var detach = parallax(host, reduce);
    var gl = null;
    if (!reduce && !glassless) {
      try {
        gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
      } catch (e) { gl = null; }
    }

    function fallbackOn() {
      if (fallback) fallback.classList.remove('hide');
      canvas.classList.add('hide');
    }
    function fallbackState() { return { running: false, visible: false, webgl: false, p: host.style.getPropertyValue('--p') }; }

    if (!gl) {
      fallbackOn();
      current = { stop: detach, state: fallbackState };
      return;
    }
    if (!('IntersectionObserver' in window) || !('ResizeObserver' in window)) {
      fallbackOn();
      current = { stop: detach, state: fallbackState };
      return;
    }

    var vs = shader(gl, gl.VERTEX_SHADER, VERT);
    var fs = shader(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { fallbackOn(); current = { stop: detach, state: fallbackState }; return; }
    var program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      fallbackOn();
      current = { stop: detach, state: fallbackState };
      return;
    }
    gl.useProgram(program);

    var geo = geometry();
    var posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);
    var norBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, norBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.nor, gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(program, 'aPos');
    var aNor = gl.getAttribLocation(program, 'aNormal');
    gl.enableVertexAttribArray(aPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aNor);
    gl.bindBuffer(gl.ARRAY_BUFFER, norBuf);
    gl.vertexAttribPointer(aNor, 3, gl.FLOAT, false, 0, 0);

    var uRot = gl.getUniformLocation(program, 'uRot');
    var uAspect = gl.getUniformLocation(program, 'uAspect');
    var uColor = gl.getUniformLocation(program, 'uColor');
    var uEdge = gl.getUniformLocation(program, 'uEdge');

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    var rootStyle = getComputedStyle(document.documentElement);
    var color = parseColor(rootStyle.getPropertyValue('--a1'), [0.63, 0.63, 0.67]);
    var edge = parseColor(rootStyle.getPropertyValue('--a3'), [0.96, 0.96, 0.96]);

    var aspect = 1;
    function resize() {
      var box = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(box.width * dpr));
      var h = Math.max(1, Math.round(box.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      aspect = box.width / Math.max(1, box.height);
    }
    resize();

    var targetX = 0.18, targetY = 0, rx = 0.18, ry = 0;
    var visual = canvas.parentElement || canvas;
    function point(e) {
      var r = visual.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var nx = (e.clientX - r.left) / r.width - 0.5;
      var ny = (e.clientY - r.top) / r.height - 0.5;
      targetY = nx * 1.2;
      targetX = 0.18 + ny * 0.7;
    }
    function reset() { targetX = 0.18; targetY = 0; }
    visual.addEventListener('pointermove', point, { passive: true });
    visual.addEventListener('pointerleave', reset, { passive: true });

    var running = false;
    var visible = true;
    var raf = 0;

    function frame() {
      raf = 0;
      if (!running) return;
      if (motionReduced || (mqGlass && mqGlass.matches)) {
        stop();
        fallbackOn();
        return;
      }
      rx += (targetX - rx) * 0.07;
      ry += (targetY - ry) * 0.07;
      targetY += 0.0016;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix3fv(uRot, false, rotation(rx, ry));
      gl.uniform1f(uAspect, aspect);
      gl.uniform3fv(uColor, color);
      gl.uniform3fv(uEdge, edge);
      gl.drawArrays(gl.TRIANGLES, 0, geo.count);
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running || document.hidden) return;
      running = true;
      resize();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    var io = new IntersectionObserver(function (entries) {
      visible = entries.some(function (x) { return x.isIntersecting; });
      if (visible) start();
      else stop();
    }, { threshold: 0 });
    io.observe(canvas);

    var ro = new ResizeObserver(function () { resize(); });
    ro.observe(canvas);

    function onVisibility() {
      if (document.hidden) stop();
      else if (visible) start();
    }
    document.addEventListener('visibilitychange', onVisibility);

    var themeObs = new MutationObserver(function () {
      var s = getComputedStyle(document.documentElement);
      color = parseColor(s.getPropertyValue('--a1'), color);
      edge = parseColor(s.getPropertyValue('--a3'), edge);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // One path for both preferences, so turning a preference back off restores the scene.
    function applyPrefs() {
      motionReduced = !!(C.Motion && C.Motion.reduced());
      var glasslessNow = !!(mqGlass && mqGlass.matches);
      if (motionReduced || glasslessNow) {
        stop();
        fallbackOn();
        return;
      }
      if (fallback) fallback.classList.add('hide');
      canvas.classList.remove('hide');
      if (visible) start();
    }

    var motionObs = new MutationObserver(applyPrefs);
    motionObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });

    function onGlass() { applyPrefs(); }
    if (mqGlass) {
      if (mqGlass.addEventListener) mqGlass.addEventListener('change', onGlass);
      else if (mqGlass.addListener) mqGlass.addListener(onGlass);
    }

    start();

    current = {
      stop: function () {
        stop();
        io.disconnect();
        ro.disconnect();
        themeObs.disconnect();
        motionObs.disconnect();
        if (mqGlass) {
          if (mqGlass.removeEventListener) mqGlass.removeEventListener('change', onGlass);
          else if (mqGlass.removeListener) mqGlass.removeListener(onGlass);
        }
        document.removeEventListener('visibilitychange', onVisibility);
        visual.removeEventListener('pointermove', point);
        visual.removeEventListener('pointerleave', reset);
        detach();
      },
      state: function () {
        return { running: running, visible: visible, webgl: !canvas.classList.contains('hide'), p: host.style.getPropertyValue('--p'), rx: Number(rx.toFixed(3)), ry: Number(ry.toFixed(3)) };
      }
    };
  }

  C.Hero = {
    mount: mount,
    destroy: destroy,
    state: function () { return current && current.state ? current.state() : null; }
  };
})(window.C);
