/* ═══════════════════════════════════════════════════════════
   scene.js — if there is a real image, use it.

   Put a photograph or a render in assets/img/ and point
   <body data-scene="..."> at it; it then replaces the drawing as
   the thing the camera moves around. The camera, the film, the
   lighting beats and the narration all carry over — they address
   a rectangle, and they do not care whether it was drawn or
   photographed.

   With no data-scene, this does nothing and the drawing stays.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* Declared, not guessed. Probing three filenames meant two 404s in the
     console every time, for a file that is usually not there. Set it on
     <body data-scene="..."> when a scene exists. */
  var src = document.body.dataset.scene;
  if (!src) return;

  var probe = new Image();
  probe.onload = function () { if (probe.naturalWidth > 8) mount(probe, src); };
  probe.src = src;

  function mount(img, src) {
    var svg = document.querySelector('svg.desk');
    if (!svg) return;

    /* The camera drives an SVG viewBox. An <image> inside the same SVG
       inherits all of it for free — the flights, the push-ins, the
       portrait tightening — without touching the camera at all. */
    var W = 1386, H = 566, X = -210, Y = 46;          /* the drawing's frame */
    var ar = img.naturalWidth / img.naturalHeight;
    var iw = W, ih = W / ar;
    if (ih < H) { ih = H; iw = H * ar; }               /* cover, never letterbox */

    var ns = 'http://www.w3.org/2000/svg';
    var el = document.createElementNS(ns, 'image');
    el.setAttributeNS('http://www.w3.org/1999/xlink', 'href', src);
    el.setAttribute('href', src);
    el.setAttribute('x', (X + (W - iw) / 2).toFixed(1));
    el.setAttribute('y', (Y + (H - ih) / 2).toFixed(1));
    el.setAttribute('width', iw.toFixed(1));
    el.setAttribute('height', ih.toFixed(1));
    el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    el.setAttribute('class', 'scene-img');
    svg.insertBefore(el, svg.firstChild);

    document.documentElement.classList.add('has-scene');

    /* the hit areas stay — they are what the rooms hang off — but the
       drawing itself steps aside */
    svg.querySelectorAll('.obj .body, .shadows').forEach(function (n) {
      n.style.display = 'none';
    });
  }
})();
