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
  function readTheme()  { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } }
  function writeTheme(v){ try { localStorage.setItem(THEME_KEY, v); } catch (e) {} }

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

  /* ── split big headings into masked lines ───────────────── */
  /* Wrapping each visual line lets it rise from behind a mask.
     Done after fonts settle so the line breaks are the real ones. */
  function splitLines(el) {
    if (el.dataset.split) return;
    var html = el.innerHTML;
    el.dataset.original = html;

    /* wrap every word so we can measure where lines actually break */
    var words = html.split(/(\s+)/).map(function (tok) {
      return /^\s+$/.test(tok) ? tok : '<i class="w">' + tok + '</i>';
    }).join('');
    el.innerHTML = words;

    var ws = Array.prototype.slice.call(el.querySelectorAll('i.w'));
    if (!ws.length) { el.innerHTML = html; return; }

    var lines = [], top = null, cur = [];
    ws.forEach(function (w) {
      var t = Math.round(w.offsetTop);
      if (top === null) top = t;
      if (Math.abs(t - top) > 4) { lines.push(cur); cur = []; top = t; }
      cur.push(w);
    });
    if (cur.length) lines.push(cur);

    el.innerHTML = lines.map(function (line, i) {
      var text = line.map(function (w) { return w.innerHTML; }).join(' ');
      return '<span class="ln"><span style="--i:' + i + '">' + text + '</span></span>';
    }).join('');
    el.dataset.split = '1';
  }

  var headings = Array.prototype.slice.call(document.querySelectorAll('[data-lines]'));
  function doSplit() {
    if (reduce) return;
    headings.forEach(function (el) {
      splitLines(el);
      /* if it was already on screen when the fonts landed, don't
         leave it sitting behind its own mask */
      if (isSeen(el)) el.classList.add('is-in');
    });
  }

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(doSplit);
  else window.addEventListener('load', doSplit);

  /* re-split on resize, since the line breaks move */
  var rt = null;
  window.addEventListener('resize', function () {
    if (reduce) return;
    window.clearTimeout(rt);
    rt = window.setTimeout(function () {
      headings.forEach(function (el) {
        if (!el.dataset.original) return;
        el.innerHTML = el.dataset.original;
        delete el.dataset.split;
        splitLines(el);
        if (isSeen(el)) el.classList.add('is-in');
      });
    }, 220);
  }, { passive: true });

  function isSeen(el) {
    var r = el.getBoundingClientRect();
    return r.top < window.innerHeight && r.bottom > 0;
  }

  /* ── count-up numbers ───────────────────────────────────── */
  function countUp(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';

    var to     = parseFloat(el.dataset.count);
    var dp     = parseInt(el.dataset.dp || '0', 10);
    var prefix = el.dataset.prefix || '';
    var suffix = el.dataset.suffix || '';
    if (isNaN(to)) return;

    if (reduce) { el.textContent = prefix + to.toFixed(dp) + suffix; return; }

    var dur = 1500, t0 = null;
    function step(now) {
      if (t0 === null) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);              /* ease-out cubic */
      el.textContent = prefix + (to * e).toFixed(dp) + suffix;
      if (p < 1) window.requestAnimationFrame(step);
      else el.textContent = prefix + to.toFixed(dp) + suffix;
    }
    window.requestAnimationFrame(step);
  }

  /* ── scramble-in text (it decodes, like a transcript) ───── */
  /* Every character gets its own box, locked to the width of the letter
     that will land there. Substituted glyphs are wider than letters, and
     without this the line reflows — and a headline that jumps to a second
     line and back while it resolves looks broken, because it is. */
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>*+';

  function scramble(el) {
    if (reduce || el.dataset.scrambled) return;
    el.dataset.scrambled = '1';

    var text = el.textContent;
    var chars = Array.prototype.slice.call(text);

    /* lay the final text out in per-character boxes and measure it */
    el.textContent = '';
    var cells = chars.map(function (ch) {
      var span = document.createElement('span');
      span.className = 'sc';
      if (/\s|\u00a0/.test(ch)) {
        span.textContent = ch;
        span.dataset.fixed = '1';
      } else {
        span.textContent = ch;
      }
      el.appendChild(span);
      return { el: span, ch: ch, fixed: /\s|\u00a0/.test(ch) };
    });

    cells.forEach(function (c) {
      if (c.fixed) return;
      var w = c.el.getBoundingClientRect().width;
      c.el.style.width = w.toFixed(2) + 'px';
      c.el.style.display = 'inline-block';
      c.el.style.textAlign = 'center';
    });

    var frames = 0;
    (function tick() {
      var done = true;
      cells.forEach(function (c, i) {
        if (c.fixed) return;
        var at = i * 1.7;
        if (frames > at + 6) { c.el.textContent = c.ch; return; }
        c.el.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
        done = false;
      });
      frames++;
      if (done) cells.forEach(function (c) { c.el.textContent = c.ch; });
      else window.setTimeout(tick, 44);
    })();
  }

  /* ── reveal on enter ────────────────────────────────────── */
  var revealables = document.querySelectorAll('.reveal');
  revealables.forEach(function (el) {
    if (el.dataset.delay) el.style.setProperty('--d', el.dataset.delay);
  });

  function enter(el) {
    el.classList.add('is-in');
    el.querySelectorAll('[data-count]').forEach(countUp);
    if (el.hasAttribute('data-count')) countUp(el);
    if (el.hasAttribute('data-scramble')) scramble(el);
  }

  if (reduce || !('IntersectionObserver' in window)) {
    revealables.forEach(enter);
    document.querySelectorAll('[data-count]').forEach(countUp);
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        enter(entry.target);
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealables.forEach(function (el) { io.observe(el); });

    /* headings live outside .reveal blocks sometimes */
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io2.unobserve(e.target);
      });
    }, { threshold: 0.2 });
    headings.forEach(function (el) { io2.observe(el); });
  }

  /* ── magnetic buttons ───────────────────────────────────── */
  if (!reduce && window.matchMedia('(hover:hover)').matches) {
    document.querySelectorAll('.magnet').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        var dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.transform = 'translate(' + (dx * 9).toFixed(1) + 'px,' + (dy * 7 - 2).toFixed(1) + 'px)';
      });
      el.addEventListener('mouseleave', function () { el.style.transform = ''; });
    });
  }

  /* ── pipeline: hero track jumps, stack pills select ─────── */
  var tabs   = Array.prototype.slice.call(document.querySelectorAll('.stage'));
  var snavs  = Array.prototype.slice.call(document.querySelectorAll('.snav'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var hint   = document.querySelector('.turn__hint');

  function select(i, focus) {
    tabs.forEach(function (tab, n) {
      tab.setAttribute('aria-selected', n === i ? 'true' : 'false');
      tab.tabIndex = n === i ? 0 : -1;
    });
    snavs.forEach(function (s, n) {
      s.classList.toggle('is-active', n === i);
      s.setAttribute('aria-pressed', n === i ? 'true' : 'false');
    });
    panels.forEach(function (panel, n) {
      panel.hidden = n !== i;
      panel.classList.toggle('is-active', n === i);
    });
    if (focus && snavs[i]) snavs[i].focus();
  }

  if (tabs.length && panels.length) {
    select(0, false);

    /* the hero track is a live readout of the running turn —
       clicking a stage takes you to the prose for it */
    tabs.forEach(function (tab, i) {
      /* the hero track scrubs the turn to that stage (turn.js) and quietly
         arms the matching panel for when the reader gets there */
      tab.addEventListener('click', function () {
        tabs.forEach(function (t2, n) { t2.classList.toggle('is-picked', n === i); });
        select(i, false);
        if (hint) hint.style.opacity = '0';
      });
    });

    snavs.forEach(function (s, i) {
      s.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      s.addEventListener('click', function () { select(i, false); });
      s.addEventListener('keydown', function (e) {
        var j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % snavs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + snavs.length) % snavs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = snavs.length - 1;
        if (j === null) return;
        e.preventDefault();
        select(j, true);
      });
    });
  }

  /* ── boot: the screen comes up ──────────────────────────── */
  if (!reduce) {
    root.classList.add('booting');
    var sweep = document.createElement('div');
    sweep.className = 'boot';
    document.body.appendChild(sweep);
    window.setTimeout(function () {
      sweep.remove();
      root.classList.remove('booting');
    }, 1000);
  }

  /* ── scope cursor ───────────────────────────────────────── */
  /* A crosshair with a readout. On an instrument the pointer tells you
     where you are, so here it reads the position as a share of the page
     and of the turn. Pointer devices only — it is meaningless on touch. */
  if (!reduce && window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
    var xh = document.createElement('div');
    xh.className = 'xhair';
    xh.setAttribute('aria-hidden', 'true');
    xh.innerHTML = '<span class="xhair__v"></span><span class="xhair__h"></span><span class="xhair__r mono"></span>';
    document.body.appendChild(xh);

    var xv = xh.querySelector('.xhair__v');
    var xhz = xh.querySelector('.xhair__h');
    var xr = xh.querySelector('.xhair__r');
    var mx = 0, my = 0, pending = false;

    function paintX() {
      pending = false;
      xv.style.left = mx + 'px';
      xhz.style.top = my + 'px';
      xr.style.left = mx + 'px';
      xr.style.top = my + 'px';

      /* inside the hero track the useful number is how far through the
         turn you are; everywhere else it is where you are on the page */
      var track = document.querySelector('.scrub');
      var pin = document.querySelector('.scrub__pin');
      var label, pct;

      if (track && pin) {
        var span = track.offsetHeight - pin.offsetHeight;
        var into = -track.getBoundingClientRect().top;
        if (span > 0 && into >= 0 && into <= span) {
          pct = (into / span) * 100;
          label = 'TURN';
        }
      }
      if (label === undefined) {
        var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        pct = (window.scrollY / max) * 100;
        label = 'PAGE';
      }

      xr.textContent = label + ' ' + String(Math.round(pct)).padStart(2, '0') + '%  ' +
                       String(Math.round((mx / window.innerWidth) * 100)).padStart(2, '0') + ',' +
                       String(Math.round((my / window.innerHeight) * 100)).padStart(2, '0');
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      mx = e.clientX; my = e.clientY;
      xh.classList.add('is-on');
      if (!pending) { pending = true; window.requestAnimationFrame(paintX); }
    }, { passive: true });

    window.addEventListener('pointerleave', function () { xh.classList.remove('is-on'); });
    window.addEventListener('scroll', function () {
      if (!pending && xh.classList.contains('is-on')) { pending = true; window.requestAnimationFrame(paintX); }
    }, { passive: true });
  }

  /* ── the work index opens ───────────────────────────────── */
  document.querySelectorAll('.idx__row').forEach(function (row) {
    var panelEl = document.getElementById(row.getAttribute('aria-controls'));
    if (!panelEl) return;
    row.addEventListener('click', function () {
      var open = row.getAttribute('aria-expanded') === 'true';
      /* one at a time — an index of everything open at once is a page */
      document.querySelectorAll('.idx__row[aria-expanded="true"]').forEach(function (other) {
        if (other === row) return;
        other.setAttribute('aria-expanded', 'false');
        var p2 = document.getElementById(other.getAttribute('aria-controls'));
        if (p2) p2.hidden = true;
      });
      row.setAttribute('aria-expanded', open ? 'false' : 'true');
      panelEl.hidden = open;
    });
  });

  /* ── copy the address ───────────────────────────────────── */
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var text = b.dataset.copy;
      var done = function () {
        var was = b.textContent;
        b.textContent = 'copied';
        b.classList.add('is-done');
        window.setTimeout(function () { b.textContent = was; b.classList.remove('is-done'); }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        /* older Safari, and anywhere the permission is refused */
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) {}
        ta.remove();
      }
    });
  });

  /* ── misc ───────────────────────────────────────────────── */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = String(new Date().getFullYear());
})();
