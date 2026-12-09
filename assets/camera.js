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
    sheet.appendChild(C.el('h3', null, 'Camera'));
    sheet.appendChild(C.el('p', 'sd', 'Take a photo or draw a sketch. The image is shown in your turn and sent only with the message you send. It needs a model that can read images.'));

    var preview = C.el('div', 'cam-preview');
    var img = C.el('img');
    img.alt = 'Selected image';
    img.className = 'hide';
    preview.appendChild(img);
    preview.appendChild(C.el('span', 'cam-empty', 'No image yet'));
    sheet.appendChild(preview);

    var current = '';
    var promptInput = C.el('input');
    promptInput.type = 'text';
    promptInput.placeholder = 'What should Classic do with it?';
    promptInput.value = '';
    sheet.appendChild(promptInput);

    var presets = C.el('div', 'cam-presets');
    [
      ['Turn this into a page', 'Turn this photo into a clean, responsive web page. Keep the layout and the text you can read.'],
      ['Describe it', 'Describe this image in detail.'],
      ['Fix the text', 'Read the text in this image and fix its spelling and layout in a short answer.']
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
          C.toast('Image ready. Add a prompt, then attach.');
        } catch (e) { C.toast('Could not read that image.'); }
        input.value = '';
      };
    });

    var row = C.el('div', 'cam-actions');
    var shoot = C.el('button', 'btn sm', 'Take photo');
    shoot.type = 'button';
    shoot.onclick = function () { photo.click(); };
    var choose = C.el('button', 'btn ghost sm', 'Choose photo');
    choose.type = 'button';
    choose.onclick = function () { pick.click(); };
    var use = C.el('button', 'btn sm', 'Attach to chat');
    use.type = 'button';
    use.disabled = true;
    use.onclick = function () {
      if (!current || !C.Composer || !C.Composer.attachImage) return;
      C.Composer.attachImage(current);
      if (promptInput.value.trim()) C.Composer.setText(promptInput.value.trim());
      C.UI.closeSheet();
      C.toast('Photo attached. Send it when you are ready.');
    };
    row.appendChild(shoot);
    row.appendChild(choose);
    row.appendChild(use);
    sheet.appendChild(row);

    sheet.appendChild(C.el('p', 'lm-foot', 'The photo stays in this browser until you send the message. On a phone, the camera opens through the system photo picker.'));

    var sketchRow = C.el('div', 'cam-actions');
    var sketchBtn = C.el('button', 'btn ghost sm', 'Draw a sketch');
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
    sheet.appendChild(C.el('h3', null, 'Sketch'));
    sheet.appendChild(C.el('p', 'sd', 'Draw with a finger or a mouse, then attach the sketch to your message.'));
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
    var clear = C.el('button', 'btn ghost sm', 'Clear');
    clear.type = 'button';
    clear.onclick = function () {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      hasInk = false;
    };
    var use = C.el('button', 'btn sm', 'Attach sketch');
    use.type = 'button';
    use.onclick = function () {
      if (!hasInk) { C.toast('Draw something first.'); return; }
      if (C.Composer && C.Composer.attachImage) C.Composer.attachImage(canvas.toDataURL('image/jpeg', 0.86));
      C.UI.closeSheet();
      C.toast('Sketch attached. Send it when you are ready.');
    };
    row.appendChild(clear);
    row.appendChild(use);
    sheet.appendChild(row);
  }

  C.Camera = { open: open, sketch: openSketch };
})(window.C);
