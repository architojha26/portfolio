/* ═══════════════════════════════════════════════════════════
   demos.js — the three turn-taking problems, running.

   VAD    : the stream arrives as frames; each gets one bit.
   EOU    : the same audio judged by a fixed timeout and by a
            model, side by side, so the failure is visible.
   BARGE  : the agent is talking; the caller isn't finished.

   Each demo owns a canvas, plays when it scrolls into view,
   loops, and stops when it leaves or the tab hides.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root   = document.documentElement;

  /* ── palette, kept in step with the theme ───────────────── */
  var C = {};
  function readColours() {
    var cs = getComputedStyle(root);
    function v(n, f) { return (cs.getPropertyValue(n) || '').trim() || f; }
    C.accent  = v('--accent',  '#FF6B2C');
    C.text    = v('--text',    '#F4F4F5');
    C.muted   = v('--muted',   '#A1A1AA');
    C.dim     = v('--dim',     '#71717A');
    C.line    = v('--line-2',  'rgba(255,255,255,.16)');
    C.surface = v('--surface-2', '#161619');
  }
  readColours();
  new MutationObserver(readColours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── small drawing helpers ──────────────────────────────── */
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fill();
  }
  function label(c, text, x, y, colour, size) {
    c.fillStyle = colour;
    c.font = '500 ' + (size || 9.5) + 'px ui-monospace, "JetBrains Mono", Menlo, monospace';
    c.textBaseline = 'middle';
    c.fillText(text, x, y);
  }
  var ease = function (t) { return t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* speech-shaped amplitude for a burst */
  function burst(x, t, seed) {
    var syl = Math.pow(Math.max(0, Math.sin(x * 46 + seed)), 2) * .6
            + Math.pow(Math.max(0, Math.sin(x * 23 - seed * .7)), 2) * .4;
    var grain = (Math.sin(x * 211 + seed * 13) * .5 + .5) * .3;
    return clamp(syl * .8 + grain * .4, .06, 1);
  }

  /* ═══════════════════════════════════════════════════════
     DEMO 1 — VAD: the stream becomes frames
     ═══════════════════════════════════════════════════════ */
  var VAD_SPEECH = [[.06, .30], [.37, .55], [.63, .95]];
  var VAD_FRAMES = 58;
  function inSpeech(x) {
    for (var i = 0; i < VAD_SPEECH.length; i++)
      if (x >= VAD_SPEECH[i][0] && x <= VAD_SPEECH[i][1]) return true;
    return false;
  }

  function drawVad(c, W, H, p, now, read) {
    var topY = H * .30, botY = H * .80;
    var fw = W / VAD_FRAMES;

    label(c, 'INCOMING STREAM', 0, H * .07, C.dim);
    label(c, 'FRAMES OUT', 0, H * .60, C.dim);

    /* the stream, still unprocessed ahead of the head */
    for (var i = 0; i < VAD_FRAMES; i++) {
      var x  = (i + .5) / VAD_FRAMES;
      var sp = inSpeech(x);
      var a  = sp ? burst(x, now, i) : .05;
      var age = p - x;

      var h, y, col, alpha;
      if (age < 0) {
        /* not reached yet — sits in the stream lane */
        h = a * H * .18; y = topY; col = C.dim; alpha = .5;
      } else {
        /* classified, and dropping into the frames lane */
        var d = ease(clamp(age / .05, 0, 1));
        y = topY + (botY - topY) * d;
        h = sp ? (a * H * .18) * (1 - d) + (H * .13) * d : (a * H * .18) * (1 - d) + (H * .028) * d;
        col = sp ? C.accent : C.dim;
        alpha = sp ? 1 : .55;
        /* a little lift as it detaches */
        y -= Math.sin(d * Math.PI) * H * .06;
      }

      c.globalAlpha = alpha;
      c.fillStyle = col;
      rr(c, i * fw + 1, y - h / 2, Math.max(1.5, fw - 2.5), h, 2);
    }
    c.globalAlpha = 1;

    /* read head */
    var hx = p * W;
    c.fillStyle = C.text;
    c.globalAlpha = .85;
    c.fillRect(hx - 1, topY - H * .22, 2, H * .44);
    c.globalAlpha = 1;

    /* baseline for the frames lane */
    c.fillStyle = C.line;
    c.fillRect(0, botY + H * .10, W, 1);

    var fi = Math.min(VAD_FRAMES - 1, Math.floor(p * VAD_FRAMES));
    var sp2 = inSpeech((fi + .5) / VAD_FRAMES);
    read('frame ' + String(fi).padStart(3, '0') + ' · ' + (sp2 ? 'speech' : 'silence') +
         '   ·   one bit, ' + VAD_FRAMES + ' times a pass');
  }

  /* ═══════════════════════════════════════════════════════
     DEMO 2 — EOU: a pause is not an ending
     ═══════════════════════════════════════════════════════ */
  var EOU_SPEECH = [[.04, .24], [.32, .46], [.54, .86]];
  var EOU_TIMEOUT_FIRES = .305;   /* fixed timeout trips inside the first think-gap */
  var EOU_TRUE_END      = .90;    /* the model waits for the real ending */

  function eouSpeech(x) {
    for (var i = 0; i < EOU_SPEECH.length; i++)
      if (x >= EOU_SPEECH[i][0] && x <= EOU_SPEECH[i][1]) return true;
    return false;
  }
  /* hand-authored confidence: small bumps at mid-sentence gaps, a real rise at the end */
  function eouConf(x) {
    var a = Math.exp(-Math.pow((x - .275) / .035, 2)) * .32;
    var b = Math.exp(-Math.pow((x - .50)  / .030, 2)) * .26;
    var c2 = x > .86 ? ease(clamp((x - .86) / .055, 0, 1)) * .97 : 0;
    return clamp(a + b + c2, 0, 1);
  }

  function drawEou(c, W, H, p, now, read) {
    var laneH = H / 3;
    var y1 = laneH * .55, y2 = laneH * 1.55, y3 = laneH * 2.62;
    var N = 118, fw = W / N;

    /* lane 1 — the caller */
    label(c, 'CALLER', 0, laneH * .12, C.dim);
    for (var i = 0; i < N; i++) {
      var x = (i + .5) / N;
      if (x > p) break;
      var sp = eouSpeech(x);
      var h = sp ? burst(x, now, i) * laneH * .52 : laneH * .035;
      c.fillStyle = sp ? C.text : C.dim;
      c.globalAlpha = sp ? .9 : .4;
      rr(c, i * fw + 1, y1 - h / 2, Math.max(1.5, fw - 2.5), h, 2);
    }
    c.globalAlpha = 1;

    /* lane 2 — fixed silence timeout */
    label(c, 'FIXED 500 MS SILENCE TIMEOUT', 0, laneH * 1.12, C.dim);
    c.fillStyle = C.line;
    c.fillRect(0, y2, Math.min(p, 1) * W, 1);
    if (p >= EOU_TIMEOUT_FIRES) {
      var fx = EOU_TIMEOUT_FIRES * W;
      c.fillStyle = C.accent;
      c.fillRect(fx - 1, y2 - laneH * .30, 2, laneH * .60);
      label(c, '✕ CUTS IN — CALLER WASN’T FINISHED', fx + 8, y2, C.accent);
    } else {
      /* the timer filling through the current gap */
      var gapStart = null;
      for (var g = 0; g < EOU_SPEECH.length; g++) if (p > EOU_SPEECH[g][1]) gapStart = EOU_SPEECH[g][1];
      if (gapStart !== null && !eouSpeech(p)) {
        var w = clamp((p - gapStart) / (EOU_TIMEOUT_FIRES - EOU_SPEECH[0][1]), 0, 1);
        c.fillStyle = C.accent; c.globalAlpha = .45;
        rr(c, gapStart * W, y2 - 3, Math.max(2, (p - gapStart) * W), 6, 3);
        c.globalAlpha = 1;
      }
    }

    /* lane 3 — the model */
    label(c, 'END-OF-UTTERANCE MODEL', 0, laneH * 2.18, C.dim);
    var base = y3 + laneH * .30, span = laneH * .62;
    c.strokeStyle = C.line; c.setLineDash([3, 4]); c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, base - span * .72); c.lineTo(W, base - span * .72); c.stroke();
    c.setLineDash([]);
    label(c, 'THRESHOLD', W - 62, base - span * .72 - 7, C.dim, 8);

    var steps = Math.max(1, Math.floor(p * 220));

    /* filled area under the trace, so the shape reads before the line does */
    c.beginPath();
    c.moveTo(0, base);
    for (var k = 0; k <= steps; k++) {
      var xk = k / 220;
      c.lineTo(xk * W, base - eouConf(xk) * span);
    }
    c.lineTo((steps / 220) * W, base);
    c.closePath();
    c.globalAlpha = .16; c.fillStyle = C.accent; c.fill(); c.globalAlpha = 1;

    c.strokeStyle = C.accent; c.lineWidth = 2; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    for (var j = 0; j <= steps; j++) {
      var xx = j / 220, yy = base - eouConf(xx) * span;
      j === 0 ? c.moveTo(xx * W, yy) : c.lineTo(xx * W, yy);
    }
    c.stroke();

    if (p >= EOU_TRUE_END) {
      var ex = EOU_TRUE_END * W;
      c.fillStyle = C.accent;
      c.fillRect(ex - 1, y3 - laneH * .06, 2, laneH * .46);
      label(c, '✓ AGENT REPLIES', ex + 8, y3 + laneH * .17, C.accent);
    }

    if (p < .24)                      read('caller speaking');
    else if (p < EOU_TIMEOUT_FIRES)   read('gap — the caller is thinking, not finished');
    else if (p < .46)                 read('the fixed timeout already cut in · the model held on');
    else if (p < EOU_TRUE_END)        read('second gap, same story — still mid-sentence');
    else                              read('genuinely finished · only now does the agent answer');
  }

  /* ═══════════════════════════════════════════════════════
     DEMO 3 — BARGE-IN: stop, mid-word
     ═══════════════════════════════════════════════════════ */
  var BARGE_IN = .46, BARGE_STOP = .485;

  function drawBarge(c, W, H, p, now, read) {
    var y1 = H * .30, y2 = H * .74, N = 70, fw = W / N;

    label(c, 'AGENT', 0, H * .07, C.dim);
    label(c, 'CALLER', 0, H * .52, C.dim);

    for (var i = 0; i < N; i++) {
      var x = (i + .5) / N;
      if (x > p) break;

      /* agent: speaking from the start, cut dead at the stop point */
      if (x < BARGE_STOP) {
        var sa = (Math.abs(Math.sin(x * 30 + now * .6)) * .55 + Math.abs(Math.sin(x * 12)) * .3 + .15);
        var ha = sa * H * .22;
        c.fillStyle = C.accent; c.globalAlpha = .95;
        rr(c, i * fw + 1, y1 - ha / 2, Math.max(1.5, fw - 2.5), ha, 2);
      } else {
        c.fillStyle = C.dim; c.globalAlpha = .3;
        rr(c, i * fw + 1, y1 - 1, Math.max(1.5, fw - 2.5), 2, 1);
      }

      /* caller: starts at the interrupt and keeps going */
      if (x >= BARGE_IN) {
        var hb = burst(x, now, i + 7) * H * .22;
        c.fillStyle = C.text; c.globalAlpha = .9;
        rr(c, i * fw + 1, y2 - hb / 2, Math.max(1.5, fw - 2.5), hb, 2);
      }
    }
    c.globalAlpha = 1;

    if (p >= BARGE_IN) {
      var bx = BARGE_IN * W;
      c.fillStyle = C.text; c.globalAlpha = .55;
      c.fillRect(bx - 1, H * .14, 2, H * .76);
      c.globalAlpha = 1;
      label(c, 'CALLER STARTS', bx + 7, H * .60, C.text);
    }
    if (p >= BARGE_STOP) {
      var sx = BARGE_STOP * W;
      c.fillStyle = C.accent;
      c.fillRect(sx - 1, H * .14, 2, H * .34);
      label(c, 'AGENT STOPS', sx + 7, H * .19, C.accent);
    }

    if (p < BARGE_IN)        read('agent speaking');
    else if (p < BARGE_STOP) read('caller speaks over it');
    else                     read('agent stopped · queued audio dropped');
  }

  /* ═══════════════════════════════════════════════════════
     runner
     ═══════════════════════════════════════════════════════ */
  var KINDS = {
    vad:   { draw: drawVad,   ms: 5200, hold: 900 },
    eou:   { draw: drawEou,   ms: 7600, hold: 1400 },
    barge: { draw: drawBarge, ms: 4600, hold: 1200 }
  };

  Array.prototype.slice.call(document.querySelectorAll('canvas[data-demo]')).forEach(function (canvas) {
    var kind = KINDS[canvas.dataset.demo];
    if (!kind || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var readEl = document.querySelector('[data-read="' + canvas.dataset.demo + '"]');
    var lastRead = '';
    function read(s) {
      if (s === lastRead || !readEl) return;
      lastRead = s; readEl.textContent = s;
    }

    var W = 0, H = 0;
    function resize() {
      var r = canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) { window.setTimeout(resize, 120); return; }
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.round(r.width); H = Math.round(r.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!running) frame(performance.now());
    }
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);

    var t0 = null, raf = null, running = false;

    function frame(now) {
      if (t0 === null) t0 = now;
      var el = now - t0;
      var p  = clamp(el / kind.ms, 0, 1);

      ctx.clearRect(0, 0, W, H);
      kind.draw(ctx, W, H, p, now / 1000, read);

      if (!running) return;
      if (el > kind.ms + kind.hold) { t0 = now; lastRead = ''; }
      raf = window.requestAnimationFrame(frame);
    }

    function play() {
      if (running || reduce) return;
      running = true; t0 = null;
      raf = window.requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) { window.cancelAnimationFrame(raf); raf = null; }
    }
    function replay() { stop(); lastRead = ''; play(); }

    var btn = document.querySelector('[data-replay="' + canvas.dataset.demo + '"]');
    if (btn) btn.addEventListener('click', replay);

    if (reduce) {
      /* one legible frozen frame at the moment that makes the point */
      ctx.clearRect(0, 0, W, H);
      kind.draw(ctx, W, H, 1, 0.6, read);
      if (btn) btn.hidden = true;
      return;
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { e.isIntersecting ? play() : stop(); });
      }, { threshold: 0.25 }).observe(canvas);
    } else play();

    document.addEventListener('visibilitychange', function () {
      document.hidden ? stop() : play();
    });
  });
})();
