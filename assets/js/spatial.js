/* ═══════════════════════════════════════════════════════════
   spatial.js — one screen. You go in, and you come back out.

   The desk is home. Clicking something on it flies the camera
   into that object and opens what it is about, in a panel over
   the frame. Escape, or the back control, pulls the camera out
   again. There is no page to scroll — only a room to move around
   in, and panels that scroll inside themselves when they must.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var svg = document.querySelector('svg.desk');
  var main = document.getElementById('main');
  if (!svg || !main) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  var HOME = [-210, 46, 1386, 566];

  /* object → where it takes you, and where the camera sits while you are there */
  var ROUTES = {
    meter:    { to: 'scale',    cam: [846,  40, 330, 210] },
    terminal: { to: 'model',    cam: [104, 200, 320, 215] },
    keyboard: { to: 'model',    cam: [130, 440, 330, 150] },
    phone:    { to: 'how',      cam: [424, 322, 250, 160] },
    line:     { to: 'stack',    cam: [560, 400, 660, 230] },
    notebook: { to: 'stack',    cam: [660, 370, 220, 110] },
    gpu:      { to: 'toolkit',  cam: [880, 280, 220, 190] },
    receipt:  { to: 'work',     cam: [440, 450, 180, 170] },
    iit:      { to: 'signals',  cam: [630,  26, 130, 210] },
    chai:     { to: 'craft',    cam: [1080, 350, 110, 120] },
    me:       { to: 'projects', cam: [-205, 236, 300, 250] },
    lamp:     { to: 'craft',    cam: [150,  60, 180, 130] }
  };

  /* ── camera, shared with the film ───────────────────────── */
  var cam = HOME.slice(), from = HOME.slice(), to = HOME.slice();
  var t0 = 0, ms = 1, moving = false;

  function setBox(b) {
    svg.setAttribute('viewBox', b[0].toFixed(1) + ' ' + b[1].toFixed(1) + ' ' +
                                b[2].toFixed(1) + ' ' + b[3].toFixed(1));
  }
  function fit(b) {
    var r = svg.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return b.slice();
    var want = r.width / r.height;
    var x = b[0], y = b[1], w = b[2], h = b[3];
    if (w / h < want) { var nw = h * want; x -= (nw - w) / 2; w = nw; }
    else              { var nh = w / want; y -= (nh - h) / 2; h = nh; }
    return [x, y, w, h];
  }
  function flyTo(b, dur, raw) {
    from = cam.slice(); to = raw ? b.slice() : fit(b);
    ms = Math.max(140, dur || 1100); t0 = performance.now(); moving = true;
  }
  function ease(t) { return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }

  (function loop(now) {
    if (moving) {
      var p = Math.min(1, (now - t0) / ms), e = ease(p);
      for (var i = 0; i < 4; i++) cam[i] = from[i] + (to[i] - from[i]) * e;
      setBox(cam);
      if (p >= 1) moving = false;
    }
    window.requestAnimationFrame(loop);
  })(performance.now());

  window.AOCamera = { flyTo: flyTo, home: function (d) { flyTo(HOME, d); }, HOME: HOME };

  /* ── the panel ──────────────────────────────────────────── */
  var back = document.createElement('button');
  back.className = 'roomback mono';
  back.type = 'button';
  back.innerHTML = '<span aria-hidden="true">&larr;</span> back to the desk';
  back.hidden = true;
  document.body.appendChild(back);

  var openId = null;

  function open(id, camBox) {
    var sec = document.getElementById(id);
    if (!sec) return;

    if (openId && openId !== id) {
      var prev = document.getElementById(openId);
      if (prev) prev.classList.remove('is-open');
    }
    openId = id;

    root.classList.add('in-room');
    sec.classList.add('is-open');
    sec.scrollTop = 0;
    back.hidden = false;
    flyTo(camBox || HOME, 1050);

    if (history.replaceState) history.replaceState(null, '', '#' + id);
    window.setTimeout(function () {
      var h = sec.querySelector('.section__title');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }, 360);
  }

  function close() {
    if (!openId) return;
    var sec = document.getElementById(openId);
    if (sec) sec.classList.remove('is-open');
    openId = null;
    root.classList.remove('in-room');
    back.hidden = true;
    flyTo(HOME, 1000, true);
    if (history.replaceState) history.replaceState(null, '', location.pathname);
  }

  window.AORoom = { open: open, close: close };

  back.addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && openId && !root.classList.contains('story-on')) close();
  });

  /* ── the desk is the menu ───────────────────────────────── */
  Array.prototype.slice.call(svg.querySelectorAll('.obj')).forEach(function (g) {
    var r = ROUTES[g.dataset.obj];
    if (!r) return;
    g.addEventListener('click', function () {
      if (root.classList.contains('story-on')) return;
      open(r.to, r.cam);
    });
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(r.to, r.cam); }
    });
  });

  /* ── so is the nav ──────────────────────────────────────── */
  document.querySelectorAll('.nav__links a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href').slice(1);
      if (!document.getElementById(id)) return;
      e.preventDefault();
      var found = null;
      Object.keys(ROUTES).forEach(function (k) { if (ROUTES[k].to === id && !found) found = ROUTES[k].cam; });
      open(id, found);
    });
  });

  /* arriving on a deep link should land you in that room */
  if (location.hash.length > 1) {
    var id = location.hash.slice(1);
    if (document.getElementById(id)) {
      var c = null;
      Object.keys(ROUTES).forEach(function (k) { if (ROUTES[k].to === id && !c) c = ROUTES[k].cam; });
      window.setTimeout(function () { open(id, c); }, 400);
    }
  }

  window.addEventListener('resize', function () {
    if (moving) return;
    cam = openId ? fit(to) : HOME.slice();
    setBox(cam);
  }, { passive: true });

  /* ── the phone gets a scene list, because a 2.45:1 drawing in a
        portrait frame is a strip nobody can hit ───────────────── */
  var LABELS = {
    meter:'Scale', terminal:'The model', phone:'What I built', line:'What I own',
    receipt:'Where I\'ve been', iit:'Signals', chai:'How I work', me:'Selected work',
    gpu:'Toolkit'
  };
  var PHONE_ORDER = ['meter','line','terminal','phone','me','receipt','chai','gpu','iit'];

  var list = document.createElement('nav');
  list.className = 'scenes';
  list.setAttribute('aria-label', 'Scenes');
  PHONE_ORDER.forEach(function (key, i) {
    var r = ROUTES[key];
    if (!r || !document.getElementById(r.to)) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'scene';
    b.innerHTML = '<span class="scene__n mono">SCENE ' + String(i + 1).padStart(2, '0') + '</span>' +
                  '<span class="scene__t">' + LABELS[key] + '</span>' +
                  '<span class="scene__go mono" aria-hidden="true">&rarr;</span>';
    b.addEventListener('click', function () { open(r.to, r.cam); });
    list.appendChild(b);
  });
  var heroInner = document.querySelector('.hero__inner');
  if (heroInner && heroInner.parentNode) heroInner.parentNode.insertBefore(list, heroInner.nextSibling);

  root.classList.add('spatial');

  /* the frame is only the right shape once the one-screen CSS has
     applied, so aim after layout rather than during it */
  function reframe() {
    if (moving || openId) return;
    cam = HOME.slice();
    setBox(cam);
  }
  reframe();
  window.requestAnimationFrame(reframe);
  window.setTimeout(reframe, 120);
  window.setTimeout(reframe, 500);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reframe);
})();
