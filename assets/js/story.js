/* ═══════════════════════════════════════════════════════════
   story.js — press play and I'll tell you myself.

   Nine narrated beats, one audio file each. The page is the
   slideshow: each beat names a section to be looking at and a
   thing to do when it gets there, and the tour moves when the
   sentence does. Captions run underneath for anyone who can't
   or won't turn the sound on.

   The voice is synthetic, generated from tools/generate_voices.py.
   That is the point: this is the craft, demonstrating itself.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CHAPTERS = [
    { id: 'story-01', at: 'top',      text: "I'm Archit Ojha. I build voice agents. The kind that call you about a loan, and expect you to talk back." },
    { id: 'story-02', at: 'scale',    text: "When I joined Knowl, the platform was placing under half a million calls a day. Today it runs around ten million.", act: 'counters' },
    { id: 'story-03', at: 'scale',    text: "I didn't scale that alone. But most of what makes the number possible is the part I own." },
    { id: 'story-04', at: 'stack',    text: "We started the way everyone starts, stitching other people's pieces together. That works until it doesn't. So I built ours instead. One integrated system, rather than a framework's seams.", act: 'stage:0' },
    { id: 'story-05', at: 'stack',    text: "The telephony belonged to a vendor, and it was expensive. I rebuilt it on FreeSWITCH, and took the per-call cost down by a hundred percent.", act: 'stage:4' },
    { id: 'story-06', at: 'model',    text: "The model that carries the conversation, I train myself. Small ones, fine-tuned for one job, so the answer comes back in four hundred milliseconds instead of two seconds. On a phone call, that difference is the whole product." },
    { id: 'story-07', at: 'how',      text: "And the hardest problem isn't the model at all. It's knowing when you've finished speaking. A pause isn't an ending. People stop to think, to read a number off a card. A timer can't tell the difference. So I replaced the timer with models that can.", act: 'eou' },
    { id: 'story-08', at: 'work',     text: "Before this, two and a half years at NCR Voyix, building analytics for retail checkout. Before that, IIT Indore." },
    { id: 'story-09', at: 'contact',  text: "That's the short version. The rest of this page is the long one. And if you're building something that has to answer right now, I'd like to hear about it." }
  ];

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var btn   = document.getElementById('storyPlay');
  var panel = document.getElementById('storyBar');
  if (!btn || !panel) return;

  var capEl  = panel.querySelector('.story__cap');
  var fillEl = panel.querySelector('.story__fill');
  var numEl  = panel.querySelector('.story__n');
  var stopEl = panel.querySelector('.story__stop');

  /* ── audio ──────────────────────────────────────────────── */
  var els = {};
  function audioFor(id) {
    if (!els[id]) {
      var a = new Audio('assets/audio/' + id + '.mp3');
      a.preload = 'none';
      els[id] = a;
    }
    return els[id];
  }

  var idx = -1, playing = false, current = null, raf = null;

  /* ── what each beat does when it arrives ────────────────── */
  function go(where) {
    var el = document.getElementById(where);
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - 70;
    window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
  }

  function act(name) {
    if (!name) return;

    if (name === 'counters') {
      /* the figures are already wired to count when revealed; make sure
         they have been, in case the visitor started the tour from the top */
      document.querySelectorAll('#scale .reveal').forEach(function (r) { r.classList.add('is-in'); });
    }

    if (name.indexOf('stage:') === 0) {
      var n = Number(name.split(':')[1]);
      var pill = document.querySelectorAll('.snav')[n];
      if (pill) pill.click();
    }

    if (name === 'eou') {
      var replay = document.querySelector('[data-replay="eou"]');
      if (replay) window.setTimeout(function () { replay.click(); }, 900);
    }
  }

  /* ── transport ──────────────────────────────────────────── */
  function paint() {
    if (!playing || !current) return;
    var d = current.duration || 0;
    var p = d ? (current.currentTime / d) * 100 : 0;
    var whole = ((idx + (d ? current.currentTime / d : 0)) / CHAPTERS.length) * 100;
    fillEl.style.width = whole.toFixed(2) + '%';
    raf = window.requestAnimationFrame(paint);
  }

  function play(i) {
    if (i >= CHAPTERS.length) { stop(true); return; }
    idx = i;
    var ch = CHAPTERS[i];

    capEl.textContent = ch.text;
    numEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(CHAPTERS.length).padStart(2, '0');

    go(ch.at);
    act(ch.act);

    current = audioFor(ch.id);
    current.currentTime = 0;
    current.onended = function () { if (playing) play(i + 1); };
    var p = current.play();
    if (p && p.catch) {
      p.catch(function () {
        /* autoplay refused, or the file is missing — keep the captions
           moving so the tour still reads */
        window.setTimeout(function () { if (playing) play(i + 1); }, 4200);
      });
    }
  }

  function start() {
    if (playing) return;
    playing = true;
    document.documentElement.classList.add('story-on');
    panel.hidden = false;
    btn.setAttribute('aria-pressed', 'true');
    /* the narration owns the speakers while it runs */
    if (window.AOVoice) window.AOVoice.stopAll();
    play(0);
    raf = window.requestAnimationFrame(paint);
  }

  function stop(finished) {
    playing = false;
    if (current) { current.pause(); current.onended = null; }
    if (raf) { window.cancelAnimationFrame(raf); raf = null; }
    document.documentElement.classList.remove('story-on');
    btn.setAttribute('aria-pressed', 'false');
    if (finished) {
      capEl.textContent = 'That was the tour. Everything it mentioned is on this page.';
      fillEl.style.width = '100%';
      window.setTimeout(function () { if (!playing) panel.hidden = true; }, 5200);
    } else {
      panel.hidden = true;
    }
  }

  btn.addEventListener('click', function () { playing ? stop(false) : start(); });
  if (stopEl) stopEl.addEventListener('click', function () { stop(false); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && playing) stop(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && playing && current) current.pause();
    else if (!document.hidden && playing && current) current.play().catch(function () {});
  });

  /* a visitor who scrolls away has chosen to read instead */
  var away = 0;
  window.addEventListener('scroll', function () {
    if (!playing) return;
    window.clearTimeout(away);
  }, { passive: true });
})();
