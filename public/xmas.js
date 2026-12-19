/* Sprout2STEM holiday decor: light garland, snowfall, santa hat, on/off toggle.
   One file, no dependencies. Include on any page with:
     <script src="/xmas.js" defer></script>
   Admin pages use data-xmas="lite" (garland only, no snow).

   Season: Dec 1 through Jan 2 (visitor's local time).
   Overrides:  ?xmas=on  forces it on any day,  ?xmas=off  hides it for that visit.
   Visitors can switch it off with the tree button; the choice is remembered. */
(function () {
  'use strict';

  var script = document.currentScript;
  var lite = !!(script && script.getAttribute('data-xmas') === 'lite');
  var NS = 'http://www.w3.org/2000/svg';
  var KEY = 'xmas-decor';

  /* ---- season gate ---- */
  function inSeason() {
    var d = new Date();
    var m = d.getMonth();
    return m === 11 || (m === 0 && d.getDate() <= 2);
  }
  var param = '';
  try { param = new URLSearchParams(location.search).get('xmas') || ''; } catch (e) {}
  if (param === 'off') return;
  var forced = param === 'on';
  if (!forced && !inSeason()) return;

  var userOff = false;
  try { userOff = !forced && localStorage.getItem(KEY) === 'off'; } catch (e) {}

  var reduced = false;
  try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* stylesheet, resolved next to this script */
  var cssHref = '/xmas.css';
  try { if (script && script.src) cssHref = new URL('xmas.css', script.src).href; } catch (e) {}
  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = cssHref;
  document.head.appendChild(link);

  var root = document.documentElement;
  var garland = null, wash = null, snowCanvas = null, toggle = null;
  var raf = 0, flakes = [], resizeTimer = 0, running = false;

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---- garland ---- */
  function buildGarland() {
    if (garland) garland.remove();
    var W = Math.max(320, window.innerWidth);
    var small = W < 640;
    var sag = small ? 15 : 24;
    var span = small ? 170 : 250;
    var n = Math.max(2, Math.round(W / span));
    var x0 = -8, x1 = W + 8, step = (x1 - x0) / n;
    var H = sag + 50;

    var svg = el('svg', {
      'class': 'xmas-garland', 'aria-hidden': 'true', 'focusable': 'false',
      width: W, height: H, viewBox: '0 0 ' + W + ' ' + H
    });
    svg.setAttribute('role', 'presentation');

    var defs = el('defs', {}, svg);
    function ballGrad(id, hi, mid, lo) {
      var g = el('radialGradient', { id: id, cx: '35%', cy: '30%', r: '75%' }, defs);
      el('stop', { offset: '0', 'stop-color': hi }, g);
      el('stop', { offset: '0.5', 'stop-color': mid }, g);
      el('stop', { offset: '1', 'stop-color': lo }, g);
    }
    ballGrad('xm-red', '#ff9aa6', '#e0263f', '#7d0f1c');
    ballGrad('xm-gold', '#fff1b0', '#e9bd3c', '#8a6412');
    ballGrad('xm-blue', '#bfe6ff', '#3d8fe0', '#16427e');

    /* swagged rope */
    var d = 'M' + x0 + ',2';
    var xs = [];
    for (var i = 0; i <= n; i++) xs.push(x0 + i * step);
    for (i = 1; i <= n; i++) d += ' Q' + (xs[i - 1] + step / 2) + ',' + (2 + 2 * sag) + ' ' + xs[i] + ',2';

    var rope = el('path', { d: d, 'class': 'xm-pine-a' }, svg);
    el('path', { d: d, 'class': 'xm-pine-b' }, svg);
    el('path', { d: d, 'class': 'xm-pine-c' }, svg);

    /* bulbs, hung at even spacing along the rope */
    var L = rope.getTotalLength();
    var gap = small ? 24 : 30;
    var count = 0;
    for (var s = gap / 2; s < L; s += gap) {
      var p = rope.getPointAtLength(s);
      var nearJoint = false;
      for (var j = 0; j < xs.length; j++) if (Math.abs(p.x - xs[j]) < 16) { nearJoint = true; break; }
      if (nearJoint) continue;
      var g = el('g', {
        'class': 'xm-bulb c' + (count % 5) + ' xm-t' + (count % 4),
        transform: 'translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ') scale(0.75)'
      }, svg);
      el('line', { x1: 0, y1: 0, x2: 0, y2: 4, 'class': 'xm-wire' }, g);
      el('circle', { cx: 0, cy: 15, r: 13, 'class': 'xm-halo' }, g);
      el('rect', { x: -2.8, y: 3.5, width: 5.6, height: 5, rx: 1.2, 'class': 'xm-socket' }, g);
      el('path', { d: 'M0,7.5 C-6,9.5 -6.5,17.5 0,22 C6.5,17.5 6,9.5 0,7.5Z', 'class': 'xm-glass' }, g);
      el('ellipse', { cx: -1.9, cy: 13, rx: 0.9, ry: 2.3, 'class': 'xm-shine' }, g);
      count++;
    }

    /* holly + bow or hanging ball at every swag joint */
    var balls = ['xm-red', 'xm-gold', 'xm-blue'];
    for (i = 0; i <= n; i++) {
      var x = xs[i];
      var o = el('g', { transform: 'translate(' + x.toFixed(1) + ',2)' }, svg);
      if (i % 2 === 1) {
        /* hanging ball */
        el('line', { x1: 0, y1: 0, x2: 0, y2: 14, 'class': 'xm-str' }, o);
        el('rect', { x: -2.6, y: 13, width: 5.2, height: 3.4, rx: 1, 'class': 'xm-cap' }, o);
        el('circle', { cx: 0, cy: 25, r: 9.5, fill: 'url(#' + balls[(i >> 1) % 3] + ')' }, o);
        el('ellipse', { cx: -3, cy: 21, rx: 2.3, ry: 3.2, fill: '#fff', opacity: 0.45 }, o);
      }
      /* holly leaves */
      [32, 148, -90].forEach(function (a) {
        var lf = el('g', { transform: 'rotate(' + a + ')' }, o);
        el('path', { d: 'M0,0 C4,-6.5 13,-6.5 19,0 C13,6.5 4,6.5 0,0Z', 'class': 'xm-leaf' }, lf);
        el('path', { d: 'M1,0 L17,0', 'class': 'xm-vein' }, lf);
      });
      if (i % 2 === 0) {
        /* bow */
        var b = el('g', {}, o);
        el('path', { d: 'M0,2 L-8,17 L-2.5,13.5 L0,19 Z', 'class': 'xm-bow' }, b);
        el('path', { d: 'M0,2 L8,17 L2.5,13.5 L0,19 Z', 'class': 'xm-bow' }, b);
        el('path', { d: 'M0,0 C-8,-13 -21,-7 -19,1 C-17,8 -6,6 0,0Z', 'class': 'xm-bow' }, b);
        el('path', { d: 'M0,0 C8,-13 21,-7 19,1 C17,8 6,6 0,0Z', 'class': 'xm-bow' }, b);
        el('circle', { cx: 0, cy: 0, r: 3.6, 'class': 'xm-bow-knot' }, b);
      } else {
        el('circle', { cx: 0, cy: 0.5, r: 2.4, 'class': 'xm-berry' }, o);
        el('circle', { cx: -3.6, cy: -1.6, r: 2.2, 'class': 'xm-berry' }, o);
        el('circle', { cx: 3.4, cy: -1.2, r: 2.2, 'class': 'xm-berry' }, o);
      }
    }

    garland = svg;
    document.body.appendChild(svg);
  }

  /* ---- snow ---- */
  function isLightPage() {
    var cols = [document.body, root];
    for (var i = 0; i < cols.length; i++) {
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(cols[i]).backgroundColor || '');
      if (m && (m[4] === undefined || parseFloat(m[4]) > 0.5)) {
        return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) > 160;
      }
    }
    return false;
  }

  function buildSnow() {
    if (lite || reduced) return;
    snowCanvas = document.createElement('canvas');
    snowCanvas.className = 'xmas-snow';
    snowCanvas.setAttribute('aria-hidden', 'true');
    snowCanvas._color = isLightPage() ? '#8fa9c4' : '#fff';
    document.body.appendChild(snowCanvas);
    sizeSnow();
    startSnow();
  }

  function sizeSnow() {
    if (!snowCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    snowCanvas.width = Math.round(w * dpr);
    snowCanvas.height = Math.round(h * dpr);
    snowCanvas._dpr = dpr;
    var target = Math.max(40, Math.min(130, Math.round((w * h) / 15000)));
    while (flakes.length < target) flakes.push(newFlake(w, h, true));
    if (flakes.length > target) flakes.length = target;
  }

  function newFlake(w, h, anywhere) {
    var r = 0.8 + Math.random() * 2.2;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -6,
      r: r,
      vy: 0.35 + r * 0.32 + Math.random() * 0.3,
      drift: (Math.random() - 0.5) * 0.4,
      ph: Math.random() * 6.28,
      sw: 0.4 + Math.random() * 0.9,
      a: 0.35 + Math.random() * 0.5
    };
  }

  function tick(t) {
    raf = 0;
    if (!snowCanvas || !running) return;
    var ctx = snowCanvas.getContext('2d');
    var dpr = snowCanvas._dpr || 1;
    var w = snowCanvas.width / dpr, h = snowCanvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = snowCanvas._color || '#fff';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.vy;
      f.x += f.drift + Math.sin(t / 1100 + f.ph) * 0.35 * f.sw;
      if (f.y > h + 6 || f.x < -10 || f.x > w + 10) {
        flakes[i] = f = newFlake(w, h, false);
        f.x = Math.random() * w;
      }
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  }

  function startSnow() {
    if (!snowCanvas || raf) return;
    running = true;
    raf = requestAnimationFrame(tick);
  }

  /* ---- on / off ---- */
  function enable() {
    root.classList.add('xmas-on');
    if (!document.body) return;
    buildGarland();
    if (!lite) {
      wash = document.createElement('div');
      wash.className = 'xmas-wash';
      wash.setAttribute('aria-hidden', 'true');
      document.body.appendChild(wash);
    }
    buildSnow();
    if (toggle) toggle.setAttribute('aria-pressed', 'true');
  }

  function disable() {
    root.classList.remove('xmas-on');
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (garland) { garland.remove(); garland = null; }
    if (wash) { wash.remove(); wash = null; }
    if (snowCanvas) { snowCanvas.remove(); snowCanvas = null; }
    flakes = [];
    if (toggle) toggle.setAttribute('aria-pressed', 'false');
  }

  function buildToggle() {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'xmas-toggle';
    toggle.setAttribute('aria-label', 'Holiday decorations');
    toggle.setAttribute('title', 'Holiday decorations on/off');
    toggle.textContent = '\uD83C\uDF84';
    toggle.setAttribute('aria-pressed', userOff ? 'false' : 'true');
    toggle.addEventListener('click', function () {
      var on = toggle.getAttribute('aria-pressed') !== 'true';
      if (on) enable(); else disable();
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
    });
    document.body.appendChild(toggle);
  }

  function init() {
    buildToggle();
    if (!userOff) enable();

    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!garland) return;
        buildGarland();
        sizeSnow();
      }, 150);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        running = false;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      } else if (snowCanvas) {
        running = true;
        if (!raf) raf = requestAnimationFrame(tick);
      }
    });
  }

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
