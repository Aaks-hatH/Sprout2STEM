/* ROGUE AI: integrity monitor (player side).
   Reports WHEN a team leaves the page, copies or pastes, right-clicks, presses a screenshot / dev-tools shortcut,
   or opens a browser side panel. It never reads what was copied or typed outside the answer box, and it does nothing in demo sessions.
   Players are told about this on the join screen.

   Google Lens: a web page cannot see Lens. It can only see what Lens usually causes, so this watches for:
   - the right-click menu (where "Search with Google Lens" lives), then the player leaving the page within 8 seconds
   - Chrome's side panel opening (Lens results open there), which makes the page suddenly narrower
   Treat these as "worth a look", not proof. */
(() => {
'use strict';
let getTok = () => '', started = false, q = [], flushT = null;
let cid; try { cid = sessionStorage.getItem('rogue_cid'); if (!cid) { cid = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('rogue_cid', cid); } } catch { cid = Math.random().toString(36).slice(2, 10); }
const now = () => Date.now();

function flush() {
  clearTimeout(flushT); flushT = null;
  const tok = getTok(); if (!tok) { q = []; return; }
  const events = q.splice(0, 20);
  try { fetch('/api/rogue/track', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Team': tok }, body: JSON.stringify({ cid, events }) }).catch(() => {}); } catch { /* monitoring must never break the game */ }
  if (q.length) flushT = setTimeout(flush, 500);
}
function note(kind, data, urgent) {
  q.push({ kind, data: data || {} }); if (q.length > 60) q.shift();
  if (urgent) flush(); else if (!flushT) flushT = setTimeout(flush, 600);
}

/* The most recent moment something Lens-like happened (a right-click or a long press). */
let lastCtx = 0;
function leftPage(at, away, what) {
  if (lastCtx && at - lastCtx < 8000) { note('lens_suspect', { why: `${what} ${Math.max(0, Math.round((at - lastCtx) / 1000))}s after a right-click or long-press`, ms: away }); lastCtx = 0; }
}

function start(tokenFn) {
  getTok = tokenFn; if (started) return; started = true;
  const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  note('page_load', { where: nav.type === 'reload' ? 'reload' : 'open' });

  /* Leaving the page: another tab, a minimised window, or another app covering the browser */
  let hiddenAt = 0, blurAt = 0, hiddenWhileBlurred = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = now(); hiddenWhileBlurred = true; note('tab_hidden', {}, true); }
    else if (hiddenAt) { const ms = now() - hiddenAt; note('tab_away', { ms }, true); leftPage(hiddenAt, ms, 'left the page'); hiddenAt = 0; }
  });
  /* Clicking into another window or browser panel while the page stays visible (split screen, Lens overlay, a second app) */
  window.addEventListener('blur', () => { if (!blurAt) { blurAt = now(); hiddenWhileBlurred = document.visibilityState === 'hidden'; } });
  window.addEventListener('focus', () => {
    if (!blurAt) return; const ms = now() - blurAt, at = blurAt; blurAt = 0;
    if (!hiddenWhileBlurred && ms >= 1500) { note('focus_lost', { ms }, true); leftPage(at, ms, 'clicked outside the page'); }
    hiddenWhileBlurred = false;
  });

  /* Copy, cut and paste. Only the length and where it happened are sent, never the text. */
  const where = (t) => (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') ? 'answer' : 'page');
  const sel = () => String(window.getSelection ? window.getSelection() : '').length;
  document.addEventListener('copy', (e) => note('copy', { where: where(e.target), len: sel() || (e.target && e.target.value ? e.target.value.length : 0) }));
  document.addEventListener('cut', (e) => note('cut', { where: where(e.target), len: sel() }));
  document.addEventListener('paste', (e) => note('paste', { where: where(e.target), len: ((e.clipboardData && e.clipboardData.getData('text')) || '').length }));

  /* Right-click menu: where "Search with Google Lens" is offered. Long press does the same on phones. */
  document.addEventListener('contextmenu', (e) => { lastCtx = now(); note('right_click', { where: (e.target && e.target.tagName ? e.target.tagName.toLowerCase() : 'page') }); });
  let lp = 0; document.addEventListener('touchstart', () => { clearTimeout(lp); lp = setTimeout(() => { lastCtx = now(); note('long_press', {}); }, 700); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach((t) => document.addEventListener(t, () => clearTimeout(lp), { passive: true }));

  /* Keyboard shortcuts for screenshots, developer tools and printing (no other keys are looked at) */
  let lastDev = 0;
  document.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (e.key === 'PrintScreen') return note('screenshot_key', { key: 'PrintScreen' }, true);
    if (e.metaKey && e.shiftKey && (k === 's' || ['Digit3', 'Digit4', 'Digit5'].includes(e.code))) return note('screenshot_key', { key: 'Win/Cmd+Shift+' + (k === 's' ? 'S' : e.code.slice(-1)) }, true);
    if (e.key === 'F12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (e.metaKey && e.altKey && ['KeyI', 'KeyJ', 'KeyC'].includes(e.code)) || (e.ctrlKey && k === 'u')) { lastDev = now(); return note('devtools_key', { key: e.key === 'F12' ? 'F12' : (e.ctrlKey ? 'Ctrl' : 'Cmd') + (e.shiftKey ? '+Shift' : '') + '+' + (e.key || '').toUpperCase() }, true); }
    if (mod && k === 'p') note('print_key', { key: 'Ctrl/Cmd+P' });
  });
  window.addEventListener('beforeprint', () => note('print_key', { key: 'print' }));

  /* A browser panel opening beside or below the page makes it suddenly smaller while the window itself stays the same size.
     Chrome shows Google Lens results in a side panel; docked DevTools do the same. Zoom and real window resizes are ignored. */
  let baseW = innerWidth, baseH = innerHeight, baseOW = outerWidth, baseOH = outerHeight, dpr = devicePixelRatio, wOpen = false, hOpen = false, rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
    if (Math.abs(outerWidth - baseOW) > 60 || Math.abs(outerHeight - baseOH) > 60 || Math.abs(devicePixelRatio - dpr) > 0.01) { baseW = innerWidth; baseH = innerHeight; baseOW = outerWidth; baseOH = outerHeight; dpr = devicePixelRatio; wOpen = hOpen = false; return; }
    const dw = baseW - innerWidth, dh = baseH - innerHeight;
    if (!wOpen && dw > 240) { wOpen = true; if (now() - lastDev < 15000) note('devtools_open', { gap: dw }, true); else { note('panel_open', { gap: dw }, true); note('lens_suspect', { why: 'a browser side panel opened (Google Lens results open here)', gap: dw }, true); } }
    else if (wOpen && dw < 80) { wOpen = false; note('panel_closed', { gap: dw }); }
    if (!hOpen && dh > 220 && innerWidth > 700) { hOpen = true; note('devtools_open', { gap: dh }, true); } else if (hOpen && dh < 80) hOpen = false;
  }, 700); });

  /* Heartbeat, so the host can tell when two browsers are playing as the same team */
  setInterval(() => { if (document.visibilityState === 'visible') note('ping', {}, true); }, 20000);
  /* Make sure nothing is left unsent when the page closes */
  addEventListener('pagehide', flush);
}

window.RogueIntegrity = { start, note: (k, d) => { if (started) note(k, d); } };
})();
