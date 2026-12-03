/* ═══════════════════════════════════════════════════════════
   demos.js — the three turn-taking problems, running.

   VAD    : the stream arrives as frames; each gets one bit.
   EOU    : the same caller audio judged twice — a fixed silence
            timeout against a model — so the failure is audible
            as well as visible.
   BARGE  : the agent is talking; the caller isn't finished.

   When the clips in assets/audio have decoded, the waveforms are
   drawn from their actual peaks and the demo plays them on the
   same clock, so the picture and the sound are the same thing.
   Before that (and if audio is unavailable) each demo falls back
   to a drawn approximation with identical timing.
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
    C.accent = v('--accent', '#FF6B2C');
    C.text   = v('--text',   '#F4F4F5');
    C.muted  = v('--muted',  '#A1A1AA');
    C.dim    = v('--dim',    '#71717A');
    C.line   = v('--line-2', 'rgba(255,255,255,.16)');
  }
  readColours();
  new MutationObserver(readColours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── helpers ────────────────────────────────────────────── */
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ease  = function (t) { return t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3); };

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
  function tick(c, x, y0, y1, colour, alpha) {
    c.globalAlpha = alpha === undefined ? 1 : alpha;
    c.fillStyle = colour;
    c.fillRect(x - 1, y0, 2, y1 - y0);
    c.globalAlpha = 1;
  }

  var V = function () { return window.AOVoice; };

  /* a drawn stand-in, used until the real peaks are decoded */
  function fakePeak(f, seed) {
    var syl = Math.pow(Math.max(0, Math.sin(f * 44 + seed)), 2) * .6
            + Math.pow(Math.max(0, Math.sin(f * 21 - seed * .7)), 2) * .4;
    var grain = (Math.sin(f * 197 + seed * 13) * .5 + .5) * .28;
    return clamp(syl * .82 + grain * .38, .05, 1);
  }
  /* amplitude of a clip at fraction f (0..1) through its speech */
  function peakAt(name, f, seed) {
    var v = V();
    if (v && v.has(name)) {
      var p = v.peaks(name);
      return p[clamp(Math.floor(f * p.length), 0, p.length - 1)];
    }
    return fakePeak(f, seed);
  }
  function durOf(name, fallback) {
    var v = V();
    return (v && v.has(name)) ? v.dur(name) : fallback;
  }

  /* ═══════════════════════════════════════════════════════
     DEMO 1 — VAD
     ═══════════════════════════════════════════════════════ */
  var VAD_FRAMES = 58;
  var VAD_SPEECH = [[.07, .33], [.41, .60], [.68, .96]];
  function vadSpeech(x) {
    for (var i = 0; i < VAD_SPEECH.length; i++)
      if (x >= VAD_SPEECH[i][0] && x <= VAD_SPEECH[i][1]) return true;
    return false;
  }

  var vad = {
    dur: function () { return 5.2; },
    schedule: function () { return []; },
    draw: function (c, W, H, t, dur, read) {
      var p = clamp(t / dur, 0, 1);
      var topY = H * .30, botY = H * .80, fw = W / VAD_FRAMES;

      label(c, 'INCOMING STREAM', 0, H * .07, C.dim);
      label(c, 'FRAMES OUT', 0, H * .60, C.dim);

      for (var i = 0; i < VAD_FRAMES; i++) {
        var x = (i + .5) / VAD_FRAMES;
        var sp = vadSpeech(x);
        var a = sp ? peakAt('caller-a', x, i) : .05;
        var age = p - x;
        var h, y, col, alpha;

        if (age < 0) {
          h = a * H * .18; y = topY; col = C.dim; alpha = .5;
        } else {
          var d = ease(clamp(age / .05, 0, 1));
          y = topY + (botY - topY) * d - Math.sin(d * Math.PI) * H * .06;
          h = sp ? (a * H * .18) * (1 - d) + (H * .13) * d
                 : (a * H * .18) * (1 - d) + (H * .028) * d;
          col = sp ? C.accent : C.dim;
          alpha = sp ? 1 : .55;
        }

        c.globalAlpha = alpha;
        c.fillStyle = col;
        rr(c, i * fw + 1, y - h / 2, Math.max(1.5, fw - 2.5), h, 2);
      }
      c.globalAlpha = 1;

      tick(c, p * W, topY - H * .22, topY + H * .22, C.text, .85);
      c.fillStyle = C.line;
      c.fillRect(0, botY + H * .10, W, 1);

      var fi = Math.min(VAD_FRAMES - 1, Math.floor(p * VAD_FRAMES));
      read('frame ' + String(fi).padStart(3, '0') + ' · ' +
           (vadSpeech((fi + .5) / VAD_FRAMES) ? 'speech' : 'silence') +
           '   ·   one bit, ' + VAD_FRAMES + ' times a pass');
    }
  };

  /* ═══════════════════════════════════════════════════════
     DEMO 2 — BARGE-IN
     ═══════════════════════════════════════════════════════ */
  var barge = {
    plan: function () {
      var agent = durOf('agent-long', 4.54);
      var cut   = Math.min(2.30, agent * 0.52);
      return {
        agent: agent, cut: cut,
        stop: cut + 0.06,                       /* one frame later */
        caller: durOf('caller-interrupt', 1.56),
        total: cut + durOf('caller-interrupt', 1.56) + 1.1
      };
    },
    dur: function () { return barge.plan().total; },
    schedule: function () {
      var p = barge.plan();
      return [
        { clip: 'agent-long', at: 0, stopAt: p.stop },
        { clip: 'caller-interrupt', at: p.cut }
      ];
    },
    draw: function (c, W, H, t, dur, read) {
      var p = barge.plan();
      var y1 = H * .30, y2 = H * .74, N = 96, fw = W / N;
      var now = clamp(t, 0, dur);

      label(c, 'AGENT', 0, H * .07, C.dim);
      label(c, 'CALLER', 0, H * .52, C.dim);

      for (var i = 0; i < N; i++) {
        var ts = (i + .5) / N * dur;
        if (ts > now) break;

        /* agent — speaking from zero, dead after the stop */
        if (ts < p.stop) {
          var ha = peakAt('agent-long', ts / p.agent, 3) * H * .22;
          c.fillStyle = C.accent; c.globalAlpha = .95;
          rr(c, i * fw + 1, y1 - ha / 2, Math.max(1.5, fw - 2.5), ha, 2);
        } else {
          c.fillStyle = C.dim; c.globalAlpha = .3;
          rr(c, i * fw + 1, y1 - 1, Math.max(1.5, fw - 2.5), 2, 1);
        }

        /* caller — starts at the interrupt */
        if (ts >= p.cut && ts <= p.cut + p.caller) {
          var hb = peakAt('caller-interrupt', (ts - p.cut) / p.caller, 9) * H * .22;
          c.fillStyle = C.text; c.globalAlpha = .9;
          rr(c, i * fw + 1, y2 - hb / 2, Math.max(1.5, fw - 2.5), hb, 2);
        }
      }
      c.globalAlpha = 1;

      if (now >= p.cut) {
        var bx = (p.cut / dur) * W;
        tick(c, bx, H * .14, H * .90, C.text, .5);
        label(c, 'CALLER STARTS', bx + 7, H * .60, C.text);
      }
      if (now >= p.stop) {
        var sx = (p.stop / dur) * W;
        tick(c, sx, H * .14, H * .48, C.accent);
        label(c, 'AGENT STOPS', sx + 7, H * .19, C.accent);
      }

      if (now < p.cut)       read('agent speaking');
      else if (now < p.stop) read('caller speaks over it');
      else                   read('agent stopped · queued audio dropped');
    }
  };

  /* ═══════════════════════════════════════════════════════
     DEMO 3 — END OF UTTERANCE
     ═══════════════════════════════════════════════════════ */
  var GAP1 = 0.75, GAP2 = 0.95, GAP3 = 0.60, TIMEOUT = 0.50;

  var eou = {
    plan: function () {
      var a = durOf('caller-a', 1.03),
          b = durOf('caller-b', 1.29),
          cc = durOf('caller-c', 1.67),
          rep = durOf('agent-reply', 2.63);
      var tA = 0,
          tB = a + GAP1,
          tC = tB + b + GAP2,
          tR = tC + cc + GAP3;
      return {
        segs: [
          { clip: 'caller-a', t: tA, d: a },
          { clip: 'caller-b', t: tB, d: b },
          { clip: 'caller-c', t: tC, d: cc }
        ],
        reply: { clip: 'agent-reply', t: tR, d: rep },
        fire: a + TIMEOUT,          /* the fixed timeout trips inside gap one */
        eouAt: tR,
        total: tR + rep + 1.0
      };
    },
    dur: function () { return eou.plan().total; },
    schedule: function (wrong) {
      var p = eou.plan();
      var out = p.segs.map(function (s) { return { clip: s.clip, at: s.t }; });
      if (wrong) {
        /* what the fixed timeout actually does: talk over the caller */
        out.push({ clip: 'agent-reply', at: p.fire });
      } else {
        out.push({ clip: p.reply.clip, at: p.reply.t });
      }
      return out;
    },
    /* confidence that the caller has finished: little bumps at the gaps
       inside the sentence, a real rise only at the end */
    conf: function (t, p) {
      var g1 = p.segs[0].t + p.segs[0].d, g2 = p.segs[1].t + p.segs[1].d,
          g3 = p.segs[2].t + p.segs[2].d;
      var bump = function (centre, w, h) {
        var d = (t - centre) / w; return Math.exp(-d * d) * h;
      };
      var end = t > g3 ? ease(clamp((t - g3) / (GAP3 * 0.8), 0, 1)) * .97 : 0;
      return clamp(bump(g1 + GAP1 * .55, GAP1 * .40, .30) +
                   bump(g2 + GAP2 * .55, GAP2 * .40, .26) + end, 0, 1);
    },
    draw: function (c, W, H, t, dur, read, wrong) {
      var p = eou.plan();
      var laneH = H / 3;
      var y1 = laneH * .58, y2 = laneH * 1.58, y3 = laneH * 2.30;
      var N = 150, fw = W / N;
      var now = clamp(t, 0, dur);
      var X = function (sec) { return (sec / dur) * W; };

      /* ── lane 1 — the caller, and the agent's reply at the end ── */
      label(c, 'CALLER  ·  THREE FRAGMENTS, TWO PAUSES', 0, laneH * .14, C.dim);
      for (var i = 0; i < N; i++) {
        var ts = (i + .5) / N * dur;
        if (ts > now) break;

        var amp = 0, col = null;
        for (var s = 0; s < p.segs.length; s++) {
          var sg = p.segs[s];
          if (ts >= sg.t && ts <= sg.t + sg.d) {
            amp = peakAt(sg.clip, (ts - sg.t) / sg.d, s); col = C.text; break;
          }
        }
        if (!col && !wrong && ts >= p.reply.t && ts <= p.reply.t + p.reply.d) {
          amp = peakAt(p.reply.clip, (ts - p.reply.t) / p.reply.d, 5); col = C.accent;
        }
        if (!col && wrong && ts >= p.fire && ts <= p.fire + p.reply.d) {
          amp = peakAt(p.reply.clip, (ts - p.fire) / p.reply.d, 5); col = C.accent;
        }

        if (col) {
          var h = amp * laneH * .50;
          c.fillStyle = col; c.globalAlpha = .92;
          rr(c, i * fw + .6, y1 - h / 2, Math.max(1.2, fw - 1.4), h, 1.5);
        } else {
          c.fillStyle = C.dim; c.globalAlpha = .34;
          rr(c, i * fw + .6, y1 - .75, Math.max(1.2, fw - 1.4), 1.5, .75);
        }
      }
      c.globalAlpha = 1;

      /* breath marks over the two mid-sentence gaps */
      [[p.segs[0].t + p.segs[0].d, GAP1], [p.segs[1].t + p.segs[1].d, GAP2]].forEach(function (g) {
        if (now < g[0]) return;
        var x0 = X(g[0]), x1 = X(g[0] + g[1]);
        c.fillStyle = C.dim; c.globalAlpha = .5;
        c.fillRect(x0, y1 - laneH * .30, x1 - x0, 1);
        c.globalAlpha = 1;
        label(c, 'breath', x0 + 4, y1 - laneH * .38, C.dim, 8.5);
      });

      /* ── lane 2 — the fixed timeout ── */
      label(c, 'FIXED ' + (TIMEOUT * 1000) + ' MS SILENCE TIMEOUT', 0, laneH * 1.18, C.dim);
      c.fillStyle = C.line;
      c.fillRect(0, y2, Math.min(X(now), W), 1);

      var gapStart = p.segs[0].t + p.segs[0].d;
      if (now > gapStart && now < p.fire) {
        c.fillStyle = C.accent; c.globalAlpha = .45;
        rr(c, X(gapStart), y2 - 3, Math.max(2, X(now) - X(gapStart)), 6, 3);
        c.globalAlpha = 1;
      }
      if (now >= p.fire) {
        var fx = X(p.fire);
        tick(c, fx, y2 - laneH * .30, y2 + laneH * .30, C.accent);
        label(c, '✕ CUTS IN — THE CALLER WAS ONLY BREATHING', fx + 8, y2, C.accent);
      }

      /* ── lane 3 — the model ── */
      label(c, 'END-OF-UTTERANCE MODEL', 0, laneH * 2.02, C.dim);
      var base = y3 + laneH * .56, span = laneH * .56;

      c.strokeStyle = C.line; c.setLineDash([3, 4]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, base - span * .72); c.lineTo(W, base - span * .72); c.stroke();
      c.setLineDash([]);
      label(c, 'THRESHOLD', W - 60, base - span * .72 - 8, C.dim, 8);

      var steps = Math.max(1, Math.floor((now / dur) * 240));
      c.beginPath(); c.moveTo(0, base);
      for (var k = 0; k <= steps; k++) {
        var tk = (k / 240) * dur;
        c.lineTo(X(tk), base - eou.conf(tk, p) * span);
      }
      c.lineTo(X((steps / 240) * dur), base);
      c.closePath();
      c.globalAlpha = .16; c.fillStyle = C.accent; c.fill(); c.globalAlpha = 1;

      c.strokeStyle = C.accent; c.lineWidth = 2; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath();
      for (var j = 0; j <= steps; j++) {
        var tj = (j / 240) * dur, yj = base - eou.conf(tj, p) * span;
        j === 0 ? c.moveTo(X(tj), yj) : c.lineTo(X(tj), yj);
      }
      c.stroke();

      if (!wrong && now >= p.eouAt) {
        var ex = X(p.eouAt);
        tick(c, ex, y3 + laneH * .04, base, C.accent);
        label(c, '✓ AGENT REPLIES', ex + 8, y3 + laneH * .22, C.accent);
      }

      /* ── readout ── */
      var g1e = p.segs[0].t + p.segs[0].d;
      if (now < g1e)                       read('caller speaking — fragment one');
      else if (now < p.fire)               read('a gap · is that the end, or a breath?');
      else if (wrong && now < p.fire + .9) read('the fixed timeout fired — the agent is talking over them');
      else if (now < p.segs[1].t)          read('fixed timeout already cut in · the model held');
      else if (now < p.segs[2].t)          read('fragment two — they were not finished');
      else if (now < p.eouAt)              read('fragment three · confidence still under threshold');
      else                                 read('genuinely finished — only now does the agent answer');
    }
  };

  /* ═══════════════════════════════════════════════════════
     DEMO 4 — DECODING: one token at a time

     The sentence the agent says in the hero, built the way the
     model actually builds it: a distribution each step, one
     commitment, then the next distribution.
     ═══════════════════════════════════════════════════════ */
  var STEPS = [
    { tok: 'Aapki',    c: [['Aapki', .62], ['Aapka', .21], ['Sir', .09], ['Ji', .05], ['Haan', .03]] },
    { tok: 'next',     c: [['next', .54], ['agli', .27], ['EMI', .11], ['payment', .05], ['due', .03]] },
    { tok: 'EMI',      c: [['EMI', .81], ['kist', .09], ['installment', .05], ['amount', .03], ['loan', .02]] },
    { tok: '12',       c: [['12', .47], ['15', .19], ['10', .14], ['5', .12], ['20', .08]] },
    { tok: 'December', c: [['December', .73], ['Dec', .12], ['tareekh', .08], ['ko', .04], ['tak', .03]] },
    { tok: 'ko',       c: [['ko', .69], ['tak', .17], ['se', .07], ['par', .04], ['ke', .03]] },
    { tok: 'due',      c: [['due', .86], ['pending', .07], ['baaki', .04], ['deni', .02], ['payable', .01]] },
    { tok: 'hai',      c: [['hai', .91], ['hogi', .05], ['thi', .02], ['hain', .01], ['h', .01]] },
    { tok: '.',        c: [['.', .88], ['।', .07], ['!', .03], [',', .01], ['?', .01]] }
  ];
  var STEP_MS = 620;

  var tokens = {
    dur: function () { return (STEPS.length * STEP_MS + 1600) / 1000; },
    schedule: function () { return []; },
    draw: function (c, W, H, t, dur, read) {
      var now = clamp(t, 0, dur);
      var idx = Math.min(STEPS.length - 1, Math.floor((now * 1000) / STEP_MS));
      var within = clamp(((now * 1000) % STEP_MS) / STEP_MS, 0, 1);
      var finished = (now * 1000) >= STEPS.length * STEP_MS;

      /* ── left: the distribution for the token being chosen ── */
      var colW = Math.min(W * .46, 330);
      var step = STEPS[idx];
      var rowH = 20, top = H * .22;

      label(c, 'P( NEXT TOKEN )', 0, H * .10, C.dim);

      step.c.forEach(function (cand, i) {
        var y = top + i * (rowH + 7);
        var chosen = i === 0;
        var grow = chosen ? ease(clamp(within * 2.4, 0, 1)) : 1;
        var w = Math.max(2, cand[1] * (colW - 86) * grow);

        /* the bar */
        c.fillStyle = chosen ? C.accent : C.dim;
        c.globalAlpha = chosen ? (finished ? .9 : .45 + within * .55) : .33;
        rr(c, 74, y, w, rowH - 7, 2);
        c.globalAlpha = 1;

        /* candidate text, right-aligned into a fixed gutter */
        c.font = '500 11px ui-monospace, "JetBrains Mono", Menlo, monospace';
        c.textBaseline = 'middle';
        c.textAlign = 'right';
        c.fillStyle = chosen ? C.text : C.dim;
        c.fillText(cand[0].length > 10 ? cand[0].slice(0, 9) + '…' : cand[0], 68, y + (rowH - 7) / 2);
        c.textAlign = 'left';

        label(c, (cand[1] * 100).toFixed(0).padStart(2, ' ') + '%',
              74 + w + 7, y + (rowH - 7) / 2, chosen ? C.accent : C.dim, 9);
      });

      /* ── right: the sentence, as it commits ── */
      var sx = colW + Math.min(W * .08, 54);
      label(c, 'COMMITTED', sx, H * .10, C.dim);

      var px = sx, py = H * .26, lineH = 26;
      c.font = '500 14px ui-monospace, "JetBrains Mono", Menlo, monospace';
      c.textBaseline = 'middle';

      for (var k = 0; k < STEPS.length; k++) {
        if (k > idx) break;
        var txt = STEPS[k].tok;
        var w2 = c.measureText(txt).width;
        if (px + w2 + 10 > W) { px = sx; py += lineH; }

        var isNew = k === idx && !finished;
        if (isNew) {
          c.globalAlpha = .18; c.fillStyle = C.accent;
          rr(c, px - 4, py - 11, w2 + 8, 22, 2);
          c.globalAlpha = 1;
        }
        c.fillStyle = isNew ? C.accent : C.text;
        c.font = '500 14px ui-monospace, "JetBrains Mono", Menlo, monospace';
        c.fillText(txt, px, py);
        px += w2 + (txt === '.' ? 2 : 9);
      }

      /* the caret, while it is still going */
      if (!finished && Math.floor(now * 2.4) % 2 === 0) {
        c.fillStyle = C.accent;
        c.fillRect(px + 1, py - 9, 2, 18);
      }

      /* ── the budget bar along the bottom ── */
      var by = H - 16;
      c.fillStyle = C.line;
      c.fillRect(sx, by, W - sx, 1);
      var spent = clamp((now * 1000) / (STEPS.length * STEP_MS), 0, 1);
      c.fillStyle = C.accent;
      c.globalAlpha = .8;
      rr(c, sx, by - 2, (W - sx) * spent, 4, 2);
      c.globalAlpha = 1;
      label(c, 'TOKENS ' + Math.min(idx + 1, STEPS.length) + '/' + STEPS.length, sx, by - 16, C.dim, 9);

      if (finished) read('committed · the whole sentence, one token at a time');
      else read('step ' + (idx + 1) + ' · chose “' + step.tok + '” at ' +
                (step.c[0][1] * 100).toFixed(0) + '%');
    }
  };

  var KINDS = { vad: vad, barge: barge, eou: eou, tokens: tokens };

  /* ═══════════════════════════════════════════════════════
     runner
     ═══════════════════════════════════════════════════════ */
  Array.prototype.slice.call(document.querySelectorAll('canvas[data-demo]')).forEach(function (canvas) {
    var name = canvas.dataset.demo;
    var kind = KINDS[name];
    if (!kind || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var readEl = document.querySelector('[data-read="' + name + '"]');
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
      if (!running) paint(0);
    }
    function paint(t) {
      ctx.clearRect(0, 0, W, H);
      kind.draw(ctx, W, H, t, kind.dur(), read, wrongMode);
    }
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);

    var t0 = null, raf = null, running = false, wrongMode = false, played = false;

    function schedule() {
      var v = V();
      if (!v || !v.enabled) return;
      v.stopAll();
      kind.schedule(wrongMode).forEach(function (ev) {
        var h = v.play(ev.clip, ev.at);
        if (h && ev.stopAt !== undefined) {
          window.setTimeout(function () { h.stop(); }, ev.stopAt * 1000);
        }
      });
      played = true;
    }

    function frame(now) {
      if (t0 === null) { t0 = now; schedule(); }
      var dur = kind.dur();
      var el = (now - t0) / 1000;

      paint(el);

      if (!running) return;
      if (el > dur + 0.8) { t0 = null; lastRead = ''; wrongMode = false; }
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
      var v = V(); if (v && played) { v.stopAll(); played = false; }
    }
    function restart(wrong) {
      stop();
      wrongMode = !!wrong;
      lastRead = '';
      play();
    }

    var btn = document.querySelector('[data-replay="' + name + '"]');
    if (btn) btn.addEventListener('click', function () { restart(false); });

    var wrongBtn = document.querySelector('[data-wrong="' + name + '"]');
    if (wrongBtn) wrongBtn.addEventListener('click', function () { restart(true); });

    /* redraw once the real peaks land, so the shapes swap in */
    if (V()) V().ready().then(function () { if (!running) paint(0); }).catch(function () {});

    if (reduce) {
      paint(kind.dur());
      if (btn) btn.hidden = true;
      if (wrongBtn) wrongBtn.hidden = true;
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
