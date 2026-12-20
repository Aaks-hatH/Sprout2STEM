/* Sprout2STEM celebrations for the rules page.
   Tells celebrate.css which celebration is on by setting data-hols on <html>.
   (The home page does this from ocean.js, which also knows the moving holidays.)
   Preview any day: ?holiday=christmas  (halloween, easter, stpat, ...)   Hide: ?holiday=none */
(function () {
  'use strict';
  var root = document.documentElement;
  var KNOWN = ['newyear', 'lunarny', 'valentine', 'piday', 'stpat', 'easter', 'july4', 'halloween', 'diwali', 'hanukkah', 'ramadan', 'eid', 'christmas'];
  var q = '';
  try { q = new URLSearchParams(location.search).get('holiday') || ''; } catch (e) {}

  var list = [];
  if (q === 'none') list = [];
  else if (KNOWN.indexOf(q) !== -1) list = [q];
  else {
    var d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate(); /* fixed-date celebrations only, by the visitor's own date */
    if (md === 1231 || md === 101) list.push('newyear');
    if (md === 213 || md === 214) list.push('valentine');
    if (md === 314) list.push('piday');
    if (md === 316 || md === 317) list.push('stpat');
    if (md >= 1024 && md <= 1031) list.push('halloween');
    if (md >= 1218 && md <= 1226) list.push('christmas');
    if (md === 703 || md === 704) list.push('july4');
  }
  root.setAttribute('data-hols', list.join(' '));
  root.classList.add('xm-snowpage');
})();
