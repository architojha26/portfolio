/* ═══════════════════════════════════════════════════════════
   story.js — press play and it becomes a film.

   An SVG viewBox is a camera. While the narration runs, the
   camera flies around the desk: wide to establish, push in on
   the meter when the number is said, cut to the terminal for the
   training, down to the line for the telephony, close on the
   handset for the part that is hardest. The scene keeps moving
   underneath it — he is breathing, the fan is turning, the lamp
   is not quite steady — so it reads as footage rather than a
   slideshow.

   Letterbox bars come in, the captions run underneath, and at
   the end the camera pulls back out and hands you the page.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var WIDE = [-210, 46, 1386, 566];

  /* each beat: the line, and where the camera should be while it is said */
  var CHAPTERS = [
    { id: 'story-01', cam: WIDE,
      text: "I'm Archit Ojha. I build voice agents. The kind that call you about a loan, and expect you to talk back." },
    { id: 'story-02', cam: [846, 40, 330, 210],
      text: "When I joined Knowl, the platform was placing under half a million calls a day. Today it runs around ten million." },
    { id: 'story-03', cam: [120, 90, 1000, 440],
      text: "I didn't scale that alone. But most of what makes the number possible is the part I own." },
    { id: 'story-04', cam: [70, 170, 400, 280],
      text: "We started the way everyone starts, stitching other people's pieces together. That works until it doesn't. So I built ours instead. One integrated system, rather than a framework's seams." },
    { id: 'story-05', cam: [560, 400, 660, 230],
      text: "The telephony belonged to a vendor, and it was expensive. I rebuilt it on FreeSWITCH, and took the per-call cost down by a hundred percent." },
    { id: 'story-06', cam: [104, 200, 320, 215],
      text: "The model that carries the conversation, I train myself. Small ones, fine-tuned for one job, so the answer comes back in four hundred milliseconds instead of two seconds. On a phone call, that difference is the whole product." },
    { id: 'story-07', cam: [424, 322, 250, 160],
      text: "And the hardest problem isn't the model at all. It's knowing when you've finished speaking. A pause isn't an ending. People stop to think, to read a number off a card. A timer can't tell the difference. So I replaced the timer with models that can." },
    { id: 'story-08', cam: [420, 430, 230, 190],
      text: "Before this, two and a half years at NCR Voyix, building analytics for retail checkout. Before that, IIT Indore." },
    { id: 'story-09', cam: WIDE,
      text: "That's the short version. The rest of this page is the long one. And if you're building something that has to answer right now, I'd like to hear about it." }
  ];

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var btn   = document.getElementById('storyPlay');
  var panel = document.getElementById('storyBar');
  var svg   = document.querySelector('svg.desk');
  if (!btn || !panel) return;

  var capEl  = panel.querySelector('.story__cap');
  var fillEl = panel.querySelector('.story__fill');
  var numEl  = panel.querySelector('.story__n');
  var stopEl = panel.querySelector('.story__stop');

  /* ── the camera ─────────────────────────────────────────── */
  var cam = WIDE.slice(), from = WIDE.slice(), to = WIDE.slice();
  var moveT0 = 0, moveMs = 1, moving = false;

  function setBox(b) {
    if (!svg) return;
    svg.setAttribute('viewBox', b[0].toFixed(1) + ' ' + b[1].toFixed(1) + ' ' +
                                b[2].toFixed(1) + ' ' + b[3].toFixed(1));
  }

  /* fit the requested frame to the element's aspect so a close-up of a
     wide thing doesn't letterbox itself inside the drawing */
  function fit(b) {
    if (!svg) return b.slice();
    var r = svg.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return b.slice();
    var want = r.width / r.height;
    var x = b[0], y = b[1], w = b[2], h = b[3];
    var have = w / h;
    if (have < want) { var nw = h * want; x -= (nw - w) / 2; w = nw; }
    else             { var nh = w / want; y -= (nh - h) / 2; h = nh; }
    return [x, y, w, h];
  }

  function flyTo(b, ms) {
    from = cam.slice();
    to = fit(b);
    moveMs = Math.max(120, ms || 1500);
    moveT0 = performance.now();
    moving = true;
  }

  /* ease in and out, so it reads as a camera and not a scrub */
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  var raf = null;
  function tick(now) {
    if (moving) {
      var p = Math.min(1, (now - moveT0) / moveMs);
      var e = ease(p);
      for (var i = 0; i < 4; i++) cam[i] = from[i] + (to[i] - from[i]) * e;
      setBox(cam);
      if (p >= 1) moving = false;
    }
    if (playing) {
      var d = current && current.duration ? current.duration : 0;
      var whole = ((idx + (d ? current.currentTime / d : 0)) / CHAPTERS.length) * 100;
      fillEl.style.width = whole.toFixed(2) + '%';
    }
    raf = window.requestAnimationFrame(tick);
  }

  /* ── audio ──────────────────────────────────────────────── */
  var els = {};
  function audioFor(id) {
    if (!els[id]) { var a = new Audio('assets/audio/' + id + '.mp3'); a.preload = 'none'; els[id] = a; }
    return els[id];
  }

  var idx = -1, playing = false, current = null;

  function play(i) {
    if (i >= CHAPTERS.length) { finish(); return; }
    idx = i;
    var ch = CHAPTERS[i];

    capEl.textContent = ch.text;
    numEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(CHAPTERS.length).padStart(2, '0');
    flyTo(ch.cam, i === 0 ? 900 : 1700);

    current = audioFor(ch.id);
    current.currentTime = 0;
    current.onended = function () { if (playing) play(i + 1); };
    var p = current.play();
    if (p && p.catch) p.catch(function () {
      window.setTimeout(function () { if (playing && idx === i) play(i + 1); }, 5000);
    });
  }

  function start() {
    if (playing) return;
    playing = true;
    document.documentElement.classList.add('story-on');
    panel.hidden = false;
    btn.setAttribute('aria-pressed', 'true');
    if (window.AOVoice) window.AOVoice.stopAll();
    /* the film plays on the desk, so put the desk in front of them */
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    /* film mode resizes the frame — wait a beat, then aim */
    window.setTimeout(function () { if (playing) play(0); }, 260);
  }

  function stop() {
    playing = false;
    if (current) { current.pause(); current.onended = null; }
    document.documentElement.classList.remove('story-on');
    btn.setAttribute('aria-pressed', 'false');
    panel.hidden = true;
    flyTo(WIDE, 900);
  }

  function finish() {
    playing = false;
    if (current) { current.onended = null; }
    document.documentElement.classList.remove('story-on');
    btn.setAttribute('aria-pressed', 'false');
    capEl.textContent = 'That was the short version. Everything it mentioned is below.';
    fillEl.style.width = '100%';
    flyTo(WIDE, 1400);
    window.setTimeout(function () {
      if (playing) return;
      panel.hidden = true;
      var next = document.getElementById('scale');
      if (next) next.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }, 2600);
  }

  btn.addEventListener('click', function () { playing ? stop() : start(); });
  if (stopEl) stopEl.addEventListener('click', stop);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && playing) stop(); });
  document.addEventListener('visibilitychange', function () {
    if (!playing || !current) return;
    document.hidden ? current.pause() : current.play().catch(function () {});
  });

  /* keep the frame honest when the window changes shape */
  window.addEventListener('resize', function () {
    if (!moving) { cam = fit(idx >= 0 && playing ? CHAPTERS[idx].cam : WIDE); setBox(cam); }
  }, { passive: true });

  if (!reduce) { cam = fit(WIDE); setBox(cam); raf = window.requestAnimationFrame(tick); }
})();
