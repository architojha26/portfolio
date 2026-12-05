/* ═══════════════════════════════════════════════════════════
   film.js — ONE CALL

   Nine shots on one canvas. The film opens on ten million lights,
   flies into one machine, out along the line, into a single
   conversation, and pulls all the way back out again.

   Everything here is drawn, not loaded: lights, text, waveforms,
   cable. That is deliberate — a title sequence is graphic, and
   graphics are the thing that can actually be made well without
   an art department.

   Each shot owns a draw(ctx, w, h, t, p) where t is seconds since
   the shot began and p is 0..1 through it. The director below
   runs them in order, holding each for as long as its narration
   line takes, and cross-cuts between them.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var canvas = document.getElementById('film');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── palette, read from the page so a theme change carries ── */
  var C = {};
  function colours() {
    var cs = getComputedStyle(root);
    function v(n, f) { return (cs.getPropertyValue(n) || '').trim() || f; }
    C.ink    = v('--ink', '#0A0A0C');
    C.bone   = v('--text', '#F2EFE9');
    C.hot    = v('--accent', '#FF3B1D');
    C.dim    = v('--dim', '#6E6A63');
    C.muted  = v('--muted', '#A8A49C');
  }
  colours();
  new MutationObserver(colours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── surface ────────────────────────────────────────────── */
  var W = 0, H = 0, DPR = 1;
  function resize() {
    var r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { window.setTimeout(resize, 120); return; }
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(r.width); H = Math.round(r.height);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seedGrid();
  }

  /* ── helpers ────────────────────────────────────────────── */
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ease  = function (t) { return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2; };
  var easeOut = function (t) { return 1 - Math.pow(1 - clamp(t,0,1), 3); };

  function mono(size, weight) {
    ctx.font = (weight || 500) + ' ' + size + 'px ui-monospace, "JetBrains Mono", Menlo, monospace';
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 01 / 09 — THE GRID
     Ten million calls, as ten million lights. We start a long
     way out and push in the whole time.
     ═══════════════════════════════════════════════════════ */
  var grid = [];
  function seedGrid() {
    grid = [];
    var n = 1400;
    for (var i = 0; i < n; i++) {
      grid.push({
        x: Math.random(), y: Math.random(),
        z: 0.2 + Math.random() * 0.8,          /* depth */
        t: Math.random() * 6.28,               /* own clock */
        s: 0.6 + Math.random() * 1.4
      });
    }
  }
  seedGrid();

  function drawGrid(t, p, zoom) {
    var cx = W * 0.5, cy = H * 0.52;
    var scale = 1 + (zoom === undefined ? p * 1.9 : zoom);

    for (var i = 0; i < grid.length; i++) {
      var g = grid[i];
      var z = g.z * scale;
      var x = cx + (g.x - 0.5) * W * 1.25 * z;
      var y = cy + (g.y - 0.5) * H * 1.25 * z;
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;

      /* each light is a call: it comes up, holds, goes out */
      var life = (Math.sin(g.t + t * (0.5 + g.z)) + 1) / 2;
      var a = Math.pow(life, 3) * (0.25 + g.z * 0.75);
      if (a < 0.02) continue;

      var r = g.s * z * 0.9;
      ctx.globalAlpha = a;
      ctx.fillStyle = life > 0.86 ? C.hot : C.bone;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 02 / 09 — THE DESK
     The lights gather into one machine. A lamp comes on.
     ═══════════════════════════════════════════════════════ */
  function drawDesk(t, p) {
    /* the grid collapses toward the middle */
    drawGrid(t, 0, 1.9 - easeOut(p) * 1.75);

    var k = easeOut(clamp((p - 0.18) / 0.5, 0, 1));
    if (k <= 0) return;

    var cx = W * 0.5, cy = H * 0.54;
    var mw = Math.min(W * 0.42, 560) * k, mh = mw * 0.62;

    /* lamp pool */
    var pool = ctx.createRadialGradient(cx - mw * 0.55, cy - mh * 0.5, 0,
                                        cx - mw * 0.55, cy - mh * 0.5, mw * 1.1);
    pool.addColorStop(0, 'rgba(255,176,32,' + (0.16 * k) + ')');
    pool.addColorStop(1, 'rgba(255,176,32,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, W, H);

    /* monitor */
    ctx.globalAlpha = k;
    ctx.strokeStyle = C.bone; ctx.lineWidth = 2;
    ctx.strokeRect(cx - mw / 2, cy - mh / 2, mw, mh);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(cx - mw / 2, cy - mh / 2, mw, mh);

    /* a few lines of something running */
    mono(Math.max(8, mw * 0.022));
    ctx.fillStyle = C.hot;
    ctx.textBaseline = 'top';
    var lines = ['$ accelerate launch sft.py', '  base   knowl-slm', '  method lora r=16',
                 'epoch 2/3   loss 0.418', 'dpo pairs   12,480'];
    for (var i = 0; i < lines.length; i++) {
      ctx.globalAlpha = k * (i / lines.length < p * 2 ? 1 : 0);
      ctx.fillText(lines[i], cx - mw / 2 + mw * 0.06, cy - mh / 2 + mh * 0.14 + i * mw * 0.036);
    }

    /* desk edge */
    ctx.globalAlpha = k * 0.6;
    ctx.strokeStyle = C.dim;
    ctx.beginPath();
    ctx.moveTo(cx - mw * 1.1, cy + mh * 0.72);
    ctx.lineTo(cx + mw * 1.1, cy + mh * 0.72);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 03 / 09 — INTO THE MACHINE
     The camera does not pan to the screen. It goes through it.
     ═══════════════════════════════════════════════════════ */
  function drawInto(t, p) {
    var k = easeOut(p);
    var cx = W * 0.5, cy = H * 0.52;
    var mw = Math.min(W * 0.42, 560) * (1 + k * 7);
    var mh = mw * 0.62;

    ctx.globalAlpha = 1 - k * 0.2;
    ctx.strokeStyle = C.bone; ctx.lineWidth = 2 + k * 6;
    ctx.strokeRect(cx - mw / 2, cy - mh / 2, mw, mh);

    /* text rushing past as we pass through the glass */
    mono(12 + k * 26);
    ctx.textBaseline = 'middle';
    var rows = 16;
    for (var i = 0; i < rows; i++) {
      var ry = cy + ((i / rows) - 0.5) * H * (1 + k * 2.4);
      var drift = ((t * 120 + i * 90) % (W + 400)) - 200;
      ctx.globalAlpha = (1 - Math.abs(i / rows - 0.5) * 1.6) * (0.25 + k * 0.6);
      ctx.fillStyle = i % 3 === 0 ? C.hot : C.dim;
      ctx.fillText('0x' + ((i * 2654435761) % 0xffffff).toString(16).padStart(6, '0') +
                   '   grad_norm 0.' + String((i * 37) % 100).padStart(2, '0'),
                   drift, ry);
    }
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 04 / 09 — THE TRAINING RUN
     Loss falling, adapters stacking, preference pairs going by.
     ═══════════════════════════════════════════════════════ */
  function drawTraining(t, p) {
    var padL = W * 0.12, padR = W * 0.12, padT = H * 0.26, padB = H * 0.3;
    var gw = W - padL - padR, gh = H - padT - padB;

    /* axes */
    ctx.globalAlpha = 0.5; ctx.strokeStyle = C.dim; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + gh); ctx.lineTo(padL + gw, padT + gh); ctx.stroke();
    ctx.globalAlpha = 1;

    mono(10); ctx.fillStyle = C.dim; ctx.textBaseline = 'alphabetic';
    ctx.fillText('LOSS', padL, padT - 12);
    ctx.fillText('STEPS', padL + gw - 44, padT + gh + 20);

    /* the curve, drawn in as far as we have got */
    var n = Math.floor(easeOut(p) * 220);
    ctx.strokeStyle = C.hot; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var x = padL + (i / 220) * gw;
      var base = 0.92 * Math.exp(-i / 52) + 0.1;
      var noise = Math.sin(i * 0.7) * 0.016 + Math.sin(i * 2.3) * 0.008;
      var y = padT + (base + noise) * gh;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (n > 2) {
      var lx = padL + (n / 220) * gw;
      var ly = padT + (0.92 * Math.exp(-n / 52) + 0.1) * gh;
      ctx.fillStyle = C.hot;
      ctx.beginPath(); ctx.arc(lx, ly, 4, 0, 6.2832); ctx.fill();
      mono(11); ctx.fillStyle = C.bone;
      ctx.fillText((0.92 * Math.exp(-n / 52) + 0.1).toFixed(3), lx + 10, ly - 6);
    }

    /* preference pairs streaming along the bottom */
    mono(10);
    for (var j = 0; j < 7; j++) {
      var x2 = W - (((t * 150 + j * 230) % (W + 320)) - 160);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = j % 2 ? C.bone : C.dim;
      ctx.fillText(j % 2 ? 'chosen' : 'rejected', x2, H - padB * 0.42);
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = j % 2 ? C.hot : C.dim;
      ctx.beginPath(); ctx.moveTo(x2, H - padB * 0.34); ctx.lineTo(x2 + 54, H - padB * 0.34); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 05 / 09 — THE LINE
     A whip to the left, out of the machine, down the wire.
     ═══════════════════════════════════════════════════════ */
  function drawLine(t, p) {
    var k = easeOut(p);
    var y0 = H * 0.5;

    /* speed streaks during the whip */
    var whip = 1 - clamp(p / 0.32, 0, 1);
    if (whip > 0) {
      for (var i = 0; i < 40; i++) {
        var sy = (i / 40) * H;
        ctx.globalAlpha = whip * 0.4 * Math.random();
        ctx.strokeStyle = i % 4 === 0 ? C.hot : C.bone;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy + 6); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* the cable */
    ctx.strokeStyle = C.bone; ctx.lineWidth = 2; ctx.globalAlpha = 0.5;
    ctx.beginPath();
    for (var x = 0; x <= W; x += 6) {
      var yy = y0 + Math.sin(x * 0.008 + t * 0.9) * H * 0.08
                  + Math.sin(x * 0.021 - t * 1.4) * H * 0.03;
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* packets running down it */
    for (var q = 0; q < 14; q++) {
      var px = ((t * 420 + q * 160) % (W + 200)) - 100;
      var py = y0 + Math.sin(px * 0.008 + t * 0.9) * H * 0.08
                  + Math.sin(px * 0.021 - t * 1.4) * H * 0.03;
      ctx.globalAlpha = 0.9 * k;
      ctx.fillStyle = C.hot;
      ctx.fillRect(px, py - 2.5, 16, 5);
    }
    ctx.globalAlpha = 1;

    mono(10); ctx.fillStyle = C.dim;
    ctx.fillText('FREESWITCH  ·  SIP  ·  ' + Math.round(4000 + Math.sin(t) * 400) + ' CONCURRENT',
                 W * 0.08, H * 0.78);
  }

  /* ═══════════════════════════════════════════════════════
     SHOTS 06–08 — THE CALL
     One waveform, three beats: speech, the pause that is not an
     ending, and the answer.
     ═══════════════════════════════════════════════════════ */
  var seeds = [];
  for (var s = 0; s < 400; s++) seeds.push(Math.random() * 1000);

  function speech(i, n, t, gain) {
    var x = i / n;
    var syl = Math.pow(Math.max(0, Math.sin(t * 7 + x * 3)), 2) * 0.6
            + Math.pow(Math.max(0, Math.sin(t * 4.3 + x * 1.4 + 1.1)), 2) * 0.4;
    var grain = (Math.sin(seeds[i % seeds.length] + t * 21) * 0.5 + 0.5) * 0.3;
    return clamp((syl * 0.8 + grain * 0.4) * (gain === undefined ? 1 : gain), 0.02, 1);
  }

  function wave(t, opts) {
    var mid = H * 0.5, n = Math.floor(W / 6);
    var maxH = H * 0.3;
    for (var i = 0; i < n; i++) {
      var x = i / n;
      var a;
      if (opts.mode === 'speak')      a = x < opts.upto ? speech(i, n, t) : 0.02;
      else if (opts.mode === 'hold')  a = 0.02;
      else if (opts.mode === 'reply') a = x < opts.upto ? (Math.abs(Math.sin(x*13 + t*3)) * .5 + Math.abs(Math.sin(x*5 - t*2)) * .34 + .14) : 0.02;
      else                            a = 0.02;

      var h = Math.max(1, a * maxH);
      ctx.globalAlpha = 0.3 + Math.min(1, a * 1.6) * 0.7;
      ctx.fillStyle = opts.colour || C.bone;
      ctx.fillRect(i * 6, mid - h, 3, h * 2);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.dim; ctx.globalAlpha = 0.3; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawPickup(t, p) {
    wave(t, { mode: 'speak', upto: easeOut(p), colour: C.bone });
    mono(10); ctx.fillStyle = C.dim;
    ctx.fillText('CALLER', W * 0.06, H * 0.26);
  }

  function drawPause(t, p) {
    /* speech, then nothing, and a timer that wants to fire */
    var talking = p < 0.3;
    wave(t, talking ? { mode: 'speak', upto: 1, colour: C.bone }
                    : { mode: 'hold', colour: C.dim });

    mono(10); ctx.fillStyle = C.dim;
    ctx.fillText('CALLER', W * 0.06, H * 0.26);

    if (talking) return;

    var held = (p - 0.3) / 0.7;
    var barW = W * 0.3, bx = W * 0.5 - barW / 2, by = H * 0.68;

    /* the naive timer filling */
    ctx.strokeStyle = C.dim; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, barW, 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = held > 0.62 ? C.hot : C.muted;
    ctx.fillRect(bx, by, barW * Math.min(1, held * 1.6), 8);

    mono(10); ctx.fillStyle = held > 0.62 ? C.hot : C.dim;
    ctx.fillText(held > 0.62 ? 'A TIMER WOULD HAVE CUT IN HERE'
                             : 'SILENCE  ' + Math.round(held * 800) + ' MS',
                 bx, by - 12);

    /* the model's confidence, staying put */
    var cy2 = H * 0.82;
    ctx.strokeStyle = C.hot; ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i <= 120; i++) {
      var x = bx + (i / 120) * barW;
      var v = 0.12 + Math.sin(i * 0.2 + t) * 0.02;
      i === 0 ? ctx.moveTo(x, cy2 - v * H * 0.1) : ctx.lineTo(x, cy2 - v * H * 0.1);
    }
    ctx.stroke();
    ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(bx, cy2 - H * 0.07); ctx.lineTo(bx + barW, cy2 - H * 0.07); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    mono(9); ctx.fillStyle = C.dim;
    ctx.fillText('END-OF-UTTERANCE  ·  BELOW THRESHOLD  ·  WAITING', bx, cy2 + 16);
  }

  function drawAnswer(t, p) {
    wave(t, { mode: 'reply', upto: easeOut(p) * 1.05, colour: C.hot });
    mono(10); ctx.fillStyle = C.hot;
    ctx.fillText('AGENT', W * 0.06, H * 0.26);
    mono(11); ctx.fillStyle = C.bone;
    ctx.fillText(Math.round(easeOut(p) * 400) + ' MS', W * 0.06, H * 0.74);
  }

  /* ═══════════════════════════════════════════════════════
     SHOT 09 / 09 — BACK OUT
     All the way back to where we started.
     ═══════════════════════════════════════════════════════ */
  function drawOut(t, p) {
    drawGrid(t, 0, 0.15 + easeOut(p) * 1.9);
    var k = easeOut(clamp((p - 0.45) / 0.55, 0, 1));
    if (k <= 0) return;
    ctx.globalAlpha = k;
    ctx.fillStyle = C.bone;
    ctx.font = '400 ' + Math.min(W * 0.1, 92) + 'px Anton, Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ARCHIT OJHA', W / 2, H * 0.48);
    mono(12); ctx.fillStyle = C.hot;
    ctx.fillText('ojhaarchit26@gmail.com', W / 2, H * 0.6);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════════════════
     THE DIRECTOR
     ═══════════════════════════════════════════════════════ */
  var SHOTS = [
    { id: 'story-01', hold: 7.0,  draw: drawGrid,     label: 'THE GRID' },
    { id: 'story-02', hold: 5.4,  draw: drawDesk,     label: 'THE DESK' },
    { id: 'story-03', hold: 3.2,  draw: drawInto,     label: 'INTO THE MACHINE' },
    { id: 'story-04', hold: 6.4,  draw: drawTraining, label: 'THE TRAINING RUN' },
    { id: 'story-05', hold: 6.2,  draw: drawLine,     label: 'THE LINE' },
    { id: 'story-06', hold: 3.6,  draw: drawPickup,   label: 'PICK UP' },
    { id: 'story-07', hold: 8.4,  draw: drawPause,    label: 'THE PAUSE' },
    { id: 'story-08', hold: 3.4,  draw: drawAnswer,   label: 'THE ANSWER' },
    { id: 'story-09', hold: 8.2,  draw: drawOut,      label: 'BACK OUT' }
  ];

  /* ═══════════════════════════════════════════════════════
     IDLE — what the machine shows when nobody is watching

     The screen was black whenever the film was not running, which
     is the one thing a monitor in a room must never be. So it
     keeps working: a training run, scrolling, forever.
     ═══════════════════════════════════════════════════════ */
  var LOG = [
    '$ accelerate launch sft.py --cfg knowl-slm.yaml',
    '  base      knowl-slm-1b',
    '  method    lora  r=16  alpha=32',
    '  data      held-out calls, 41k turns',
    '',
    'epoch 1/3   loss 0.871   lr 2.0e-4',
    'epoch 1/3   loss 0.644   lr 2.0e-4',
    'epoch 2/3   loss 0.502   lr 1.4e-4',
    'epoch 2/3   loss 0.418   lr 1.4e-4',
    '  eval      eou_f1 0.942   barge_in 0.978',
    '',
    '$ dpo.py --pairs 12480 --beta 0.1',
    '  chosen vs rejected   12,480 pairs',
    '  reward    verifiable: date, amount',
    'step 400/900   margin 1.84',
    'step 700/900   margin 2.31',
    '',
    '$ serve --model knowl-slm-1b-lora --port 8080',
    '  ttfb      0.41s p50   0.68s p95',
    '  live      4,182 concurrent calls',
    ''
  ];

  function drawIdle(t) {
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);

    var lh = Math.max(13, H * 0.036);
    var pad = W * 0.045;
    mono(Math.max(10, H * 0.027));
    ctx.textBaseline = 'top';

    var rows = Math.floor((H - pad * 2) / lh);
    var head = Math.floor(t * 1.7);

    for (var r = 0; r < rows; r++) {
      var line = LOG[((head + r) % LOG.length + LOG.length) % LOG.length];
      var y = pad + r * lh;
      /* the oldest lines have scrolled nearly off the top */
      var a = r < 2 ? 0.25 + r * 0.3 : (r > rows - 3 ? 0.85 : 1);
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = /^\$/.test(line) ? C.hot : (/^ /.test(line) ? C.dim : C.bone);
      ctx.fillText(line, pad, y);
    }
    ctx.globalAlpha = 1;

    /* the cursor, still waiting */
    if (Math.floor(t * 2) % 2 === 0) {
      ctx.fillStyle = C.hot;
      ctx.fillRect(pad, pad + (rows - 1) * lh + 2, Math.max(7, W * 0.012), lh * 0.7);
    }

    /* scanlines, because it is a tube */
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = '#000';
    for (var sy = 0; sy < H; sy += 4) ctx.fillRect(0, sy, W, 2);
    ctx.globalAlpha = 1;
  }

  var idleRaf = null, idling = false;
  function startIdle() {
    if (idling || reduce) return;
    idling = true;
    (function loop(now) {
      if (!idling) return;
      drawIdle(now / 1000);
      idleRaf = window.requestAnimationFrame(loop);
    })(performance.now());
  }
  function stopIdle() {
    idling = false;
    if (idleRaf) { window.cancelAnimationFrame(idleRaf); idleRaf = null; }
  }

  window.AOFilm = {
    shots: SHOTS,
    resize: resize,
    /* the director calls this every frame with the shot index and how
       far through it we are */
    idle: startIdle,
    wake: stopIdle,
    render: function (i, t, p) {
      ctx.fillStyle = C.ink;
      ctx.fillRect(0, 0, W, H);
      var sh = SHOTS[clamp(i, 0, SHOTS.length - 1)];
      ctx.save();
      sh.draw(t, clamp(p, 0, 1));
      ctx.restore();
      /* a one-frame flash on the cut */
      if (p < 0.02) {
        ctx.globalAlpha = (0.02 - p) / 0.02 * 0.5;
        ctx.fillStyle = C.bone;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    },
    size: function () { return { w: W, h: H }; }
  };

  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  if (reduce) { AOFilm.render(0, 0, 0.5); }
  else startIdle();
})();
