/* ═══════════════════════════════════════════════════════════
   turn.js — one conversational turn, rendered live.

   A canvas waveform that walks the real pipeline: the caller
   speaks (VAD), the audio collapses into text (STT), the model
   thinks (LLM), a reply is synthesised (TTS), and the whole
   thing is squeezed down a phone line (TELEPHONY). The transcript
   beside it types in step.

   Pure canvas + rAF. Pauses when off-screen or the tab is hidden.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var canvas = document.getElementById('turnCanvas');
  if (!canvas || !canvas.getContext) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx    = canvas.getContext('2d');
  var root   = document.documentElement;

  /* ── the script being acted out ─────────────────────────── */
  var SCRIPT = {
    caller: 'Meri EMI kab due hai?',
    agent:  'Aapki next EMI 12 December ko due hai.'
  };

  /* ── phases ─────────────────────────────────────────────── */
  var PHASES = [
    { key: 'idle', stage: -1, ms:  600 },
    { key: 'vad',  stage:  0, ms: 2000 },
    { key: 'stt',  stage:  1, ms: 1100 },
    { key: 'llm',  stage:  2, ms: 1300 },
    { key: 'tts',  stage:  3, ms: 1800 },
    { key: 'tel',  stage:  4, ms:  900 },
    { key: 'rest', stage: -1, ms: 1100 }
  ];
  var TOTAL = PHASES.reduce(function (s, p) { return s + p.ms; }, 0);

  /* ── theme-aware colours ────────────────────────────────── */
  var C = {};
  function readColours() {
    var cs = getComputedStyle(root);
    C.accent = cs.getPropertyValue('--accent').trim()  || '#FF6B2C';
    C.text   = cs.getPropertyValue('--text').trim()    || '#F4F4F5';
    C.dim    = cs.getPropertyValue('--dim').trim()     || '#71717A';
    C.line   = cs.getPropertyValue('--line-2').trim()  || 'rgba(255,255,255,.16)';
  }
  readColours();
  new MutationObserver(readColours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── geometry ───────────────────────────────────────────── */
  var PITCH = 6, BAR = 3, dpr = 1, W = 0, H = 0, N = 0;
  var amps = [];          // current amplitude 0..1 per bar
  var seeds = [];         // per-bar noise offset

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    /* if layout hasn't settled yet, keep the intrinsic size and come back */
    if (r.width < 2 || r.height < 2) {
      window.setTimeout(resize, 120);
      return;
    }
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    canvas.width  = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.max(8, Math.floor(W / PITCH));
    if (n !== N) {
      N = n;
      amps  = new Array(N).fill(0);
      seeds = new Array(N).fill(0).map(function () { return Math.random() * 1000; });
    }
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  /* ── amplitude models, one per phase ────────────────────── */

  /* speech: syllable bursts riding a slow envelope, plus grain */
  function speechAmp(i, t) {
    var x = i / N;
    var syl = Math.pow(Math.max(0, Math.sin(t * 7.5 + x * 2.2)), 2) * 0.55
            + Math.pow(Math.max(0, Math.sin(t * 4.1 + x * 1.1 + 1.7)), 2) * 0.35;
    var grain = (Math.sin(seeds[i] + t * 22) * 0.5 + 0.5) * 0.35;
    var breath = 0.55 + 0.45 * Math.sin(t * 1.9 + 0.4);
    return Math.min(1, (syl * 0.75 + grain * 0.45) * breath);
  }

  /* synthesis: regular, harmonically clean, no grain */
  function synthAmp(i, t) {
    var x = i / N;
    var a = Math.abs(Math.sin(x * 11 + t * 3.2)) * 0.5
          + Math.abs(Math.sin(x * 4.5 - t * 2.1)) * 0.34
          + 0.16;
    var env = 0.7 + 0.3 * Math.sin(t * 2.4 + x * 1.4);
    return Math.min(1, a * env);
  }

  /* ── render ─────────────────────────────────────────────── */
  function draw(phase, p, t) {
    ctx.clearRect(0, 0, W, H);

    var mid = H / 2;
    var target = new Array(N);
    var colourAt = new Array(N);

    for (var i = 0; i < N; i++) {
      var x = i / N, a = 0, col = C.dim;

      switch (phase) {
        case 'idle':
          a = 0.035 + 0.02 * Math.sin(t * 2 + i * 0.3);
          break;

        case 'vad':
          /* ramp in over the first 12%, full speech after */
          a = speechAmp(i, t) * Math.min(1, p / 0.12);
          col = C.text;
          break;

        case 'stt':
          /* a read-head sweeps left→right; behind it the audio
             has been consumed and flattens into a baseline */
          var head = p;
          if (x < head - 0.02)      { a = 0.05; col = C.dim; }
          else if (x < head + 0.02) { a = 0.95; col = C.accent; }
          else                      { a = speechAmp(i, t) * (1 - p * 0.25); col = C.text; }
          break;

        case 'llm':
          /* flat line, one travelling gaussian of thought */
          var c = (p * 1.35 - 0.15);
          var d = (x - c) / 0.09;
          a = 0.045 + 0.85 * Math.exp(-d * d);
          col = a > 0.25 ? C.accent : C.dim;
          break;

        case 'tts':
          /* synthesis builds left→right, caller side already spent */
          var built = p * 1.1;
          a = x < built ? synthAmp(i, t) * Math.min(1, (built - x) / 0.06) : 0.04;
          col = x < built ? C.accent : C.dim;
          break;

        case 'tel':
          /* band-limit: sample-and-hold in groups of 4, then push right */
          var g = Math.floor(i / 4) * 4;
          a = synthAmp(g, t) * 0.8;
          var fade = Math.max(0, 1 - Math.max(0, (p * 1.6 - (1 - x))) * 2.4);
          a *= fade;
          col = C.accent;
          break;

        default: /* rest */
          a = 0.035;
      }

      target[i]   = a;
      colourAt[i] = col;
    }

    /* ease toward target so phase changes glide */
    var k = phase === 'vad' || phase === 'tts' ? 0.42 : 0.2;
    for (var j = 0; j < N; j++) amps[j] += (target[j] - amps[j]) * k;

    /* centre rule */
    ctx.fillStyle = C.line;
    ctx.fillRect(0, mid - 0.5, W, 1);

    var maxH = H * 0.46;
    for (var m = 0; m < N; m++) {
      var h = Math.max(1, amps[m] * maxH);
      ctx.fillStyle = colourAt[m];
      ctx.globalAlpha = 0.25 + Math.min(1, amps[m] * 1.6) * 0.75;
      roundRect(ctx, m * PITCH, mid - h, BAR, h * 2, BAR / 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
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
  }

  /* ── transcript + stage indicator ───────────────────────── */
  var elCaller = document.getElementById('lineCaller');
  var elAgent  = document.getElementById('lineAgent');
  var elRow    = document.querySelector('.turn__script');
  var bars     = Array.prototype.slice.call(document.querySelectorAll('.stage'));

  function typed(el, text, frac) {
    var n = Math.round(Math.max(0, Math.min(1, frac)) * text.length);
    var next = text.slice(0, n);
    if (el.firstChild && el.firstChild.nodeValue === next) return;
    el.textContent = next;
  }

  var lastStage = -2;
  function markStage(s) {
    if (s === lastStage) return;
    lastStage = s;
    bars.forEach(function (b, i) { b.classList.toggle('is-live', i === s); });
    if (elRow) elRow.dataset.phase = s < 0 ? 'idle' : String(s);
  }

  /* ── clock ──────────────────────────────────────────────── */
  var t0 = null, raf = null, running = false;

  function frame(now) {
    if (!running) return;
    if (t0 === null) t0 = now;
    var elapsed = (now - t0) % TOTAL;

    var acc = 0, phase = 'idle', p = 0, stage = -1;
    for (var i = 0; i < PHASES.length; i++) {
      if (elapsed < acc + PHASES[i].ms) {
        phase = PHASES[i].key;
        p = (elapsed - acc) / PHASES[i].ms;
        stage = PHASES[i].stage;
        break;
      }
      acc += PHASES[i].ms;
    }

    draw(phase, p, now / 1000);
    markStage(stage);

    /* transcript: caller resolves during STT, agent speaks during TTS */
    if (elCaller && elAgent) {
      if (phase === 'idle' || phase === 'vad') { typed(elCaller, SCRIPT.caller, 0); typed(elAgent, SCRIPT.agent, 0); }
      else if (phase === 'stt')                { typed(elCaller, SCRIPT.caller, p); typed(elAgent, SCRIPT.agent, 0); }
      else if (phase === 'llm')                { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 0); }
      else if (phase === 'tts')                { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, p * 1.05); }
      else                                     { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 1); }
    }

    raf = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce) return;
    running = true; t0 = null;
    raf = window.requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) { window.cancelAnimationFrame(raf); raf = null; }
  }

  /* static, legible fallback when motion is unwelcome */
  if (reduce) {
    draw('vad', 1, 0.6);
    for (var q = 0; q < 3; q++) draw('vad', 1, 0.6);
    markStage(0);
    if (elCaller && elAgent) { typed(elCaller, SCRIPT.caller, 1); typed(elAgent, SCRIPT.agent, 1); }
    return;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.isIntersecting ? start() : stop(); });
    }, { threshold: 0.05 }).observe(canvas);
  } else start();

  document.addEventListener('visibilitychange', function () {
    document.hidden ? stop() : start();
  });
})();
