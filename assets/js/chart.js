/* ═══════════════════════════════════════════════════════════
   chart.js — the growth comparison.

   Two real measurements, drawn as an emphasis chart: today in
   the accent, the starting point recessive. The numbers are
   authored in the <table> in the markup, so the page is correct
   and readable with JavaScript switched off; this only draws
   what the table already says.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var table = document.getElementById('chartTable');
  var plot  = document.getElementById('chartPlot');
  var fig   = document.querySelector('.chart');
  if (!table || !plot || !fig) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── read the data out of the markup ────────────────────── */
  var rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr')).map(function (tr) {
    return {
      name:     tr.querySelector('th').textContent.trim(),
      detail:   tr.querySelector('td').textContent.trim(),
      value:    Number(tr.dataset.value),
      label:    tr.dataset.label,
      emphasis: tr.hasAttribute('data-emphasis')
    };
  });
  if (!rows.length) return;

  var max = Math.max.apply(null, rows.map(function (r) { return r.value; }));

  /* ── build the bars ─────────────────────────────────────── */
  rows.forEach(function (r) {
    var row = document.createElement('div');
    row.className = 'bar' + (r.emphasis ? ' bar--on' : '');
    row.tabIndex = 0;
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', r.name + ': ' + r.detail + ' calls per day');

    var head = document.createElement('p');
    head.className = 'bar__name mono';
    head.textContent = r.name;

    var track = document.createElement('div');
    track.className = 'bar__track';

    var fill = document.createElement('span');
    fill.className = 'bar__fill';
    fill.style.setProperty('--pct', (r.value / max * 100).toFixed(2) + '%');

    var val = document.createElement('span');
    val.className = 'bar__val';
    val.textContent = r.label;

    track.appendChild(fill);
    row.appendChild(head);
    row.appendChild(track);
    row.appendChild(val);
    plot.appendChild(row);

    /* hover / focus readout */
    function show() {
      tip.textContent = r.name + ' — ' + r.detail + ' calls per day';
      tip.hidden = false;
      row.classList.add('is-hover');
    }
    function hide() { tip.hidden = true; row.classList.remove('is-hover'); }
    row.addEventListener('mouseenter', show);
    row.addEventListener('mouseleave', hide);
    row.addEventListener('focus', show);
    row.addEventListener('blur', hide);
  });

  var tip = document.createElement('p');
  tip.className = 'chart__tip';
  tip.hidden = true;
  plot.appendChild(tip);

  /* ── grow the bars when the chart is reached ────────────── */
  function grow() { plot.classList.add('is-grown'); }

  if (reduce || !('IntersectionObserver' in window)) grow();
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        grow();
        io.disconnect();
      });
    }, { threshold: 0.3 });
    io.observe(plot);
  }

  /* ── table toggle ───────────────────────────────────────── */
  var toggle = document.querySelector('.chart__toggle');
  if (toggle) {
    table.classList.add('is-collapsed');
    toggle.addEventListener('click', function () {
      var open = table.classList.toggle('is-open');
      table.classList.toggle('is-collapsed', !open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'hide table' : 'table';
    });
  }
})();
