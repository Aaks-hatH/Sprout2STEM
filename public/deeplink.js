'use strict';
/* The page is drawn by React after load, so the browser can't jump to /#contact by itself. The Discord bot links there. */
(() => {
  const id = location.hash.slice(1);
  if (!id) return;
  let n = 0;
  const t = setInterval(() => { const el = document.getElementById(id); if (el) el.scrollIntoView(); if (el || ++n > 50) clearInterval(t); }, 100);
})();
