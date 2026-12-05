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

  var camera = new T.PerspectiveCamera(46, 1, 0.1, 100);
  camera.position.set(0.0, 2.05, 6.2);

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

  var portrait = false;

  function size() {
    var r = host.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { window.setTimeout(size, 120); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;

    /* A desk is a wide thing. In a tall frame it either falls off the
       sides or sits in a strip, so portrait gets its own shot: further
       back, wider lens, aimed a little higher. */
    var nowPortrait = r.width / r.height < 0.9;
    if (nowPortrait !== portrait) {
      portrait = nowPortrait;
      home.pos.set(0, portrait ? 2.5 : 2.05, portrait ? 9.2 : 6.2);
      home.look.set(-0.1, portrait ? 1.55 : 1.42, -0.9);
      home.fov = portrait ? 56 : 46;
      if (!openName) goHome();
    }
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

  /* No chair. The camera is standing where it would be, and a chair
     drawn in front of the lens is a black slab across the middle of
     every frame. */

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
    { pos: [ 0.3, 3.4, 9.4], look: [-0.4, 1.4, -0.9], fov: 44 },  /* 01 far back, high */
    { pos: [-2.6, 1.9, 4.2], look: [-0.5, 1.4, -0.8], fov: 38 },  /* 02 swing in from the left */
    { pos: [-0.55, 1.62, 1.1], look: [-0.55, 1.6, -1.2], fov: 30 }, /* 03 straight at the glass */
    { pos: [-0.55, 1.58, 0.30], look: [-0.55, 1.58, -1.2], fov: 22 }, /* 04 through it */
    { pos: [ 2.9, 1.5, 1.0], look: [ 0.6, 1.1, -0.9], fov: 40 },  /* 05 whip right, down the desk */
    { pos: [ 1.5, 1.32, 0.35], look: [ 1.15, 1.15, -0.6], fov: 34 }, /* 06 onto the handset */
    { pos: [ 1.22, 1.24, 0.05], look: [ 1.15, 1.14, -0.55], fov: 26 }, /* 07 close, held */
    { pos: [-1.6, 2.2, 3.0], look: [-0.3, 1.4, -0.9], fov: 42 },  /* 08 pull off to the left */
    { pos: [ 0.6, 4.4, 11.5], look: [-0.3, 1.3, -0.9], fov: 48 }  /* 09 all the way out */
  ];


  var home = { pos: new T.Vector3(0.0, 2.05, 6.2), look: new T.Vector3(-0.15, 1.42, -0.9), fov: 46 };
  var openName = null;
  var tgt  = { pos: home.pos.clone(), look: home.look.clone(), fov: 46 };
  var lookAt = home.look.clone();

  function goShot(i) {
    var s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, i))];
    tgt.pos.set(s.pos[0], s.pos[1], s.pos[2]);
    tgt.look.set(s.look[0], s.look[1], s.look[2]);
    tgt.fov = s.fov || 46;
  }
  function goHome() {
    openName = null;
    tgt.pos.copy(home.pos); tgt.look.copy(home.look); tgt.fov = home.fov;
    document.documentElement.classList.remove('at-screen');
  }

  /* fly to a named thing on the desk and sit in front of it */
  function goTo(name) {
    var h = HOTSPOTS[name];
    if (!h) return goHome();
    tgt.pos.set(h.cam[0], h.cam[1], h.cam[2]);
    tgt.look.set(h.at[0], h.at[1], h.at[2]);
    tgt.fov = h.fov || 30;
    openName = name;
    document.documentElement.classList.toggle('at-screen', !!h.fill);
  }

  /* ═══════════════════════════════════════════════════════
     THINGS YOU CAN TOUCH
     Every object on the desk is a door. Hovering lifts it and
     names it; clicking flies the camera in and opens the room.
     ═══════════════════════════════════════════════════════ */
  var HOTSPOTS = {
    screen:  { mesh: screen,  room: 'model',   label: 'OPEN THE MACHINE', cam: [-0.55, 1.60, 0.33], at: [-0.55, 1.60, -1.4], fov: 46, fill: true },
    handset: { mesh: hs,      room: 'how',     label: 'TURN-TAKING',    cam: [ 1.45, 1.32, 0.30], at: [ 1.15, 1.16, -0.55], fov: 30 },
    gpu:     { mesh: gpu,     room: 'toolkit', label: 'SELF-HOSTED',    cam: [ 2.3, 1.55, 0.05], at: [ 1.95, 1.3, -1.0], fov: 32 },
    keys:    { mesh: kb,      room: 'craft',   label: 'HOW I WORK',     cam: [-0.5, 1.7, 1.0], at: [-0.5, 1.05, 0.05], fov: 34 },
    mug:     { mesh: mug,     room: 'signals', label: 'BENGALURU',      cam: [ 0.6, 1.45, 1.0], at: [ 0.55, 1.12, 0.2], fov: 30 },
    lamp:    { mesh: shade,   room: 'scale',   label: 'TEN MILLION',    cam: [-1.4, 1.9, 0.6], at: [-1.66, 1.5, -1.0], fov: 34 }
  };

  /* Invisible boxes, generously sized, standing in for the real meshes.
     A CRT bezel is a hard thing to hit with a mouse; a box around it is
     not, and nobody can tell the difference. */
  var proxyMat = new T.MeshBasicMaterial({ visible: false });
  Object.keys(HOTSPOTS).forEach(function (k) {
    var h = HOTSPOTS[k];
    var bb = new T.Box3().setFromObject(h.mesh);
    var sz = new T.Vector3(), ctr = new T.Vector3();
    bb.getSize(sz); bb.getCenter(ctr);
    var pad = 1.5;
    var proxy = new T.Mesh(
      new T.BoxGeometry(Math.max(sz.x * pad, 0.34), Math.max(sz.y * pad, 0.3), Math.max(sz.z * pad, 0.3)),
      proxyMat
    );
    proxy.position.copy(ctr);
    scene.add(proxy);
    h.proxy = proxy;
  });

  /* a ring of light under whatever the pointer is on */
  var halo = new T.Mesh(
    new T.RingGeometry(0.16, 0.2, 28),
    new T.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0, side: T.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = DESK_Y + 0.055;
  scene.add(halo);

  var hint = document.createElement('p');
  hint.className = 'room3d__hint';
  hint.innerHTML = '<b>click</b> anything on the desk &nbsp;·&nbsp; <b>drag</b> to look around';
  if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) document.body.appendChild(hint);

  var label = document.createElement('div');
  label.className = 'room3d__tag mono';
  label.hidden = true;
  host.appendChild(label);

  var ray = new T.Raycaster();
  var ndc = new T.Vector2();
  var hover = null, hoverName = null;
  var baseY = {};
  Object.keys(HOTSPOTS).forEach(function (k) { baseY[k] = HOTSPOTS[k].mesh.position.y; });

  function pick(ev) {
    var r = renderer.domElement.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);

    var names = Object.keys(HOTSPOTS);
    var targets = names.map(function (k) { return HOTSPOTS[k].proxy; });
    var hits = ray.intersectObjects(targets, false);
    if (!hits.length) return null;
    for (var i = 0; i < names.length; i++) {
      if (HOTSPOTS[names[i]].proxy === hits[0].object) {
        return { name: names[i], point: hits[0].point };
      }
    }
    return null;
  }

  function setHover(found, ev) {
    var name = found && found.name;
    if (name === hoverName) {
      if (name && ev) place(ev);
      return;
    }
    hoverName = name;
    hover = name ? HOTSPOTS[name] : null;
    renderer.domElement.style.cursor = name ? 'pointer' : '';

    if (!name) {
      label.hidden = true;
      halo.material.opacity = 0;
      return;
    }
    label.textContent = hover.label;
    label.hidden = false;
    if (ev) place(ev);

    var wp = new T.Vector3();
    hover.mesh.getWorldPosition(wp);
    halo.position.x = wp.x; halo.position.z = wp.z;
  }

  function place(ev) {
    var r = renderer.domElement.getBoundingClientRect();
    label.style.left = (ev.clientX - r.left) + 'px';
    label.style.top  = (ev.clientY - r.top) + 'px';
  }

  var filmOn = function () { return document.documentElement.classList.contains('story-on'); };

  renderer.domElement.addEventListener('pointermove', function (ev) {
    if (filmOn() || dragging) return;
    setHover(pick(ev), ev);
  }, { passive: true });

  renderer.domElement.addEventListener('pointerleave', function () { setHover(null); });

  renderer.domElement.addEventListener('click', function (ev) {
    if (filmOn() || moved > 6) return;
    document.documentElement.classList.add('touched');
    var found = pick(ev);
    if (!found) { goHome(); if (window.AORoom) window.AORoom.close(); return; }
    goTo(found.name);
    if (window.AORoom) window.AORoom.open(HOTSPOTS[found.name].room, null);
  });

  /* ── drag to look around ────────────────────────────────── */
  var drag = { x: 0, y: 0 };
  var dragging = false, moved = 0, lastX = 0, lastY = 0;

  renderer.domElement.addEventListener('pointerdown', function (ev) {
    if (filmOn()) return;
    dragging = true; moved = 0;
    lastX = ev.clientX; lastY = ev.clientY;
    renderer.domElement.setPointerCapture(ev.pointerId);
  });
  renderer.domElement.addEventListener('pointerup', function (ev) {
    dragging = false;
    try { renderer.domElement.releasePointerCapture(ev.pointerId); } catch (e) {}
  });
  renderer.domElement.addEventListener('pointermove', function (ev) {
    if (!dragging) return;
    var dx = ev.clientX - lastX, dy = ev.clientY - lastY;
    lastX = ev.clientX; lastY = ev.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    drag.x = Math.max(-1.6, Math.min(1.6, drag.x - dx * 0.006));
    drag.y = Math.max(-0.5, Math.min(0.9, drag.y + dy * 0.004));
    label.hidden = true;
  }, { passive: true });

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
      new T.Vector3(tgt.pos.x + px * 0.5 + drag.x, tgt.pos.y - py * 0.3 + drag.y, tgt.pos.z), 0.045);
    lookAt.lerp(tgt.look, 0.055);
    camera.lookAt(lookAt);

    if (Math.abs(camera.fov - tgt.fov) > 0.05) {
      camera.fov += (tgt.fov - camera.fov) * 0.055;
      camera.updateProjectionMatrix();
    }

    /* whatever is under the pointer floats, and sits in a ring of light */
    Object.keys(HOTSPOTS).forEach(function (k) {
      var h = HOTSPOTS[k];
      var want = baseY[k] + (hoverName === k ? 0.06 : 0);
      h.mesh.position.y += (want - h.mesh.position.y) * 0.18;
    });
    halo.material.opacity += ((hoverName ? 0.55 : 0) - halo.material.opacity) * 0.18;
    halo.rotation.z = t * 0.6;

    /* the drag eases back to centre when you let go */
    if (!dragging) { drag.x *= 0.97; drag.y *= 0.97; }

    renderer.render(scene, camera);
    raf = window.requestAnimationFrame(frame);
  }

  function start() { if (running) return; running = true; t0 = performance.now(); raf = window.requestAnimationFrame(frame); }
  function stop()  { running = false; if (raf) { window.cancelAnimationFrame(raf); raf = null; } }

  size();
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(host);
  else window.addEventListener('resize', size);

  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

  window.AORoom3D = { goShot: goShot, goHome: goHome, goTo: goTo, start: start, stop: stop, resize: size };

  start();
  document.documentElement.classList.add('has-3d');
})();
