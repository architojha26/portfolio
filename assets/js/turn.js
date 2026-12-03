/* ═══════════════════════════════════════════════════════════
   turn.js — the hero turn, driven by the scroll.

   The hero sits in a tall track with a sticky stage. How far you
   have scrolled through that track *is* the conversational turn:
   the caller speaks, the audio resolves into text, the model
   decides, speech is synthesised, the line carries it back. You
   are not watching the latency budget. You are spending it.

   Before the first scroll it idles — a live trace with no signal
   on it, the way a scope sits waiting for a trigger.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var canvas = document.getElementById('turnCanvas');
  var track  = document.querySelector('.scrub');
  var pin    = document.querySelector('.scrub__pin');
  if (!canvas || !canvas.getContext) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx    = canvas.getContext('2d');
  var root   = document.documentElement;

  var SCRIPT = {
    caller: 'Meri EMI kab due hai?',
    agent:  'Aapki next EMI 12 December ko due hai.'
  };

  /* the turn, laid out along the scroll */
  var PH = [
    { k: 'idle', s: 0.00, e: 0.09, stage: -1 },
    { k: 'vad',  s: 0.09, e: 0.34, stage:  0 },
    { k: 'stt',  s: 0.34, e: 0.52, stage:  1 },
    { k: 'llm',  s: 0.52, e: 0.70, stage:  2 },
    { k: 'tts',  s: 0.70, e: 0.90, stage:  3 },
    { k: 'tel',  s: 0.90, e: 1.00, stage:  4 }
  ];

  /* ── theme-aware colours ────────────────────────────────── */
  var C = {};
  function readColours() {
    var cs = getComputedStyle(root);
    function v(n, f) { return (cs.getPropertyValue(n) || '').trim() || f; }
    C.accent = v('--accent', '#3DF5A0');
    C.text   = v('--text',   '#D8FFEC');
    C.dim    = v('--dim',    '#639A82');
    C.line   = v('--line-2', 'rgba(61,245,160,.30)');
  }
  readColours();
  new MutationObserver(readColours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── geometry ───────────────────────────────────────────── */
  var PITCH = 6, BAR = 3, W = 0, H = 0, N = 0;
  var amps = [], seeds = [];

  function resize() {
    var r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { window.setTimeout(resize, 120); return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(r.width); H = Math.round(r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.max(8, Math.floor(W / PITCH));
    if (n !== N) {
      N = n;
      amps = new Array(N).fill(0);
      seeds = new Array(N).fill(0).map(function () { return Math.random() * 1000; });
    }
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  /* ── amplitude models ───────────────────────────────────── */
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  function speechAmp(i, t) {
    var x = i / N;
    var syl = Math.pow(Math.max(0, Math.sin(t * 6.5 + x * 2.2)), 2) * 0.55
            + Math.pow(Math.max(0, Math.sin(t * 3.7 + x * 1.1 + 1.7)), 2) * 0.35;
    var grain = (Math.sin(seeds[i] + t * 19) * 0.5 + 0.5) * 0.35;
    var breath = 0.55 + 0.45 * Math.sin(t * 1.7 + 0.4);
    return Math.min(1, (syl * 0.75 + grain * 0.45) * breath);
  }
  function synthAmp(i, t) {
    var x = i / N;
    var a = Math.abs(Math.sin(x * 11 + t * 2.6)) * 0.5
          + Math.abs(Math.sin(x * 4.5 - t * 1.8)) * 0.34 + 0.16;
    return Math.min(1, a * (0.7 + 0.3 * Math.sin(t * 2.1 + x * 1.4)));
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fill();
  }

  /* ── render one frame at turn-progress p ────────────────── */
  function draw(phase, pLocal, t, smear) {
    ctx.clearRect(0, 0, W, H);

    var mid = H / 2;
    var target = new Array(N), colourAt = new Array(N);

    for (var i = 0; i < N; i++) {
      var x = i / N, a = 0, col = C.dim;

      switch (phase) {
        case 'idle':
          a = 0.03 + 0.022 * Math.sin(t * 2 + i * 0.3);
          break;

        case 'vad':
          /* the caller's speech arrives left to right as you scroll */
          a = x < pLocal ? speechAmp(i, t) : 0.035;
          col = x < pLocal ? C.text : C.dim;
          break;

        case 'stt':
          /* a read-head consumes it; behind the head only a baseline */
          if (x < pLocal - 0.02)      { a = 0.05; col = C.dim; }
          else if (x < pLocal + 0.02) { a = 0.95; col = C.accent; }
          else                        { a = speechAmp(i, t); col = C.text; }
          break;

        case 'llm':
          var c0 = pLocal * 1.35 - 0.15;
          var d = (x - c0) / 0.09;
          a = 0.045 + 0.85 * Math.exp(-d * d);
          col = a > 0.25 ? C.accent : C.dim;
          break;

        case 'tts':
          var built = pLocal * 1.1;
          a = x < built ? synthAmp(i, t) * Math.min(1, (built - x) / 0.06) : 0.04;
          col = x < built ? C.accent : C.dim;
          break;

        case 'tel':
          /* band-limited: sample-and-hold, then pushed down the line */
          var g = Math.floor(i / 4) * 4;
          a = synthAmp(g, t) * 0.8 * Math.max(0, 1 - Math.max(0, pLocal * 1.6 - (1 - x)) * 2.4);
          col = C.accent;
          break;
      }

      target[i] = a;
      colourAt[i] = col;
    }

    var k = (phase === 'vad' || phase === 'tts') ? 0.45 : 0.22;
    for (var j = 0; j < N; j++) amps[j] += (target[j] - amps[j]) * k;

    ctx.fillStyle = C.line;
    ctx.fillRect(0, mid - 0.5, W, 1);

    /* a fast scroll smears the trace, the way a real one does */
    var stretch = 1 + clamp(smear, 0, 1) * 0.5;
    var maxH = H * 0.44;

    for (var m = 0; m < N; m++) {
      var h = Math.max(1, amps[m] * maxH * stretch);
      ctx.fillStyle = colourAt[m];
      ctx.globalAlpha = 0.25 + Math.min(1, amps[m] * 1.6) * 0.75;
      roundRect(ctx, m * PITCH, mid - h, BAR, h * 2, BAR / 2);
    }
    ctx.globalAlpha = 1;
  }

  /* ── transcript + stage indicator ───────────────────────── */
  var elCaller = document.getElementById('lineCaller');
  var elAgent  = document.getElementById('lineAgent');
  var elRow    = document.querySelector('.turn__script');
  var bars     = Array.prototype.slice.call(document.querySelectorAll('.stage'));

  function typed(el, text, frac) {
    var n = Math.round(clamp(frac, 0, 1) * text.length);
    var next = text.slice(0, n);
    if (el.textContent !== next) el.textContent = next;
  }

  var lastStage = -2;
  function markStage(sIdx) {
    if (sIdx === lastStage) return;
    lastStage = sIdx;
    bars.forEach(function (b, i) { b.classList.toggle('is-live', i === sIdx); });
    if (elRow) elRow.dataset.phase = sIdx < 0 ? 'idle' : String(sIdx);
  }

  /* ── scroll → progress ──────────────────────────────────── */
  var p = 0, smear = 0, lastY = window.scrollY, moved = false;

  var clock0 = null, scrollDriven = false;
  function progress(now) {
    if (track && pin) {
      var span = track.offsetHeight - pin.offsetHeight;
      if (span > 0) {
        clock0 = null; scrollDriven = true;
        return clamp(-track.getBoundingClientRect().top / span, 0, 1);
      }
    }
    /* no scroll range to scrub against (one-screen mode) — run it on a clock */
    scrollDriven = false;
    if (clock0 === null) clock0 = now;
    return ((now - clock0) % 11000) / 11000;
  }

  function phaseAt(v) {
    for (var i = 0; i < PH.length; i++) {
      if (v <= PH[i].e || i === PH.length - 1) {
        return { k: PH[i].k, p: clamp((v - PH[i].s) / (PH[i].e - PH[i].s), 0, 1), stage: PH[i].stage };
      }
    }
    return { k: 'idle', p: 0, stage: -1 };
  }

  var cue = document.getElementById('scrubCue');

  function applyStage(v) {
    /* Only the scroll earns the right to push the copy back. On a clock
       (one-screen mode) this would strobe the hero every eleven seconds. */
    if (!scrollDriven) return;
    var fade = clamp((v - 0.04) / 0.26, 0, 1);
    root.style.setProperty('--heroOpacity', (1 - fade * 0.78).toFixed(3));
    root.style.setProperty('--heroY', (-fade * 46).toFixed(1) + 'px');
    root.style.setProperty('--turnY', (-fade * 18).toFixed(1) + 'px');
    if (cue) {
      root.style.setProperty('--cueOpacity', moved ? '0' : '1');
      root.style.setProperty('--cueFill', (v * 100).toFixed(1) + '%');
    }
  }

  function onScroll() {
    var y = window.scrollY;
    var d = Math.abs(y - lastY);
    lastY = y;
    smear = Math.min(1, smear * 0.7 + d / 90);
    if (d > 2) moved = true;
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ── the loop ───────────────────────────────────────────── */
  var running = false, raf = null;

  function frame(now) {
    if (!running) return;
    p = progress(now);
    smear *= 0.9;

    var ph = phaseAt(p);
    draw(ph.k, ph.p, now / 1000, smear);
    markStage(ph.stage);
    applyStage(p);

    if (elCaller && elAgent) {
      if (ph.k === 'idle' || ph.k === 'vad') { typed(elCaller, SCRIPT.caller, 0); typed(elAgent, SCRIPT.agent, 0); }
      else if (ph.k === 'stt')               { typed(elCaller, SCRIPT.caller, ph.p); typed(elAgent, SCRIPT.agent, 0); }
      else if (ph.k === 'llm')               { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 0); }
      else if (ph.k === 'tts')               { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, ph.p * 1.05); }
      else                                   { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 1); }
    }

    raf = window.requestAnimationFrame(frame);
  }

  function start() { if (running || reduce) return; running = true; raf = window.requestAnimationFrame(frame); }
  function stop()  { running = false; if (raf) { window.cancelAnimationFrame(raf); raf = null; } }

  if (reduce) {
    /* no sticky track in reduced motion — show the turn at its end */
    draw('tts', 1, 0.6, 0);
    draw('tts', 1, 0.6, 0);
    markStage(3);
    if (elCaller && elAgent) { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 1); }
    return;
  }

  if (track && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.isIntersecting ? start() : stop(); });
    }, { threshold: 0 }).observe(track);
  } else start();

  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

  /* clicking a stage scrubs there rather than jumping away */
  bars.forEach(function (b, i) {
    b.addEventListener('click', function (e) {
      if (!track || !pin) return;
      var span = track.offsetHeight - pin.offsetHeight;
      var mid = (PH[i + 1].s + PH[i + 1].e) / 2;
      window.scrollTo({ top: track.offsetTop + span * mid, behavior: 'smooth' });
    });
  });
})();
