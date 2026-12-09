/* ============================================================
   classic / camera — a photo or a sketch into the chat
   ============================================================ */
(function (C) {
  'use strict';

  function shrink(source, max) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, (max || 1200) / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = reject;
      img.src = source;
    });
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Photo'));
    sheet.appendChild(C.el('p', 'sd', 'Take a photo or pick one from this device. It shows in your message and leaves only when you send. Pick a model that can read images.'));

    var preview = C.el('div', 'cam-preview');
    var img = C.el('img');
    img.alt = 'Selected image';
    img.className = 'hide';
    preview.appendChild(img);
    preview.appendChild(C.el('span', 'cam-empty', 'Nothing chosen yet'));
    sheet.appendChild(preview);

    var current = '';
    var promptInput = C.el('input');
    promptInput.type = 'text';
    promptInput.placeholder = 'What should I do with this?';
    promptInput.value = '';
    sheet.appendChild(promptInput);

    var presets = C.el('div', 'cam-presets');
    [
      ['Make a page', 'Turn this photo into a clean web page that works on a phone. Keep the layout and the words you can read.'],
      ['Describe', 'Say what is in this image, in order from the main subject outward.'],
      ['Fix text', 'Read the words in this image and give them back with the spelling and layout corrected. Keep it short.']
    ].forEach(function (p) {
      var b = C.el('button', 'chip act', p[0]);
      b.type = 'button';
      b.onclick = function () {
        promptInput.value = p[1];
        promptInput.focus();
      };
      presets.appendChild(b);
    });
    sheet.appendChild(presets);

    var photo = document.createElement('input');
    photo.type = 'file';
    photo.accept = 'image/*';
    photo.setAttribute('capture', 'environment');
    photo.className = 'hide';
    var pick = document.createElement('input');
    pick.type = 'file';
    pick.accept = 'image/*';
    pick.className = 'hide';
    sheet.appendChild(photo);
    sheet.appendChild(pick);

    function setImage(url) {
      current = url;
      img.src = url;
      img.classList.remove('hide');
      var empty = preview.querySelector('.cam-empty');
      if (empty) empty.classList.add('hide');
      use.disabled = false;
    }

    [photo, pick].forEach(function (input) {
      input.onchange = async function () {
        var f = input.files && input.files[0];
        if (!f) return;
        try {
          var data = await readFile(f);
          setImage(await shrink(data));
          C.toast('Photo ready. Add a line, then send.');
        } catch (e) { C.toast('That image could not be read.'); }
        input.value = '';
      };
    });

    var row = C.el('div', 'cam-actions');
    var shoot = C.el('button', 'btn sm', 'Camera');
    shoot.type = 'button';
    shoot.onclick = function () { photo.click(); };
    var choose = C.el('button', 'btn ghost sm', 'From files');
    choose.type = 'button';
    choose.onclick = function () { pick.click(); };
    var use = C.el('button', 'btn sm', 'Add to message');
    use.type = 'button';
    use.disabled = true;
    use.onclick = function () {
      if (!current || !C.Composer || !C.Composer.attachImage) return;
      C.Composer.attachImage(current);
      if (promptInput.value.trim()) C.Composer.setText(promptInput.value.trim());
      C.UI.closeSheet();
      C.toast('Photo added. Send it when you are ready.');
    };
    row.appendChild(shoot);
    row.appendChild(choose);
    row.appendChild(use);
    sheet.appendChild(row);

    sheet.appendChild(C.el('p', 'lm-foot', 'The photo stays in this browser until you send. On a phone, the camera opens from the system picker.'));

    var sketchRow = C.el('div', 'cam-actions');
    var sketchBtn = C.el('button', 'btn ghost sm', 'Draw one');
    sketchBtn.type = 'button';
    sketchRow.appendChild(sketchBtn);
    sheet.appendChild(sketchRow);

    sketchBtn.onclick = function () {
      C.UI.closeSheet();
      openSketch();
    };
  }

  function openSketch() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Draw'));
    sheet.appendChild(C.el('p', 'sd', 'Draw with a finger or a mouse. Then add the drawing to your message.'));
    var wrap = C.el('div', 'sketch-wrap');
    var canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 560;
    canvas.className = 'sketch-canvas';
    wrap.appendChild(canvas);
    sheet.appendChild(wrap);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111111';
    var drawing = false, hasInk = false, last = null;

    function pos(ev) {
      var r = canvas.getBoundingClientRect();
      var p = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
      return {
        x: (p.clientX - r.left) * (canvas.width / r.width),
        y: (p.clientY - r.top) * (canvas.height / r.height)
      };
    }
    function down(ev) {
      ev.preventDefault();
      drawing = true;
      last = pos(ev);
    }
    function move(ev) {
      if (!drawing) return;
      ev.preventDefault();
      var p = pos(ev);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      hasInk = true;
    }
    function up() { drawing = false; }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointerleave', up);

    var row = C.el('div', 'cam-actions');
    var clear = C.el('button', 'btn ghost sm', 'Start again');
    clear.type = 'button';
    clear.onclick = function () {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      hasInk = false;
    };
    var use = C.el('button', 'btn sm', 'Add the drawing');
    use.type = 'button';
    use.onclick = function () {
      if (!hasInk) { C.toast('Draw something first, then add it.'); return; }
      if (C.Composer && C.Composer.attachImage) C.Composer.attachImage(canvas.toDataURL('image/jpeg', 0.86));
      C.UI.closeSheet();
      C.toast('Drawing added. Send it when you are ready.');
    };
    row.appendChild(clear);
    row.appendChild(use);
    sheet.appendChild(row);
  }

  C.Camera = { open: open, sketch: openSketch };
})(window.C);
