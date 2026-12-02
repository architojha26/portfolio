/* ═══════════════════════════════════════════════════════════
   Archit Ojha — portfolio behaviour
   Progressive enhancement only: the page is complete without it.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var root   = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── theme ──────────────────────────────────────────────── */
  var THEME_KEY = 'ao-theme';

  function readTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
  }
  function writeTheme(v) {
    try { localStorage.setItem(THEME_KEY, v); } catch (e) { /* private mode */ }
  }

  var saved = readTheme();
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);

  var toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      writeTheme(next);
      toggle.setAttribute('aria-label',
        next === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    });
  }

  /* ── scroll progress + sticky nav ───────────────────────── */
  var bar = document.getElementById('scrollProgress');
  var nav = document.getElementById('nav');
  var ticking = false;

  function onScroll() {
    var y   = window.scrollY || window.pageYOffset;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
    if (nav) nav.classList.toggle('is-stuck', y > 12);
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ── reveal on enter ────────────────────────────────────── */
  var revealables = document.querySelectorAll('.reveal');

  revealables.forEach(function (el) {
    if (el.dataset.delay) el.style.setProperty('--d', el.dataset.delay);
  });

  if (reduce || !('IntersectionObserver' in window)) {
    revealables.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    revealables.forEach(function (el) { io.observe(el); });
  }

  /* ── the turn: pipeline stages ──────────────────────────── */
  var tabs   = Array.prototype.slice.call(document.querySelectorAll('.stage'));
  var snavs  = Array.prototype.slice.call(document.querySelectorAll('.snav'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var hint   = document.querySelector('.turn__hint');
  var current = 0;

  function select(i, focus) {
    current = i;
    tabs.forEach(function (tab, n) {
      var on = n === i;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    snavs.forEach(function (s2, n) {
      s2.classList.toggle('is-active', n === i);
      s2.setAttribute('aria-pressed', n === i ? 'true' : 'false');
    });
    panels.forEach(function (panel, n) {
      panel.hidden = n !== i;
      panel.classList.toggle('is-active', n === i);
    });
    if (focus && tabs[i]) tabs[i].focus();
  }

  var auto = null;
  function stopAuto() {
    if (auto) { window.clearInterval(auto); auto = null; }
    if (hint) hint.style.opacity = '0';
  }
  function startAuto() {
    if (auto || reduce) return;
    auto = window.setInterval(function () {
      select((current + 1) % tabs.length, false);
    }, 3600);
  }

  if (tabs.length && panels.length) {
    select(0, false);

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { stopAuto(); select(i, false); });
      tab.addEventListener('mouseenter', function () { stopAuto(); select(i, false); });

      tab.addEventListener('keydown', function (e) {
        var i2 = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') i2 = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') i2 = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') i2 = 0;
        else if (e.key === 'End') i2 = tabs.length - 1;
        if (i2 === null) return;
        e.preventDefault();
        stopAuto();
        select(i2, true);
      });
    });

    snavs.forEach(function (s2, i) {
      s2.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      s2.addEventListener('click', function () { stopAuto(); select(i, false); });
    });

    /* Cycle the stages while the hero pipeline is on screen, so the page
       shows what it can do. Stop for good once the reader reaches the
       stack section — nobody wants the paragraph swapped mid-sentence. */
    if (!reduce) {
      startAuto();

      var stack = document.getElementById('stack');
      if (stack && 'IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) stopAuto();
          });
        }, { rootMargin: '0px 0px -35% 0px' }).observe(stack);
      }

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stopAuto();
      });
    } else if (hint) {
      hint.style.opacity = '0';
    }
  }

  /* ── misc ───────────────────────────────────────────────── */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = String(new Date().getFullYear());
})();
