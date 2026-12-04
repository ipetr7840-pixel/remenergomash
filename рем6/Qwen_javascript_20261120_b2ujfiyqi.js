/* RemScene — демонстрационный сборочный узел.
   Вал шлицевой, колесо зубчатое, обойма, индуктор ТВЧ, фланец.
   Модель условная, не изделие предприятия. */
(function () {
  'use strict';

  function init(container, opts) {
    opts = opts || {};
    var onState = opts.onState || function () {};
    var onFail = opts.onFail || function () {};
    if (!container || typeof window.THREE === 'undefined') { onFail(); return null; }
    var THREE = window.THREE;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lite = Boolean(opts.lite);

    var W = container.clientWidth || 720, H = container.clientHeight || 460;
    var scene = new THREE.Scene();
    scene.background = null;
    var camera = new THREE.PerspectiveCamera(33, W / H, 0.1, 100);
    var BASE_CAM = new THREE.Vector3(5.3, 3.0, 6.6);
    camera.position.copy(BASE_CAM);
    camera.lookAt(0, 0, 0);

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: lite ? 'default' : 'high-performance' });
    } catch (e) { onFail(); return null; }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 1.75));
    renderer.setSize(W, H);
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    if (THREE.ACESFilmicToneMapping !== undefined) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06; }
    container.insertBefore(renderer.domElement, container.firstChild);
    var canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Демонстрационная 3D-модель узла. Вращение перетаскиванием, масштаб колесом.');
    canvas.tabIndex = 0;

    /* Студийное окружение — запекается один раз */
    if (typeof THREE.PMREMGenerator === 'function') {
      var pm = new THREE.PMREMGenerator(renderer);
      var env = new THREE.Scene();
      env.background = new THREE.Color(0xD8E0E8);
      function box(w, h, col, x, y, z) {
        var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
      }
      var top = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, side: THREE.DoubleSide }));
      top.position.set(0, 11, 0); top.rotation.x = Math.PI / 2; env.add(top);
      box(22, 14, 0xF9FBFF, 11, 4, 9);
      box(24, 14, 0x1A2027, -11, -1, 7);
      var bot = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.MeshBasicMaterial({ color: 0x222831, side: THREE.DoubleSide }));
      bot.position.set(0, -10, 0); bot.rotation.x = Math.PI / 2; env.add(bot);
      box(22, 12, 0xE8F1FA, -6, 7, -11);
      scene.environment = pm.fromScene(env, 0.03).texture;
      pm.dispose();
    }

    var hemi = new THREE.HemisphereLight(0xFFFFFF, 0xC6D0DA, 0.9); scene.add(hemi);
    var key = new THREE.DirectionalLight(0xFFFFFF, 0.9); key.position.set(8, 12, 9); scene.add(key);
    var fill = new THREE.DirectionalLight(0xEEF4FA, 0.5); fill.position.set(-9, 5, 7); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xDCE8F5, 0.5); rim.position.set(0, -8, -10); scene.add(rim);

    var M = {
      steel: new THREE.MeshStandardMaterial({ color: 0xE2E7EC, metalness: 0.88, roughness: 0.24, envMapIntensity: 1.25 }),
      gear: new THREE.MeshStandardMaterial({ color: 0xCED5DC, metalness: 0.86, roughness: 0.3, envMapIntensity: 1.2 }),
      housing: new THREE.MeshStandardMaterial({ color: 0xB8C1CB, metalness: 0.82, roughness: 0.34, envMapIntensity: 1.15 }),
      blued: new THREE.MeshStandardMaterial({ color: 0x262B30, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xB87348, metalness: 0.88, roughness: 0.24, envMapIntensity: 1.25 })
    };
    var allMats = [M.steel, M.gear, M.housing, M.blued, M.copper];
    var edgeMat = new THREE.LineBasicMaterial({ color: 0x121519, transparent: true, opacity: 0.16 });
    var cadFill = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5 });
    var cadEdge = new THREE.LineBasicMaterial({ color: 0x1D5C96, transparent: true, opacity: 0.9 });
    var cadWire = new THREE.LineBasicMaterial({ color: 0x1D5C96, transparent: true, opacity: 0.16 });
    var meshes = [];

    function reg(mesh, mat) {
      mesh.userData.solid = mat; mesh.material = mat;
      var eg = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 26), edgeMat);
      mesh.add(eg); mesh.userData.edge = eg;
      var ce = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 26), cadEdge);
      var cw = new THREE.LineSegments(new THREE.WireframeGeometry(mesh.geometry), cadWire);
      ce.visible = cw.visible = false; mesh.add(ce); mesh.add(cw);
      mesh.userData.cad = [ce, cw];
      meshes.push(mesh); return mesh;
    }
    function v2(x, y) { return new THREE.Vector2(x, y); }
    function chamferCyl(r, len, groove) {
      var c = Math.min(0.05, r * 0.18);
      var pts = [v2(0, 0), v2(r - c, 0), v2(r, c)];
      if (groove) pts.push(v2(r, groove[0]), v2(r - 0.045, groove[0] + 0.02), v2(r - 0.045, groove[1] - 0.02), v2(r, groove[1]));
      pts.push(v2(r, len - c), v2(r - c, len), v2(0, len));
      var g = new THREE.LatheGeometry(pts, 64); g.rotateZ(-Math.PI / 2); return g;
    }
    function notched(r, w, d, asPath) {
      var hw = w / 2, yE = Math.sqrt(r * r - hw * hw), aR = Math.atan2(yE, hw), aL = Math.PI - aR;
      var o = asPath ? new THREE.Path() : new THREE.Shape();
      o.moveTo(hw, yE); o.absarc(0, 0, r, aR, aL, true);
      o.lineTo(-hw, r - d); o.lineTo(hw, r - d); o.lineTo(hw, yE); return o;
    }
    function splineShape(rRoot, rTip, n, wf) {
      var s = new THREE.Shape(), p = 2 * Math.PI / n, first = true;
      function pt(r, a) { var x = r * Math.cos(a), y = r * Math.sin(a); if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); }
      for (var i = 0; i < n; i++) {
        var a = i * p;
        pt(rRoot, a); pt(rRoot, a + p * (0.5 - wf / 2) * 0.6);
        pt(rTip, a + p * (0.5 - wf / 2)); pt(rTip, a + p * (0.5 + wf / 2));
        pt(rRoot, a + p * (0.5 + wf / 2) + p * 0.08); pt(rRoot, a + p);
      }
      return s;
    }
    function gearShape(m, z, bore, nw, nd) {
      var rp = m * z / 2, ra = rp + m, rr = rp - 1.25 * m, p = 2 * Math.PI / z;
      var s = new THREE.Shape(), first = true;
      function pt(r, a) { var x = r * Math.cos(a), y = r * Math.sin(a); if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); }
      var fr = [0, 0.09, 0.18, 0.26], ft = [0.36, 0.45, 0.55, 0.64], fr2 = [0.74, 0.87];
      for (var i = 0; i < z; i++) {
        var a = i * p, j;
        for (j = 0; j < fr.length; j++) pt(rr, a + fr[j] * p);
        for (j = 0; j < ft.length; j++) pt(ra, a + ft[j] * p);
        for (j = 0; j < fr2.length; j++) pt(rr, a + fr2[j] * p);
      }
      s.holes.push(notched(bore, nw, nd, true));
      for (var k = 0; k < 4; k++) {
        var ang = Math.PI / 4 + k * Math.PI / 2, h = new THREE.Path();
        h.absarc(0.95 * Math.cos(ang), 0.95 * Math.sin(ang), 0.22, 0, Math.PI * 2, true);
        s.holes.push(h);
      }
      return s;
    }
    function ring(rO, bore, nw, nd) {
      var s = new THREE.Shape(); s.absarc(0, 0, rO, 0, Math.PI * 2, false);
      if (nw) s.holes.push(notched(bore, nw, nd, true));
      else { var h = new THREE.Path(); h.absarc(0, 0, bore, 0, Math.PI * 2, true); s.holes.push(h); }
      return s;
    }
    function flangeShape() {
      var s = new THREE.Shape(); s.absarc(0, 0, 1.35, 0, Math.PI * 2, false);
      var b = new THREE.Path(); b.absarc(0, 0, 0.33, 0, Math.PI * 2, true); s.holes.push(b);
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3, h = new THREE.Path();
        h.absarc(0.95 * Math.cos(a), 0.95 * Math.sin(a), 0.115, 0, Math.PI * 2, true); s.holes.push(h);
      }
      return s;
    }
    function stadium(len, w) {
      var r = w / 2, hl = len / 2 - r, s = new THREE.Shape();
      s.moveTo(-hl, -r); s.lineTo(hl, -r); s.absarc(hl, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-hl, r); s.absarc(-hl, 0, r, Math.PI / 2, Math.PI * 1.5, false); return s;
    }
    function exX(shape, depth, bevel, cs) {
      var g = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 2, curveSegments: cs || 36 });
      g.rotateY(Math.PI / 2); return g;
    }

    var root = new THREE.Group(); scene.add(root);

    /* Вал */
    var shaft = new THREE.Group();
    function seg(g, x, mat) { var m = reg(new THREE.Mesh(g, mat), mat); m.position.x = x; shaft.add(m); return m; }
    seg(exX(splineShape(0.30, 0.37, 8, 0.34), 1.0, 0.015, 24), 0.0, M.steel);
    seg(chamferCyl(0.42, 1.05), 1.0, M.steel);
    seg(exX(notched(0.36, 0.24, 0.13, false), 1.54, 0.02, 48), 2.03, M.steel);
    seg(chamferCyl(0.52, 0.70), 3.55, M.steel);
    seg(chamferCyl(0.30, 1.70, [1.28, 1.38]), 4.25, M.steel);
    var keyG = new THREE.ExtrudeGeometry(stadium(1.25, 0.23), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.009, bevelSegments: 2, curveSegments: 24 });
    keyG.rotateX(-Math.PI / 2);
    var keyMesh = reg(new THREE.Mesh(keyG, M.gear), M.gear);
    keyMesh.position.set(2.8, 0.23, 0); shaft.add(keyMesh);
    var band = reg(new THREE.Mesh(chamferCyl(0.312, 0.56), M.blued), M.blued);
    band.position.x = 4.42; shaft.add(band);
    shaft.position.x = -2.975; root.add(shaft);

    /* Колесо */
    var gear = new THREE.Group();
    var gm = reg(new THREE.Mesh(exX(gearShape(0.13, 24, 0.39, 0.26, 0.15), 0.85, 0.02, 36), M.gear), M.gear);
    gm.position.x = -0.425; gear.add(gm);
    var hub = reg(new THREE.Mesh(exX(ring(0.62, 0.39, 0.26, 0.15), 0.48, 0.015, 36), M.gear), M.gear);
    hub.position.x = -0.895; gear.add(hub);
    gear.position.x = -0.175; root.add(gear);

    /* Обойма */
    var sleeve = new THREE.Group();
    var sb = reg(new THREE.Mesh(exX(ring(0.68, 0.45, 0, 0), 0.95, 0.02, 40), M.housing), M.housing);
    sb.position.x = -0.475; sleeve.add(sb);
    var sf = reg(new THREE.Mesh(exX(ring(0.88, 0.45, 0, 0), 0.2, 0.015, 40), M.gear), M.gear);
    sf.position.x = 0.28; sleeve.add(sf);
    var sg = reg(new THREE.Mesh(exX(ring(0.69, 0.45, 0, 0), 0.12, 0, 40), M.blued), M.blued);
    sg.position.x = -0.62; sleeve.add(sg);
    sleeve.position.x = -1.45; root.add(sleeve);

    /* Индуктор ТВЧ */
    var inductor = new THREE.Group();
    var coilGeo = new THREE.TorusGeometry(0.62, 0.055, 18, 48);
    [ -0.11, 0.11 ].forEach(function (dx) {
      var t = reg(new THREE.Mesh(coilGeo, M.copper), M.copper);
      t.rotation.y = Math.PI / 2; t.position.x = dx; inductor.add(t);
    });
    var busGeo = new THREE.BoxGeometry(0.24, 0.5, 0.08);
    [0.1, -0.1].forEach(function (dz) {
      var b = reg(new THREE.Mesh(busGeo, M.copper), M.copper);
      b.position.set(0, 0.86, dz); inductor.add(b);
    });
    var iso = reg(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.38), M.blued), M.blued);
    iso.position.set(0, 1.12, 0); inductor.add(iso);
    inductor.position.x = 1.43; root.add(inductor);

    /* Фланец + крепёж */
    var flange = new THREE.Group();
    var fp = reg(new THREE.Mesh(exX(flangeShape(), 0.34, 0.02, 40), M.steel), M.steel);
    fp.position.x = -0.17; flange.add(fp);
    var fb = reg(new THREE.Mesh(exX(ring(0.58, 0.33, 0, 0), 0.3, 0.015, 36), M.gear), M.gear);
    fb.position.x = -0.46; flange.add(fb);
    var hexGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.09, 6); hexGeo.rotateZ(Math.PI / 2);
    var shankGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.42, 14); shankGeo.rotateZ(Math.PI / 2);
    for (var bi = 0; bi < 6; bi++) {
      var ba = bi * Math.PI / 3, by = Math.cos(ba) * 0.95, bz = Math.sin(ba) * 0.95;
      var hh = reg(new THREE.Mesh(hexGeo, M.blued), M.blued); hh.position.set(0.22, by, bz); flange.add(hh);
      var sh = reg(new THREE.Mesh(shankGeo, M.blued), M.blued); sh.position.set(-0.02, by, bz); flange.add(sh);
    }
    flange.position.x = 2.15; root.add(flange);

    var grid = new THREE.GridHelper(14, 28, 0x9AA4AD, 0xD7DBD8);
    grid.material.transparent = true; grid.material.opacity = 0.5; grid.position.y = -2.2;
    grid.visible = false; scene.add(grid);

    var DEF_RX = 0.24, DEF_RY = -0.52;
    root.rotation.set(DEF_RX, DEF_RY, 0);

    var state = { mode: 'solid', explode: 0, grid: false, auto: !reduced, preset: 'studio', intensity: 1, zoom: 1 };
    var curExplode = 0, curZoom = 1, fitScale = 1;
    var targetRX = DEF_RX, targetRY = DEF_RY, velX = 0, velY = 0;
    var dragging = false, px = 0, py = 0, activeId = null;
    var autoResume = null;
    var offsets = { shaft: -0.5, gear: 0.35, sleeve: -1.6, inductor: 1.15, flange: 2.0 };
    var baseX = { shaft: -2.975, gear: -0.175, sleeve: -1.45, inductor: 1.43, flange: 2.15 };
    var groups = { shaft: shaft, gear: gear, sleeve: sleeve, inductor: inductor, flange: flange };

    var PRESETS = {
      studio: { key: 0xFFFFFF, rim: 0xDCE8F5, fill: 0xEEF4FA, ground: 0xC6D0DA, copper: 0x000000, blued: 0x000000 },
      tvch: { key: 0xFFD9B0, rim: 0xFF7A33, fill: 0xBFD4E6, ground: 0xD8C4B0, copper: 0x58200A, blued: 0x1A0D05 },
      uz: { key: 0xEAFFFB, rim: 0x2FB3BD, fill: 0xD8ECF2, ground: 0xBFD8DA, copper: 0x000000, blued: 0x000000 }
    };
    function applyLights() {
      var p = PRESETS[state.preset] || PRESETS.studio, k = state.intensity;
      key.color.setHex(p.key); key.intensity = 0.9 * k;
      rim.color.setHex(p.rim); rim.intensity = 0.5 * k;
      fill.color.setHex(p.fill); fill.intensity = 0.5 * k;
      hemi.groundColor.setHex(p.ground);
      M.copper.emissive.setHex(p.copper); M.copper.emissiveIntensity = p.copper ? 0.4 : 0;
      M.blued.emissive.setHex(p.blued); M.blued.emissiveIntensity = p.blued ? 0.25 : 0;
    }
    function applyMode() {
      var cad = state.mode === 'cad';
      meshes.forEach(function (m) {
        m.material = cad ? cadFill : m.userData.solid;
        m.userData.edge.visible = !cad;
        m.userData.cad.forEach(function (o) { o.visible = cad; });
      });
      hud();
    }
    function hud() {
      var el = document.getElementById('hud-mode');
      if (el) el.textContent = (state.mode === 'cad' ? 'Чертёжная сетка (CAD)' : 'Твёрдотельная модель') + (state.explode > 0.02 ? ', взрыв-схема' : '');
    }
    function emit() { hud(); onState(Object.assign({}, state)); }

    var cleanups = [];
    function listen(t, type, fn, o) { t.addEventListener(type, fn, o); cleanups.push(function () { t.removeEventListener(type, fn, o); }); }

    listen(canvas, 'pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true; activeId = e.pointerId; px = e.clientX; py = e.clientY; velX = velY = 0;
      state.auto = false; if (autoResume) clearTimeout(autoResume);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      canvas.classList.add('is-grabbing'); emit();
    });
    listen(canvas, 'pointermove', function (e) {
      if (!dragging || e.pointerId !== activeId) return;
      velY = (e.clientX - px) * 0.0065; velX = (e.clientY - py) * 0.0055;
      px = e.clientX; py = e.clientY;
      targetRY += velY; targetRX = Math.max(-1.1, Math.min(1.1, targetRX + velX));
    });
    function endDrag(e) {
      if (e.pointerId !== activeId) return;
      dragging = false; activeId = null; canvas.classList.remove('is-grabbing');
      if (!reduced) autoResume = setTimeout(function () { state.auto = true; emit(); }, 2600);
    }
    listen(canvas, 'pointerup', endDrag);
    listen(canvas, 'pointercancel', endDrag);
    listen(canvas, 'wheel', function (e) {
      e.preventDefault();
      state.zoom = Math.max(0.68, Math.min(1.45, state.zoom * (e.deltaY > 0 ? 1.06 : 0.94)));
      emit();
    }, { passive: false });
    listen(canvas, 'keydown', function (e) {
      if (e.key === 'ArrowLeft') { targetRY -= 0.12; state.auto = false; emit(); }
      if (e.key === 'ArrowRight') { targetRY += 0.12; state.auto = false; emit(); }
      if (e.key === 'ArrowUp') targetRX = Math.max(-1.1, targetRX - 0.1);
      if (e.key === 'ArrowDown') targetRX = Math.min(1.1, targetRX + 0.1);
    });

    var labelItems = [];
    var LV = new THREE.Vector3();
    var anchors = {
      shaft: new THREE.Vector3(1.5, 0.62, 0), gear: new THREE.Vector3(0, 1.85, 0),
      sleeve: new THREE.Vector3(0, -0.9, 0), inductor: new THREE.Vector3(0, 1.3, 0),
      flange: new THREE.Vector3(0, -1.5, 0)
    };
    function setLabels(items) {
      labelItems = (items || []).filter(function (it) { return groups[it.part] && it.el; });
    }
    function updateLabels() {
      var vis = Math.max(0, Math.min(1, (curExplode - 0.35) * 2.4));
      var w = container.clientWidth, h = container.clientHeight;
      labelItems.forEach(function (it) {
        it.el.style.opacity = vis.toFixed(2);
        if (vis <= 0) return;
        LV.copy(anchors[it.part]); groups[it.part].localToWorld(LV); LV.project(camera);
        var x = (LV.x * 0.5 + 0.5) * w, y = (-LV.y * 0.5 + 0.5) * h;
        it.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      });
    }

    function resize() {
      var w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      var wide = w >= 992;
      fitScale = Math.max(1, (1.24 * h) / ((wide ? 0.62 : 0.86) * w));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : (w * h > 1100000 ? 1.5 : 1.75)));
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    var ro = ('ResizeObserver' in window) ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(container); else listen(window, 'resize', resize);

    var inView = true, tabVisible = !document.hidden, lost = false, disposed = false, raf = 0;
    var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }, { threshold: 0.02 }) : null;
    if (io) io.observe(container);
    listen(document, 'visibilitychange', function () { tabVisible = !document.hidden; });
    listen(canvas, 'webglcontextlost', function (e) { e.preventDefault(); lost = true; onFail(); });
    listen(canvas, 'webglcontextrestored', function () { lost = false; });

    function lerp(a, b, t) { return a + (b - a) * t; }
    function step() {
      raf = requestAnimationFrame(step);
      if (disposed || lost || !inView || !tabVisible) return;
      if (!dragging) {
        if (state.auto) targetRY += 0.0022;
        else { targetRY += velY; targetRX = Math.max(-1.1, Math.min(1.1, targetRX + velX)); velY *= 0.92; velX *= 0.92; }
      }
      root.rotation.y = lerp(root.rotation.y, targetRY, 0.1);
      root.rotation.x = lerp(root.rotation.x, targetRX, 0.1);
      curExplode = lerp(curExplode, state.explode, 0.085);
      if (Math.abs(state.explode - curExplode) < 0.0005) curExplode = state.explode;
      curZoom = lerp(curZoom, state.zoom, 0.12);
      Object.keys(groups).forEach(function (k) { groups[k].position.x = baseX[k] + offsets[k] * curExplode; });
      keyMesh.position.y = 0.23 + 0.5 * curExplode;
      if (state.auto && !reduced) { gear.rotation.x += 0.0035; shaft.rotation.x += 0.0035; }
      camera.position.copy(BASE_CAM).multiplyScalar(curZoom * fitScale * (1 + 0.5 * curExplode));
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      updateLabels();
    }

    var api = {
      resize: resize,
      setLabels: setLabels,
      setMode: function (m) { state.mode = m; applyMode(); emit(); },
      setExplode: function (v) { state.explode = Math.max(0, Math.min(1, v)); emit(); },
      setGrid: function (v) { state.grid = Boolean(v); grid.visible = state.grid; emit(); },
      setAuto: function (v) { state.auto = Boolean(v); emit(); },
      setPreset: function (p) { state.preset = PRESETS[p] ? p : 'studio'; applyLights(); emit(); },
      setIntensity: function (v) { state.intensity = Math.max(0.2, Math.min(1.6, v)); applyLights(); emit(); },
      zoomBy: function (f) { state.zoom = Math.max(0.68, Math.min(1.45, state.zoom * f)); emit(); },
      reset: function () {
        state.mode = 'solid'; state.explode = 0; state.grid = false; state.auto = !reduced;
        state.preset = 'studio'; state.intensity = 1; state.zoom = 1;
        grid.visible = false; targetRX = DEF_RX; targetRY = DEF_RY; velX = velY = 0;
        shaft.rotation.x = 0; gear.rotation.x = 0;
        applyMode(); applyLights(); emit();
      },
      dispose: function () {
        disposed = true; if (raf) cancelAnimationFrame(raf);
        cleanups.forEach(function (f) { f(); });
        if (ro) ro.disconnect(); if (io) io.disconnect();
        scene.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.dispose(); });
        });
        renderer.dispose();
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
    applyMode(); applyLights(); resize(); emit();
    raf = requestAnimationFrame(step);
    return api;
  }

  window.RemScene = { init: init };
})();