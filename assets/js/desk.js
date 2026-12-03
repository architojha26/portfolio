/* ═══════════════════════════════════════════════════════════
   desk.js — the desk is the navigation.

   Everything on it is something he actually did, and clicking
   it takes you to the part of the page that says so. One
   metaphor, used for the layout and the navigation both, which
   is the only thing that stops an illustration being decoration.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var svg = document.querySelector('svg.desk');
  if (!svg) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* what each object says when you reach for it */
  var NOTES = {
    terminal: ['Training run', 'Small language models, fine-tuned for one job. SFT, LoRA, DPO, RLHF, RLAIF, RLVR — whichever the problem actually needs.'],
    keyboard: ['Where it gets written', 'Python, mostly. The training code, the evals, and the service that has to survive the result.'],
    phone:    ['The handset', 'Voice activity, end-of-utterance, pause models, barge-in. Knowing when you have finished speaking is the hardest problem here, and it is mine.'],
    line:     ['The line', 'Telephony on FreeSWITCH, with dynamic routing that took the per-call cost down by a hundred percent. Plus the scheduling that decides who to dial and when.'],
    notebook: ['The budget', 'A conversational turn has about a second. Everything on this desk is a claim on it.'],
    gpu:      ['Self-hosted', 'Open models, run in controlled environments. Inference cost against latency against reliability, for workloads that never stop.'],
    meter:    ['Calls today', 'Around ten million a day. Under five hundred thousand when I joined in January 2025.'],
    receipt:  ['Before this', 'Two and a half years at NCR Voyix — analytics and cloud services for retail checkout. Sales up nine percent, paper receipts down forty.'],
    iit:      ['IIT Indore', 'B.Tech, Metallurgy Engineering and Materials Science, 2018–22. 9.25 CGPA, and a minor in Humanities.'],
    chai:     ['Bengaluru', 'Where the calls are built. The chai is not optional.'],
    lamp:     ['Still on', 'The calls run all day and all night, which means so does everything that carries them.']
  };

  /* ── the readout panel beside the desk ──────────────────── */
  var panel = document.createElement('div');
  panel.className = 'deskNote';
  panel.hidden = true;
  panel.innerHTML = '<p class="deskNote__k mono"></p>' +
                    '<p class="deskNote__t"></p>' +
                    '<p class="deskNote__go mono" hidden>click again to go there &rarr;</p>';
  svg.parentNode.appendChild(panel);

  var kEl = panel.querySelector('.deskNote__k');
  var tEl = panel.querySelector('.deskNote__t');
  var gEl = panel.querySelector('.deskNote__go');

  var openOn = null;

  function show(name, go) {
    var n = NOTES[name];
    if (!n) return;
    kEl.textContent = n[0];
    tEl.textContent = n[1];
    gEl.hidden = !go;
    panel.hidden = false;
    openOn = name;
  }
  function hide() { panel.hidden = true; openOn = null; }

  /* ── wiring ─────────────────────────────────────────────── */
  var objs = Array.prototype.slice.call(svg.querySelectorAll('.obj'));

  objs.forEach(function (g) {
    var name = g.dataset.obj;
    var go = g.dataset.go;

    function reach() { show(name, !!go); }

    function take() {
      /* first touch reads it out; a second one travels */
      if (openOn === name && go) {
        var sec = document.getElementById(go);
        if (sec) {
          sec.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          hide();
        }
        return;
      }
      show(name, !!go);
    }

    g.addEventListener('mouseenter', reach);
    g.addEventListener('focus', reach);
    g.addEventListener('click', take);
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); take(); }
    });
  });

  svg.addEventListener('mouseleave', function () {
    /* keep whatever was clicked; only clear a hover */
    if (!openOn) return;
    var kept = svg.querySelector('.obj.is-held');
    if (!kept) hide();
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
})();
