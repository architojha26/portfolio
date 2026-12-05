/* ═══════════════════════════════════════════════════════════
   cinema.js — the shutter, the light, and the cut.

   SCENE 00 is a two-second shutter: blades closed, a frame
   counter running, then they open on the desk. After that the
   light follows the pointer and the drawing has depth — the
   wall moves less than the desk does, because it is further
   away. Going into a room is a cut: a vermilion wipe crosses
   the frame and the room is there when it clears.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var root   = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var svg    = document.querySelector('svg.desk');

  /* ── SCENE 00 ───────────────────────────────────────────── */
  function shutter() {
    if (reduce) { root.classList.add('shot'); return; }

    var el = document.createElement('div');
    el.className = 'shutter';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<span class="shutter__blade shutter__blade--t"></span>' +
      '<span class="shutter__blade shutter__blade--b"></span>' +
      '<span class="shutter__slate mono">' +
        '<b>ARCHIT OJHA</b>' +
        '<i class="shutter__tc">00:00:00:00</i>' +
      '</span>';
    document.body.appendChild(el);

    var tc = el.querySelector('.shutter__tc');
    var t0 = performance.now(), DUR = 1900;

    (function run(now) {
      var p = Math.min(1, (now - t0) / DUR);
      var f = Math.floor(p * 48);                 /* 24fps, two seconds */
      tc.textContent = '00:00:' + String(Math.floor(f / 24)).padStart(2, '0') +
                       ':' + String(f % 24).padStart(2, '0');
      if (p < 1) window.requestAnimationFrame(run);
      else {
        el.classList.add('is-open');
        root.classList.add('shot');
        window.setTimeout(function () { el.remove(); }, 1100);
      }
    })(t0);
  }

  if (document.readyState === 'complete') shutter();
  else window.addEventListener('load', shutter);

  /* The pointer spotlight and the SVG parallax lived here. Both drove
     a drawing that the 3D room has replaced, so both are gone. */

  /* ── the cut ────────────────────────────────────────────── */
  var wipe = document.createElement('div');
  wipe.className = 'wipe';
  wipe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(wipe);

  var busy = false;
  function cut(dir) {
    if (reduce || busy) return;
    busy = true;
    wipe.classList.remove('is-out', 'is-in');
    /* force a reflow so the class actually restarts the animation */
    void wipe.offsetWidth;
    wipe.classList.add(dir === 'in' ? 'is-in' : 'is-out');
    window.setTimeout(function () { busy = false; }, 760);
  }

  /* the room engine owns the navigation; wrap it so every entrance
     and exit gets a cut */
  function wrap() {
    if (!window.AORoom) { window.setTimeout(wrap, 80); return; }
    var open = window.AORoom.open, close = window.AORoom.close;
    window.AORoom.open = function (id, cam) { cut('in'); open(id, cam); };
    window.AORoom.close = function () { cut('out'); close(); };

    /* rebind what spatial.js already attached */
    document.querySelectorAll('.roomback').forEach(function (b) {
      b.addEventListener('click', function () { cut('out'); });
    });
    document.querySelectorAll('.nav__links a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function () { cut('in'); });
    });
  }
  wrap();
})();
