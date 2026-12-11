/* ============================================================
   classic / starter — twelve ready prompts on an empty chat
   One tap fills the message box. Nothing is sent.
   English and German, and the shelf follows the language switch.
   ============================================================ */
(function (C) {
  'use strict';

  var KEY = 'lang';

  var TEMPLATES = {
    en: [
      { id: 'email', name: 'Write a short email', line: 'A clear email in a few lines.', prompt: 'Write a short email. Ask for a quick answer and keep it under 120 words. Here is the situation: ' },
      { id: 'explain', name: 'Explain this text', line: 'Plain words, no jargon.', prompt: 'Explain this text in plain words. Keep the meaning and add one short example:\n\n' },
      { id: 'spelling', name: 'Fix my spelling', line: 'Correct words, same voice.', prompt: 'Fix the spelling and grammar in this text. Keep my voice and do not add new ideas:\n\n' },
      { id: 'plan', name: 'Make a plan for today', line: 'Three steps that fit the day.', prompt: 'Make a short plan for today. Give me three steps in order, with a time for each. Here is what I must do: ' },
      { id: 'shorten', name: 'Shorten this', line: 'Half the words, same point.', prompt: 'Shorten this text to about half. Keep every fact and the main point:\n\n' },
      { id: 'translate', name: 'Translate to German', line: 'Natural German, same meaning.', prompt: 'Translate this text into natural German. Keep names and formatting:\n\n' },
      { id: 'product', name: 'Write a product text', line: 'A short text that sells.', prompt: 'Write a short product text. One clear benefit, one line of proof and a simple next step. The product is: ' },
      { id: 'customer', name: 'Answer a customer', line: 'Calm, clear and kind.', prompt: 'Write a calm and clear answer to this customer. Say what we will do and when:\n\n' },
      { id: 'list', name: 'Make a list', line: 'A clean list from my notes.', prompt: 'Turn these notes into a clean list. Group like items and keep it short:\n\n' },
      { id: 'sum', name: 'Sum up a long text', line: 'The point in five lines.', prompt: 'Sum up this long text in five lines or less. Keep the numbers and the decision:\n\n' },
      { id: 'name', name: 'Ideas for a name', line: 'Ten names with a reason.', prompt: 'Give me ten name ideas. Add one short reason to each. It is for: ' },
      { id: 'code', name: 'Check my code', line: 'Find bugs and say why.', prompt: 'Check this code. Find real bugs, say why each one matters, and give the fixed code:\n\n' }
    ],
    de: [
      { id: 'email', name: 'Kurze E-Mail schreiben', line: 'Eine klare E-Mail in wenigen Zeilen.', prompt: 'Schreibe eine kurze E-Mail. Bitte um eine schnelle Antwort und bleib unter 120 Wörtern. Die Lage ist: ' },
      { id: 'explain', name: 'Text erklären', line: 'Einfache Worte, kein Fachjargon.', prompt: 'Erkläre diesen Text in einfachen Worten. Behalte den Sinn und gib ein kurzes Beispiel:\n\n' },
      { id: 'spelling', name: 'Rechtschreibung prüfen', line: 'Richtige Wörter, gleiche Stimme.', prompt: 'Korrigiere Rechtschreibung und Grammatik in diesem Text. Behalte meinen Ton und füge keine neuen Ideen hinzu:\n\n' },
      { id: 'plan', name: 'Plan für heute', line: 'Drei Schritte für den Tag.', prompt: 'Mach einen kurzen Plan für heute. Gib mir drei Schritte in Reihenfolge, mit einer Zeit für jeden. Das muss ich tun: ' },
      { id: 'shorten', name: 'Kürzer fassen', line: 'Halbe Länge, gleicher Punkt.', prompt: 'Kürze diesen Text auf etwa die Hälfte. Behalte alle Fakten und den Hauptpunkt:\n\n' },
      { id: 'translate', name: 'Ins Englische übersetzen', line: 'Natürliches Englisch, gleicher Sinn.', prompt: 'Übersetze diesen Text in natürliches Englisch. Behalte Namen und Formatierung:\n\n' },
      { id: 'product', name: 'Produkttext schreiben', line: 'Ein kurzer Text, der verkauft.', prompt: 'Schreibe einen kurzen Produkttext. Ein klarer Vorteil, eine Zeile als Beleg und ein einfacher nächster Schritt. Das Produkt ist: ' },
      { id: 'customer', name: 'Kunden antworten', line: 'Ruhig, klar und freundlich.', prompt: 'Schreibe eine ruhige und klare Antwort an diesen Kunden. Sag, was wir tun und wann:\n\n' },
      { id: 'list', name: 'Liste machen', line: 'Eine klare Liste aus meinen Notizen.', prompt: 'Mach aus diesen Notizen eine klare Liste. Sortiere Gleiches zusammen und halte sie kurz:\n\n' },
      { id: 'sum', name: 'Langen Text zusammenfassen', line: 'Der Punkt in fünf Zeilen.', prompt: 'Fasse diesen langen Text in höchstens fünf Zeilen zusammen. Behalte die Zahlen und die Entscheidung:\n\n' },
      { id: 'name', name: 'Ideen für einen Namen', line: 'Zehn Namen mit einem Grund.', prompt: 'Gib mir zehn Namensideen. Füge zu jeder einen kurzen Grund hinzu. Es geht um: ' },
      { id: 'code', name: 'Code prüfen', line: 'Fehler finden und erklären.', prompt: 'Prüfe diesen Code. Finde echte Fehler, sag warum sie wichtig sind, und gib den korrigierten Code:\n\n' }
    ]
  };

  var COPY = {
    en: { kicker: 'START', title: 'One tap and you are ready.', label: 'Starter prompts' },
    de: { kicker: 'STARTEN', title: 'Ein Tipp, und es geht los.', label: 'Vorlagen für den Start' }
  };

  function lang() {
    var saved = C.load(KEY, '');
    if (saved === 'en' || saved === 'de') return saved;
    var nav = String((typeof navigator !== 'undefined' && navigator.language) || 'en').toLowerCase();
    return nav.indexOf('de') === 0 ? 'de' : 'en';
  }

  function list(code) {
    return TEMPLATES[code === 'de' ? 'de' : 'en'];
  }

  function find(id) {
    var all = list(lang());
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  function shelf() {
    var code = lang();
    var copy = COPY[code];
    var box = C.el('section', 'starter-shelf');
    box.setAttribute('aria-label', copy.label);
    var head = C.el('div', 'starter-head');
    head.appendChild(C.el('span', 'starter-kicker mono', copy.kicker));
    head.appendChild(C.el('h3', 'starter-title', copy.title));
    box.appendChild(head);
    var grid = C.el('div', 'starter-grid');
    list(code).forEach(function (t) {
      var card = C.el('button', 'starter-card');
      card.type = 'button';
      card.setAttribute('aria-label', t.name + '. ' + t.line);
      card.appendChild(C.el('b', 'starter-name', t.name));
      card.appendChild(C.el('span', 'starter-line', t.line));
      card.onclick = function () { fill(t.id); };
      grid.appendChild(card);
    });
    box.appendChild(grid);
    return box;
  }

  function render(host) {
    if (!host) return null;
    var old = host.querySelector ? host.querySelector('.starter-shelf') : null;
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var box = shelf();
    host.appendChild(box);
    return box;
  }

  function fill(id) {
    var t = find(id);
    if (!t) return false;
    if (C.Composer && C.Composer.setText) C.Composer.setText(t.prompt);
    else {
      var input = document.getElementById('in');
      if (!input) return false;
      input.value = t.prompt;
      input.focus();
    }
    return true;
  }

  function setLang(code) {
    var next = code === 'de' ? 'de' : 'en';
    C.save(KEY, next);
    var old = document.querySelector ? document.querySelector('.starter-shelf') : null;
    if (old && old.parentNode) old.parentNode.replaceChild(shelf(), old);
    return next;
  }

  C.Starter = {
    TEMPLATES: TEMPLATES,
    lang: lang,
    setLang: setLang,
    list: list,
    find: find,
    render: render,
    fill: fill
  };
})(window.C);
