/* The tap walk: shared by the browser test and by a manual run.
   It walks the real buttons of Classic in a real browser and reports every
   button whose middle point does not land on the button. */

const VIEWS = ['menu', 'chat', 'build', 'workflows'];
const SHEETS = [
  ['profile', 'openProfile'],
  ['models', 'openModels'],
  ['prompts', 'openPrompts'],
  ['plans', 'openPlans']
];

/* This source runs inside the page. It defines window.__tapWalk(scope). */
const SOURCE = function () {
  window.__tapDesc = function (el) {
    if (!el) return 'nothing';
    let out = el.tagName.toLowerCase();
    if (el.id) out += '#' + el.id;
    if (el.className && typeof el.className === 'string' && el.className.trim()) {
      out += '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.');
    }
    return out;
  };

  window.__tapWalk = function (scopeSelection) {
    const scope = scopeSelection ? document.querySelector(scopeSelection) : document;
    if (!scope) return { error: 'no scope ' + scopeSelection, buttons: [], blocked: [], short: [], unnamed: [] };
    const blocked = [], short = [], unnamed = [], buttons = [];
    for (const b of Array.from(scope.querySelectorAll('button'))) {
      const css = getComputedStyle(b);
      if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) < 0.05) continue;
      if (!b.getClientRects().length) continue;
      // Put the button in the middle of the screen first, the way a person
      // scrolls to it before tapping.
      try { b.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } catch (e) { b.scrollIntoView(); }
      const r = b.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const name = (b.getAttribute('aria-label') || b.textContent || b.title || '').trim().replace(/\s+/g, ' ').slice(0, 48);
      // A small control may carry its touch area on a generated layer.
      let tapW = Math.round(r.width), tapH = Math.round(r.height);
      if (tapH < 43.5) {
        const after = getComputedStyle(b, '::after');
        const afterH = parseFloat(after.height);
        const afterW = parseFloat(after.width);
        if (after.content && after.content !== 'none' && afterH >= 43.5) {
          tapH = Math.round(afterH);
          if (afterW > tapW) tapW = Math.round(afterW);
        }
      }
      const row = { name: name, id: b.id || '', tag: window.__tapDesc(b), w: Math.round(r.width), h: Math.round(r.height), tap: tapW + 'x' + tapH, x: Math.round(r.left), y: Math.round(r.top) };
      buttons.push(row);
      if (!name) unnamed.push(row.tag);
      if (tapH < 43.5) short.push(row);
      if (b.disabled) continue;
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      if (cy < 0 || cy > innerHeight || cx < 0 || cx > innerWidth) {
        blocked.push({ name: row.name, tag: row.tag, box: row.w + 'x' + row.h, at: cx + ',' + cy, hit: 'outside the screen' });
        continue;
      }
      const hit = document.elementFromPoint(cx, cy);
      const ok = hit && (hit === b || b.contains(hit));
      if (!ok) blocked.push({ name: row.name, tag: row.tag, box: row.w + 'x' + row.h, at: cx + ',' + cy, hit: window.__tapDesc(hit) });
    }
    return {
      screen: document.documentElement.scrollWidth + 'x' + document.documentElement.scrollHeight,
      viewport: innerWidth + 'x' + innerHeight,
      sideways: document.documentElement.scrollWidth - innerWidth,
      buttons: buttons.length,
      blocked, short, unnamed
    };
  };
};

function pageReady(page) {
  return page.evaluate(SOURCE);
}

/* Walk every screen. Returns one record per screen. */
async function audit(page) {
  await pageReady(page);
  // The opening screen and the first-run card are allowed to be modal: close
  // them the way a person does before the walk starts.
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => {
    const skip = document.querySelector('.intro .btn.ghost');
    if (skip) skip.click();
    const gate = document.querySelector('#authGate .linky');
    if (gate && !document.getElementById('authGate').classList.contains('hide')) gate.click();
  });
  await page.waitForTimeout(500);
  const out = {};
  for (const view of VIEWS) {
    await page.evaluate((v) => {
      const b = document.querySelector('.dockbtn[data-view="' + v + '"]');
      if (b) b.click();
    }, view);
    await page.waitForTimeout(600);
    out[view] = await page.evaluate(() => window.__tapWalk('.view:not(.hide)'));
  }
  if (await page.$('#moreBtn')) {
    await page.evaluate(() => document.getElementById('moreBtn').click());
    await page.waitForTimeout(600);
    out.more = await page.evaluate(() => window.__tapWalk('#menuSheet .menu-panel'));
    const close = await page.$('#menuClose');
    if (close) { await close.click(); await page.waitForTimeout(400); }
  }
  for (const [name, opener] of SHEETS) {
    await page.evaluate((fn) => { try { window.C.Plus[fn](); } catch (e) { return String(e); } }, opener);
    await page.waitForTimeout(600);
    out['sheet:' + name] = await page.evaluate(() => window.__tapWalk('#modal'));
    await page.evaluate(() => { try { window.C.UI.closeSheet(); } catch (e) { /* already closed */ } });
    await page.waitForTimeout(350);
  }
  return out;
}

module.exports = { SOURCE, audit, VIEWS, SHEETS };
