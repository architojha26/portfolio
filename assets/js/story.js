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

  /* each beat: the line, and where the camera should be while it is said */
  /* which object each beat is about, so it can be lit while it is said */
  var FOCUS = [null, 'meter', null, 'terminal', 'line', 'terminal', 'phone', 'receipt', null];

  var CHAPTERS = [
    { id: 'story-01', text: "Right now, about ten million phone calls are being placed across India by something that is not a person." },
    { id: 'story-02', text: "A few of the things that make that possible are mine. I'm Archit Ojha." },
    { id: 'story-03', text: "This is where the model gets made." },
    { id: 'story-04', text: "Small. Fine-tuned for one job. Because on a phone call, two seconds loses you the call." },
    { id: 'story-05', text: "Then it has to get there. I built that too. The telephony, and the scheduling underneath it." },
    { id: 'story-06', text: "Someone picks up, and starts talking." },
    { id: 'story-07', text: "They stop. Not finished. Thinking. A timer cannot tell the difference. I built the models that can." },
    { id: 'story-08', text: "Four hundred milliseconds later, it answers." },
    { id: 'story-09', text: "Ten million times a day. If you're building something that has to answer right now, I'd like to hear about it." },
  ];


  /* measured from the rendered clips — the silent cut holds each beat for
     exactly as long as the spoken one would, so turning the sound on later
     does not change the edit */
  var HOLD = [7.0, 5.4, 3.2, 6.4, 6.2, 3.6, 8.4, 3.4, 8.2];

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var btn   = document.getElementById('storyPlay');
  var panel = document.getElementById('storyBar');
  var svg   = document.querySelector('svg.desk');
  if (!btn || !panel) return;

  var capEl  = panel.querySelector('.story__cap');
  var fillEl = panel.querySelector('.story__fill');
  var numEl  = panel.querySelector('.story__n');
  var stopEl = panel.querySelector('.story__stop');

  var stage = document.getElementById('filmstage');

  /* ── the projector ──────────────────────────────────────── */
  /* One loop. It draws whichever shot is on, at however far through
     it we are, and keeps the progress bar honest. */
  var raf = null;

  function tick(now) {
    if (playing && idx >= 0 && window.AOFilm) {
      var held = HOLD[idx] * 1000;
      var elapsed = now - shotT0;
      window.AOFilm.render(idx, elapsed / 1000, elapsed / held);
    }

    if (playing && idx >= 0) {
      var within;
      if (silent) within = Math.min(1, (now - silentT0) / (HOLD[idx] * 1000));
      else within = current && current.duration ? current.currentTime / current.duration : 0;
      fillEl.style.width = (((idx + within) / CHAPTERS.length) * 100).toFixed(2) + '%';
    }

    raf = window.requestAnimationFrame(tick);
  }

  /* ── who is on camera ───────────────────────────────────── */
  function light(name) {
    if (!svg) return;
    svg.querySelectorAll('.obj').forEach(function (g) {
      g.classList.toggle('is-lit', !!name && g.dataset.obj === name);
      g.classList.toggle('is-dim', !!name && g.dataset.obj !== name);
    });
  }

  /* ── audio ──────────────────────────────────────────────── */
  var els = {};
  function audioFor(id) {
    if (!els[id]) { var a = new Audio('assets/audio/' + id + '.mp3'); a.preload = 'none'; els[id] = a; }
    return els[id];
  }

  var idx = -1, playing = false, current = null;
  var silent = false, silentTimer = null, silentT0 = 0, shotT0 = 0;
  var root = document.documentElement;

  function play(i) {
    if (i >= CHAPTERS.length) { finish(); return; }
    idx = i;
    var ch = CHAPTERS[i];

    capEl.textContent = ch.text;
    numEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(CHAPTERS.length).padStart(2, '0');
    shotT0 = performance.now();

    /* the shot is a camera move in the room, not just a picture change */
    if (window.AORoom3D) window.AORoom3D.goShot(i);

    var slateN = document.getElementById('filmShot');
    var slateL = document.getElementById('filmLabel');
    if (slateN) slateN.textContent = String(i + 1).padStart(2, '0') + ' / 09';
    if (slateL && window.AOFilm) slateL.textContent = window.AOFilm.shots[i].label;

    if (silent) {
      current = null;
      silentT0 = performance.now();
      window.clearTimeout(silentTimer);
      silentTimer = window.setTimeout(function () {
        if (playing && idx === i) play(i + 1);
      }, HOLD[i] * 1000);
      return;
    }

    current = audioFor(ch.id);
    current.currentTime = 0;
    current.onended = function () { if (playing) play(i + 1); };
    var p = current.play();
    if (p && p.catch) p.catch(function () {
      /* refused — fall back to the silent edit rather than stalling */
      silent = true;
      root.classList.add('muted-cut');
      play(i);
    });
  }

  function start(quiet, fromBeat) {
    if (playing && !quiet) return;
    silent = !!quiet;
    root.classList.toggle('muted-cut', silent);
    playing = true;
    document.documentElement.classList.add('story-on');
    panel.hidden = false;
    btn.setAttribute('aria-pressed', 'true');
    if (stage) { stage.hidden = false; if (window.AOFilm) window.AOFilm.resize(); }
    if (window.AOVoice) window.AOVoice.stopAll();
    /* the film plays on the desk, so put the desk in front of them */
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    /* film mode resizes the frame — wait a beat, then aim */
    window.setTimeout(function () { if (playing) play(fromBeat || 0); }, 260);
  }

  function stop() {
    playing = false;
    if (window.AORoom3D) window.AORoom3D.goHome();
    if (stage) stage.hidden = true;
    window.clearTimeout(silentTimer);
    if (current) { current.pause(); current.onended = null; }
    document.documentElement.classList.remove('story-on');
    btn.setAttribute('aria-pressed', 'false');
    panel.hidden = true;
  }

  function finish() {
    playing = false;
    if (window.AORoom3D) window.AORoom3D.goHome();
    if (stage) stage.hidden = true;
    window.clearTimeout(silentTimer);
    if (current) { current.onended = null; }
    document.documentElement.classList.remove('story-on');
    btn.setAttribute('aria-pressed', 'false');
    capEl.textContent = 'That was the short version. Everything it mentioned is below.';
    fillEl.style.width = '100%';
    light(null);
    window.setTimeout(function () {
      if (playing) return;
      panel.hidden = true;
      var next = document.getElementById('scale');
      if (next) next.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }, 2600);
  }

  btn.addEventListener('click', function () { playing ? stop() : start(false); });

  /* a silent cut can be turned up at any point, and resumes from the beat
     you are already watching */
  var soundBtn = document.createElement('button');
  soundBtn.type = 'button';
  soundBtn.className = 'story__sound mono';
  soundBtn.innerHTML = '<span aria-hidden="true">\u25C2)</span> with sound';
  soundBtn.addEventListener('click', function () {
    var at = Math.max(0, idx);
    stop();
    start(false, at);
  });
  panel.querySelector('.story__row').insertBefore(soundBtn, stopEl);

  /* SCENE 00 hands over to the film */
  function openWith() {
    if (playing || reduce) return;
    start(true, 0);
  }
  if (document.documentElement.classList.contains('shot')) window.setTimeout(openWith, 500);
  else {
    var watch = new MutationObserver(function () {
      if (document.documentElement.classList.contains('shot')) {
        watch.disconnect();
        window.setTimeout(openWith, 500);
      }
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  if (stopEl) stopEl.addEventListener('click', stop);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && playing) stop(); });
  document.addEventListener('visibilitychange', function () {
    if (!playing || !current) return;
    document.hidden ? current.pause() : current.play().catch(function () {});
  });

  window.addEventListener('resize', function () {
    if (window.AOFilm) window.AOFilm.resize();
  }, { passive: true });

  if (!reduce) raf = window.requestAnimationFrame(tick);
})();
