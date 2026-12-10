'use strict';
// Every class name that the app puts on an element must have a rule in the CSS,
// or be listed below with a reason. A class with no rule is how the Profile
// sheet lost its layout: the rows fell back to the plain button style, the
// label and the value shared a line, and the text ran outside the pill.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const assetDir = path.join(root, 'assets');

// Classes that are read by CSS only as a state suffix (`.md-row.on`,
// `.health-row .dot.ready`) or that switch a mode on <html>/<body>.
const STATE = /^(on|off|hide|open|active|ok|warn|bad|ready|locked|mini-|healthy|warning|failing|voted|think|spin|stop|switch|big|local-tag|focus-mode|keyboard-open|menu-open|on-home|classic-visual-edit)$/;

// Modules that build a whole page as text. Their class names belong to that
// page, which carries its own style block; they are not app classes.
const PAGE_BUILDERS = new Set(['templates.js', 'widgets.js', 'workspace.js']);

// Classes with no rule of their own, and why that is not a fault.
const EXCEPTIONS = {
  // Styled through a parent selector, or used together with a styled class.
  railbtn: 'the button also has .dockbtn, which has the rules',
  'on-connect-card': 'sits inside the home card, which styles its children',
  'studio-custom-shortcut': 'the tile also has .studio-shortcut, which has the rules',
  'focus-exit': 'a button inside .focus-bar, which styles its children',
  'menu-command-intro': 'a text block inside .menu-library, which styles its children',
  // Chat parts. They look right today, so they stay as they are.
  args: 'model call arguments inside a tool row, plain text',
  mtag: 'a short tag inside a chat message, plain text',
  swbg: 'a background layer that follows its parent',
  tool: 'a tool row inside a chat message, styled by .msg',
  welcome: 'the greeting line inside its own card',
  'verify-line': 'one line of check text under a chat message',
  // Widget bar. The add button is a .chip, and the tile name is built at run time.
  'wd-add': 'the button also has .chip, which has the rules',
  'wd-': 'a prefix joined with the widget name at run time, so no bare class'
};

function cssClasses() {
  const out = new Set();
  for (const f of ['classic.css', 'views.css', 'sheets.css']) {
    const css = fs.readFileSync(path.join(assetDir, f), 'utf8');
    css.replace(/\.(-?[A-Za-z_][\w-]*)/g, (m, c) => { out.add(c); return m; });
  }
  return out;
}

// The second argument of el('div', 'a b' + x). Read it as one unit so strings
// from the rest of the call do not leak in.
function secondArg(src, start) {
  let depth = 0, i = start;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      for (i++; i < src.length; i++) {
        if (src[i] === '\\') { i++; continue; }
        if (src[i] === q) break;
      }
      continue;
    }
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ',' && depth === 0) return src.slice(start, i);
    else if (ch === ')' || ch === ']') {
      if (depth === 0) return src.slice(start, i);
      depth--;
    }
  }
  return src.slice(start, i);
}

function usedClasses() {
  const found = new Map();
  const add = (cls, where) => {
    if (!/^[A-Za-z][\w-]*$/.test(cls)) return;
    if (!found.has(cls)) found.set(cls, where);
  };
  const tokens = (s) => String(s).split(/\s+/).filter(Boolean);

  for (const f of fs.readdirSync(assetDir).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(assetDir, f), 'utf8');
    let m;
    const re = /\bel\(\s*(['"`])[^'"`]*\1\s*,/g;
    while ((m = re.exec(src))) {
      const arg = secondArg(src, m.index + m[0].length);
      for (const lit of arg.match(/'[^']*'|"[^"]*"/g) || []) {
        tokens(lit.slice(1, -1)).forEach((t) => add(t, f + ' el()'));
      }
    }
    const re2 = /\.className\s*=\s*(['"])(.+?)\1|classList\.(?:add|toggle|remove)\(\s*(['"])(.+?)\3/g;
    while ((m = re2.exec(src))) tokens(m[2] || m[4]).forEach((t) => add(t, f + ' className'));
    if (PAGE_BUILDERS.has(f)) continue;
    const re3 = /class=(["'])([^"']+)\1/g;
    while ((m = re3.exec(src))) tokens(m[2]).forEach((t) => add(t, f + ' innerHTML'));
  }

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  html.replace(/class="([^"]+)"/g, (m, c) => {
    tokens(c).forEach((t) => add(t, 'index.html'));
    return m;
  });
  return found;
}

test('every class used by the app has a CSS rule', () => {
  const defined = cssClasses();
  const used = usedClasses();
  const unlisted = [...used.keys()]
    .filter((c) => !defined.has(c) && !STATE.test(c) && !EXCEPTIONS[c])
    .sort()
    .map((c) => c + ' (' + used.get(c) + ')');
  assert.deepStrictEqual(unlisted, [], 'classes with no CSS rule:\n' + unlisted.join('\n'));
});

test('the sheet rows have their own box, not the plain button look', () => {
  const css = fs.readFileSync(path.join(assetDir, 'sheets.css'), 'utf8');
  const need = ['pf-row', 'pf-txt', 'pf-arrow', 'pf-head', 'pf-av', 'pf-cat',
    'md-row', 'md-txt', 'md-dot', 'md-tag', 'md-head', 'md-why',
    'pl-list', 'pl-row', 'pl-cat', 'pl-txt', 'mini'];
  const missing = need.filter((c) => !new RegExp('\\.' + c + '\\{').test(css));
  assert.deepStrictEqual(missing, [], 'sheet classes with no rule: ' + missing.join(', '));
  const row = css.match(/\.pf-row\{([^}]*)\}/)[1];
  assert.match(row, /flex-direction|display:flex/);
  assert.match(row, /width:100%/);
  assert.match(row, /max-width:100%/);
});
