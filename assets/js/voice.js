/* ═══════════════════════════════════════════════════════════
   voice.js — the demo audio.

   Six short lines, generated with Cartesia from the script in
   tools/generate_voices.py. Synthetic, both sides: the borrower
   is an agent too. No real call is on this page.

   The clips are decoded once, trimmed to where speech actually
   starts and stops, and reduced to a peak array per clip. The
   demos draw from those peaks — so the shape on the canvas is
   the shape of the audio you are hearing, not a decoration that
   happens to wobble.

   Everything is silent until the visitor asks for sound.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NAMES = ['caller-a', 'caller-b', 'caller-c', 'caller-interrupt', 'agent-reply', 'agent-long'];
  var BUCKETS = 420;           /* peak resolution per clip */
  var TRIM = 0.015;            /* amplitude below this counts as silence */
  var KEY = 'ao-sound';

  var ctx = null, master = null, phone = null;
  var clips = {};              /* name -> { buffer, start, end, dur, peaks } */
  var live = [];               /* currently playing sources */
  var loading = null;

  function makeCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    /* a phone line is a band-pass and not much else; running the clips
       through one is most of why a call sounds like a call */
    phone = ctx.createBiquadFilter();
    phone.type = 'bandpass';
    phone.frequency.value = 1600;
    phone.Q.value = 0.7;
    phone.connect(master);

    return ctx;
  }

  function analyse(buffer) {
    var ch = buffer.getChannelData(0);
    var n = ch.length;

    var s = 0, e = n - 1;
    while (s < n && Math.abs(ch[s]) < TRIM) s++;
    while (e > s && Math.abs(ch[e]) < TRIM) e--;
    if (e <= s) { s = 0; e = n - 1; }

    var span = e - s;
    var peaks = new Float32Array(BUCKETS);
    var per = Math.max(1, Math.floor(span / BUCKETS));
    var max = 0;

    for (var b = 0; b < BUCKETS; b++) {
      var from = s + b * per, to = Math.min(e, from + per), p = 0;
      for (var i = from; i < to; i++) {
        var v = ch[i] < 0 ? -ch[i] : ch[i];
        if (v > p) p = v;
      }
      peaks[b] = p;
      if (p > max) max = p;
    }
    if (max > 0) for (var k = 0; k < BUCKETS; k++) peaks[k] /= max;

    return {
      buffer: buffer,
      start: s / buffer.sampleRate,
      end: e / buffer.sampleRate,
      dur: (e - s) / buffer.sampleRate,
      peaks: peaks
    };
  }

  function load() {
    if (loading) return loading;
    var c = makeCtx();
    if (!c) return (loading = Promise.reject(new Error('no web audio')));

    loading = Promise.all(NAMES.map(function (name) {
      return fetch('assets/audio/' + name + '.mp3')
        .then(function (r) {
          if (!r.ok) throw new Error(name + ': ' + r.status);
          return r.arrayBuffer();
        })
        .then(function (buf) {
          return new Promise(function (res, rej) {
            /* the callback form, because Safari still wants it */
            c.decodeAudioData(buf, res, rej);
          });
        })
        .then(function (decoded) { clips[name] = analyse(decoded); });
    })).then(function () { return clips; });

    return loading;
  }

  var api = {
    enabled: false,
    names: NAMES,

    /* resolves once every clip is decoded; demos wait on this before
       switching from their drawn shapes to the real ones */
    ready: function () { return load(); },

    has: function (name) { return !!clips[name]; },
    peaks: function (name) { return clips[name] && clips[name].peaks; },
    dur: function (name) { return clips[name] ? clips[name].dur : 0; },

    /* play the speech portion of a clip, `delay` seconds from now */
    play: function (name, delay) {
      if (!api.enabled || !ctx || !clips[name]) return null;
      var c = clips[name];
      var src = ctx.createBufferSource();
      src.buffer = c.buffer;

      var g = ctx.createGain();
      g.gain.value = 1;
      src.connect(g).connect(phone);

      var at = ctx.currentTime + Math.max(0, delay || 0);
      src.start(at, c.start, c.dur + 0.05);

      var handle = {
        node: src,
        gain: g,
        /* an interruption is abrupt, but not a click */
        stop: function () {
          try {
            g.gain.cancelScheduledValues(ctx.currentTime);
            g.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
            src.stop(ctx.currentTime + 0.06);
          } catch (e) {}
        }
      };
      src.onended = function () {
        var i = live.indexOf(handle);
        if (i >= 0) live.splice(i, 1);
      };
      live.push(handle);
      return handle;
    },

    stopAll: function () {
      live.slice().forEach(function (h) { h.stop(); });
      live.length = 0;
    }
  };

  /* ── the toggle ─────────────────────────────────────────── */
  function save(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} }
  function saved()  { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }

  var btn = document.getElementById('soundToggle');

  function paint() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', api.enabled ? 'true' : 'false');
    btn.setAttribute('aria-label', api.enabled ? 'Turn sound off' : 'Turn sound on');
    btn.classList.toggle('is-on', api.enabled);
    document.documentElement.classList.toggle('sound-on', api.enabled);
  }

  function enable(on) {
    makeCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    api.enabled = on;
    master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.06);
    if (!on) api.stopAll();
    else load();
    save(on);
    paint();
  }

  if (btn) {
    btn.addEventListener('click', function () { enable(!api.enabled); });

    /* a remembered preference still needs a gesture before a browser
       will let anything out of the speakers */
    if (saved()) {
      var arm = function () {
        window.removeEventListener('pointerdown', arm);
        window.removeEventListener('keydown', arm);
        enable(true);
      };
      window.addEventListener('pointerdown', arm);
      window.addEventListener('keydown', arm);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) api.stopAll();
  });

  /* decode early so the first play is instant, even while muted */
  if (window.requestIdleCallback) window.requestIdleCallback(function () { load().catch(function () {}); });
  else window.setTimeout(function () { load().catch(function () {}); }, 1200);

  paint();
  window.AOVoice = api;
})();
