/* ═══════════════════════════════════════════════════════════
   room3d.js — a real room, built out of code.

   Three.js, no models. Every object here is primitives pushed
   around: a desk from boxes, a CRT from a box and a curved
   screen, a lamp from a cone, a chair, a GPU, a mug. There is no
   .glb to download because there is no 3D artist — so the room
   is stylized rather than photographic, and leans on lighting
   and shadow to do the work modelling would otherwise do.

   The CRT is the point. Its screen is a live texture fed by the
   2D film, so ONE CALL plays inside the room, on the monitor,
   with the room lit by it.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!window.THREE) return;
  var host = document.getElementById('room3d');
  if (!host) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var T = window.THREE;

  /* ── palette, lifted off the page ───────────────────────── */
  var cs = getComputedStyle(document.documentElement);
  function css(n, f) { return (cs.getPropertyValue(n) || '').trim() || f; }
  var HOT  = new T.Color(css('--accent', '#FF3B1D'));
  var BONE = new T.Color(css('--text', '#F2EFE9'));
  var INK  = new T.Color(css('--ink', '#0A0A0C'));
  var WARM = new T.Color('#FFB020');

  /* ── stage ──────────────────────────────────────────────── */
  var scene = new T.Scene();
  scene.background = INK.clone();
  scene.fog = new T.Fog(INK.getHex(), 9, 26);

  var camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 1.85, 5.2);

  /* WebGL is not a given — some machines refuse it, some people turn it
     off. If it is not there we leave quietly and the drawn desk stays. */
  var renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    return;
  }
  if (!renderer || !renderer.getContext || !renderer.getContext()) return;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  host.appendChild(renderer.domElement);

  function size() {
    var r = host.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { window.setTimeout(size, 120); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }

  /* ── materials ──────────────────────────────────────────── */
  function matt(hex, rough, metal) {
    return new T.MeshStandardMaterial({
      color: new T.Color(hex), roughness: rough === undefined ? 0.85 : rough,
      metalness: metal === undefined ? 0.05 : metal
    });
  }
  var mWall  = matt('#15151A', 0.95, 0);
  var mFloor = matt('#101014', 0.9, 0.02);
  var mDesk  = matt('#241E18', 0.75, 0.05);
  var mBody  = matt('#1B1B20', 0.6, 0.15);
  var mDark  = matt('#0D0D10', 0.5, 0.3);
  var mMetal = matt('#3A3A42', 0.35, 0.8);

  function box(w, h, d, m, x, y, z) {
    var g = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    g.position.set(x, y, z);
    g.castShadow = true; g.receiveShadow = true;
    scene.add(g);
    return g;
  }

  /* ── the room ───────────────────────────────────────────── */
  var floor = new T.Mesh(new T.PlaneGeometry(26, 26), mFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  var back = new T.Mesh(new T.PlaneGeometry(26, 9), mWall);
  back.position.set(0, 4.5, -3.4);
  back.receiveShadow = true;
  scene.add(back);

  var left = new T.Mesh(new T.PlaneGeometry(14, 9), mWall);
  left.rotation.y = Math.PI / 2;
  left.position.set(-5.2, 4.5, 3);
  left.receiveShadow = true;
  scene.add(left);

  /* ── the desk ───────────────────────────────────────────── */
  var DESK_Y = 1.0;
  box(4.6, 0.09, 1.7, mDesk, 0, DESK_Y, -0.6);          /* top */
  box(0.09, 1.0, 1.6, mDesk, -2.2, 0.5, -0.6);          /* legs */
  box(0.09, 1.0, 1.6, mDesk,  2.2, 0.5, -0.6);

  /* ── the CRT ────────────────────────────────────────────── */
  var crt = new T.Group();
  crt.position.set(-0.55, DESK_Y + 0.05, -0.85);
  scene.add(crt);

  var SHELL_D = 1.1, FRONT = SHELL_D / 2;      /* where the glass sits */

  var shell = new T.Mesh(new T.BoxGeometry(1.42, 1.18, SHELL_D), mBody);
  shell.position.set(0, 0.59, 0);
  shell.castShadow = true; shell.receiveShadow = true;
  crt.add(shell);

  /* the screen: a live texture fed by the 2D film, so ONE CALL plays
     inside the room, on the monitor, and lights it */
  var tex = null, screenMat;
  var filmCanvas = document.getElementById('film');
  if (filmCanvas) {
    tex = new T.CanvasTexture(filmCanvas);
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.encoding = T.sRGBEncoding;
    screenMat = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
  } else {
    screenMat = new T.MeshBasicMaterial({ color: 0x14141A });
  }

  /* a tube bulges slightly; a plane with a little displacement reads as one */
  var sg = new T.PlaneGeometry(1.16, 0.9, 20, 16);
  var pos = sg.attributes.position;
  for (var vi = 0; vi < pos.count; vi++) {
    var vx = pos.getX(vi) / 0.58, vy = pos.getY(vi) / 0.45;
    pos.setZ(vi, (1 - vx * vx * 0.22 - vy * vy * 0.18) * 0.05);
  }
  sg.computeVertexNormals();

  var screen = new T.Mesh(sg, screenMat);
  screen.position.set(0, 0.60, FRONT + 0.012);
  crt.add(screen);

  /* a frame around the glass, not a slab across it */
  var frameMat = mDark;
  var fTop = new T.Mesh(new T.BoxGeometry(1.34, 0.12, 0.05), frameMat);
  fTop.position.set(0, 0.60 + 0.51, FRONT + 0.02); crt.add(fTop);
  var fBot = fTop.clone(); fBot.position.y = 0.60 - 0.51; crt.add(fBot);
  var fL = new T.Mesh(new T.BoxGeometry(0.1, 1.14, 0.05), frameMat);
  fL.position.set(-0.62, 0.60, FRONT + 0.02); crt.add(fL);
  var fR = fL.clone(); fR.position.x = 0.62; crt.add(fR);

  /* ── the rest of the desk ───────────────────────────────── */
  var kb = box(1.25, 0.05, 0.42, mDark, -0.5, DESK_Y + 0.07, 0.08);
  kb.rotation.y = 0.04;

  /* the handset, on its cradle */
  var cradle = box(0.62, 0.1, 0.34, mDark, 1.15, DESK_Y + 0.1, -0.5);
  var hs = new T.Group();
  hs.position.set(1.15, DESK_Y + 0.21, -0.5);
  scene.add(hs);
  hs.add(new T.Mesh(new T.BoxGeometry(0.18, 0.12, 0.3), mBody));
  var barG = new T.Mesh(new T.BoxGeometry(0.34, 0.07, 0.12), mBody);
  hs.add(barG);
  var cupL = new T.Mesh(new T.BoxGeometry(0.16, 0.13, 0.26), mBody); cupL.position.x = -0.24; hs.add(cupL);
  var cupR = new T.Mesh(new T.BoxGeometry(0.16, 0.13, 0.26), mBody); cupR.position.x =  0.24; hs.add(cupR);
  hs.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });

  /* the GPU, standing */
  var gpu = box(0.9, 0.44, 0.14, mMetal, 1.95, DESK_Y + 0.27, -1.05);
  gpu.rotation.y = -0.22;

  /* a mug */
  var mug = new T.Mesh(new T.CylinderGeometry(0.1, 0.085, 0.2, 18), matt('#2A2A30', 0.6, 0.1));
  mug.position.set(0.55, DESK_Y + 0.14, 0.2);
  mug.castShadow = true;
  scene.add(mug);

  /* the chair, just a silhouette */
  var chair = new T.Group();
  chair.position.set(-0.4, 0, 2.35);
  scene.add(chair);
  var seat = new T.Mesh(new T.BoxGeometry(0.72, 0.1, 0.68), mDark); seat.position.y = 0.55; chair.add(seat);
  var backRest = new T.Mesh(new T.BoxGeometry(0.72, 0.62, 0.09), mDark); backRest.position.set(0, 0.92, 0.3); chair.add(backRest);
  chair.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  /* ── light ──────────────────────────────────────────────── */
  scene.add(new T.AmbientLight(0x161A24, 0.42));

  /* the desk lamp — the only warm thing in the room */
  var lampArm = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.3, 8), mMetal);
  lampArm.position.set(-2.0, DESK_Y + 0.68, -1.1);
  lampArm.rotation.z = 0.42;
  scene.add(lampArm);

  var shade = new T.Mesh(new T.ConeGeometry(0.24, 0.3, 18, 1, true), matt('#2E2A22', 0.7, 0.2));
  shade.position.set(-1.68, DESK_Y + 1.26, -1.1);
  shade.rotation.z = Math.PI + 0.5;
  shade.castShadow = true;
  scene.add(shade);

  var lamp = new T.SpotLight(WARM.getHex(), 2.6, 7.5, 0.72, 0.6, 1.4);
  lamp.position.set(-1.62, DESK_Y + 1.2, -1.05);
  lamp.target.position.set(-0.6, DESK_Y, -0.2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0012;
  scene.add(lamp); scene.add(lamp.target);

  var bulb = new T.Mesh(new T.SphereGeometry(0.06, 10, 8), new T.MeshBasicMaterial({ color: WARM }));
  bulb.position.copy(lamp.position);
  scene.add(bulb);

  /* the monitor lights the room back */
  var glow = new T.PointLight(0xBFD4FF, 0.95, 5.2, 2.2);
  glow.position.set(-0.55, DESK_Y + 0.68, -0.1);
  scene.add(glow);

  /* a cold wash from somewhere off-frame, so shadows are not black holes */
  var rim = new T.DirectionalLight(0x5566aa, 0.35);
  rim.position.set(4, 5, 4);
  scene.add(rim);

  /* ── camera moves, one per shot of the film ─────────────── */
  var SHOTS = [
    { pos: [0.2, 2.4, 7.4],   look: [-0.4, 1.5, -0.6] },   /* 01 wide */
    { pos: [0.1, 1.95, 4.6],  look: [-0.5, 1.5, -0.8] },   /* 02 the desk */
    { pos: [-0.55, 1.62, 1.5],look: [-0.55, 1.62, -1.0] }, /* 03 into the machine */
    { pos: [-0.55, 1.6, 0.72],look: [-0.55, 1.6, -1.0] },  /* 04 the training run */
    { pos: [1.4, 1.5, 1.3],   look: [1.3, 1.1, -0.6] },    /* 05 the line */
    { pos: [1.25, 1.42, 0.5], look: [1.15, 1.2, -0.5] },   /* 06 pick up */
    { pos: [1.1, 1.35, 0.25], look: [1.15, 1.18, -0.5] },  /* 07 the pause */
    { pos: [0.3, 1.7, 1.9],   look: [-0.2, 1.4, -0.7] },   /* 08 the answer */
    { pos: [0.4, 2.8, 9.0],   look: [-0.3, 1.4, -0.8] }    /* 09 back out */
  ];

  var home = { pos: new T.Vector3(0.2, 2.1, 6.0), look: new T.Vector3(-0.4, 1.45, -0.7) };
  var tgt  = { pos: home.pos.clone(), look: home.look.clone() };
  var lookAt = home.look.clone();

  function goShot(i) {
    var s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, i))];
    tgt.pos.set(s.pos[0], s.pos[1], s.pos[2]);
    tgt.look.set(s.look[0], s.look[1], s.look[2]);
  }
  function goHome() { tgt.pos.copy(home.pos); tgt.look.copy(home.look); }

  /* ── pointer parallax, gentle ───────────────────────────── */
  var px = 0, py = 0;
  if (!reduce && window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      px = (e.clientX / window.innerWidth - 0.5);
      py = (e.clientY / window.innerHeight - 0.5);
    }, { passive: true });
  }

  /* ── loop ───────────────────────────────────────────────── */
  var running = false, raf = null, t0 = performance.now();

  function frame(now) {
    if (!running) return;
    var t = (now - t0) / 1000;

    if (tex) tex.needsUpdate = true;

    /* the monitor's light breathes with what is on it */
    glow.intensity = 0.85 + Math.sin(t * 2.1) * 0.1;
    lamp.intensity = 2.5 + Math.sin(t * 0.7 + 1.2) * 0.1
                   + (Math.random() < 0.004 ? -0.7 : 0);     /* the odd flicker */

    camera.position.lerp(
      new T.Vector3(tgt.pos.x + px * 0.5, tgt.pos.y - py * 0.3, tgt.pos.z), 0.035);
    lookAt.lerp(tgt.look, 0.045);
    camera.lookAt(lookAt);

    renderer.render(scene, camera);
    raf = window.requestAnimationFrame(frame);
  }

  function start() { if (running) return; running = true; t0 = performance.now(); raf = window.requestAnimationFrame(frame); }
  function stop()  { running = false; if (raf) { window.cancelAnimationFrame(raf); raf = null; } }

  size();
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(host);
  else window.addEventListener('resize', size);

  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

  window.AORoom3D = { goShot: goShot, goHome: goHome, start: start, stop: stop, resize: size };

  start();
  document.documentElement.classList.add('has-3d');
})();
