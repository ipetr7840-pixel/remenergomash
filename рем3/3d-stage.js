/**
 * Этап 1: 3D-стенд Three.js r128. Собирается из 4 частей в один файл.
 * API: window.RemThree.setVisible(bool), .handleResize(), .dispose()
 */
(function () {
  'use strict';

  var REDUCED = window.RemRouter ? window.RemRouter.reducedMotion : false;

  function boot() {
    var container = document.getElementById('three-canvas-container');
    if (!container) return;

    function disableControls() {
      var btns = document.querySelectorAll('[data-3d-mode], [data-3d-zoom]');
      Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
    }

    /* Fallback при недоступном CDN */
    if (typeof window.THREE === 'undefined') {
      container.innerHTML =
        '<svg viewBox="0 0 700 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Демонстрационный эскиз вал-шестерни" style="width:100%;height:100%">' +
        '<line x1="40" y1="200" x2="660" y2="200" stroke="#7D8791" stroke-width="1" stroke-dasharray="12 4 2 4"/>' +
        '<rect x="70" y="170" width="150" height="60" fill="#FFFFFF" stroke="#20262D" stroke-width="1.5"/>' +
        '<rect x="220" y="150" width="40" height="100" fill="#FFFFFF" stroke="#20262D" stroke-width="1.5"/>' +
        '<rect x="260" y="120" width="120" height="160" fill="#EBF1F6" stroke="#164E87" stroke-width="1.5"/>' +
        '<rect x="380" y="160" width="180" height="80" fill="#FFFFFF" stroke="#20262D" stroke-width="1.5"/>' +
        '<rect x="560" y="140" width="30" height="120" fill="#FFFFFF" stroke="#20262D" stroke-width="1.5"/>' +
        '<text x="70" y="330" fill="#7D8791" font-family="monospace" font-size="13">3D НЕДОСТУПНО. ПОКАЗАН ДЕМОНСТРАЦИОННЫЙ ЭСКИЗ.</text></svg>';
      var note = document.getElementById('hud-mode-label');
      if (note) note.textContent = 'СТАТИЧНЫЙ ЭСКИЗ (CDN НЕДОСТУПЕН)';
      disableControls();
      return;
    }

    var THREE = window.THREE;
    var lowPower = window.matchMedia('(pointer: coarse)').matches ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    /* Сцена / камера / renderer */
    var scene = new THREE.Scene();
    scene.background = null;

    var width = container.clientWidth || 720;
    var height = container.clientHeight || 410;
    var camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 100);
    var DEFAULT_DIST = 9.4, MIN_DIST = 5.0, MAX_DIST = 16.0;
    var camDir = new THREE.Vector3(5.3, 3.0, 6.6).normalize();
    var targetDist = DEFAULT_DIST;
    camera.position.copy(camDir).multiplyScalar(DEFAULT_DIST);
    camera.lookAt(0, 0, 0);

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !lowPower, alpha: true,
        powerPreference: lowPower ? 'low-power' : 'high-performance'
      });
    } catch (err) {
      container.textContent = 'WebGL недоступен на этом устройстве.';
      disableControls();
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(width, height);
    renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
    }
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    /* Environment (пропускается на lowPower) */
    var envTarget = null;
    if (!lowPower && typeof THREE.PMREMGenerator === 'function') {
      var pmrem = new THREE.PMREMGenerator(renderer);
      var envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xD8E0E8);
      var envGeos = [], envMats = [];
      function refl(w, h, color, pos, horiz) {
        var g = new THREE.PlaneGeometry(w, h);
        var m = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide });
        var mesh = new THREE.Mesh(g, m);
        mesh.position.set(pos[0], pos[1], pos[2]);
        if (horiz) mesh.rotation.x = Math.PI / 2; else mesh.lookAt(0, 0, 0);
        envScene.add(mesh); envGeos.push(g); envMats.push(m);
      }
      refl(28, 28, 0xFFFFFF, [0, 11, 0], true);
      refl(22, 14, 0xF9FBFF, [11, 4, 9], false);
      refl(24, 14, 0x1A2027, [-11, -1, 7], false);
      refl(28, 28, 0x222831, [0, -10, 0], true);
      refl(22, 12, 0xE8F1FA, [-6, 7, -11], false);
      envTarget = pmrem.fromScene(envScene, 0.03);
      scene.environment = envTarget.texture;
      envGeos.forEach(function (g) { g.dispose(); });
      envMats.forEach(function (m) { m.dispose(); });
      pmrem.dispose();
    }

    /* Свет */
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xC6D0DA, lowPower ? 1.0 : 0.9));
    var key = new THREE.DirectionalLight(0xFFFFFF, 0.85); key.position.set(8, 12, 9); scene.add(key);
    var fill = new THREE.DirectionalLight(0xEEF4FA, 0.55); fill.position.set(-9, 5, 7); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xDCE8F5, 0.5); rim.position.set(0, -8, -10); scene.add(rim);

    /* Материалы и учёт ресурсов для dispose */
    var allGeos = [], allMats = [];
    function track(g) { allGeos.push(g); return g; }
    function metal(color, rough) {
      var m = new THREE.MeshStandardMaterial({
        color: color, metalness: lowPower ? 0.55 : 0.86,
        roughness: rough, envMapIntensity: 1.2
      });
      allMats.push(m);
      return m;
    }
    var MAT = {
      ground: metal(0xE2E7EC, 0.22),
      alloy: metal(0xCED5DC, 0.25),
      housing: metal(0xB8C1CB, 0.28),
      blued: metal(0x262B30, 0.25),
      copper: metal(0xB87348, 0.22)
    };
    var edgeMat = new THREE.LineBasicMaterial({ color: 0x121519, transparent: true, opacity: 0.18 });
    allMats.push(edgeMat);

    function addEdges(mesh) {
      mesh.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(mesh.geometry, 24)), edgeMat));
      return mesh;
    }
    function cyl(rt, rb, len, seg, mat) {
      var mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, len, seg)), mat);
      mesh.rotation.z = Math.PI / 2;
      return addEdges(mesh);
    }
    function box(w, h, d, mat) {
      return addEdges(new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat));
    }

    var root = new THREE.Group();
    scene.add(root);
    /* Вал со шлицами */
    var shaft = new THREE.Group();
    shaft.add(cyl(0.68, 0.68, 1.8, 40, MAT.ground));
    var collar = cyl(0.84, 0.84, 0.26, 40, MAT.ground);
    collar.position.x = -0.95; shaft.add(collar);
    var sCore = cyl(0.54, 0.54, 1.85, 32, MAT.ground);
    sCore.position.x = -1.95; shaft.add(sCore);
    var chL = cyl(0.46, 0.54, 0.14, 32, MAT.ground);
    chL.position.x = -2.94; shaft.add(chL);
    var splineGeo = track(new THREE.BoxGeometry(1.55, 0.085, 0.075));
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      var sp = addEdges(new THREE.Mesh(splineGeo, MAT.alloy));
      sp.position.set(-1.98, Math.cos(a) * 0.55, Math.sin(a) * 0.55);
      sp.rotation.x = -a;
      shaft.add(sp);
    }
    var jour = cyl(0.58, 0.58, 1.9, 40, MAT.ground);
    jour.position.x = 1.85; shaft.add(jour);
    var band = cyl(0.592, 0.592, 0.56, 40, MAT.blued);
    band.position.x = 1.45; shaft.add(band);
    var chR = cyl(0.58, 0.49, 0.14, 32, MAT.ground);
    chR.position.x = 2.87; shaft.add(chR);
    root.add(shaft);

    /* Зубчатое колесо */
    var gear = new THREE.Group();
    gear.add(cyl(0.96, 0.96, 0.92, 40, MAT.alloy));
    gear.add(cyl(1.42, 1.42, 0.42, 40, MAT.housing));
    gear.add(cyl(1.62, 1.62, 0.72, 48, MAT.alloy));
    var toothGeo = track(new THREE.BoxGeometry(0.7, 0.22, 0.115));
    for (var t = 0; t < 28; t++) {
      var ta = (t / 28) * Math.PI * 2;
      var tooth = addEdges(new THREE.Mesh(toothGeo, MAT.ground));
      tooth.position.set(0, Math.cos(ta) * 1.68, Math.sin(ta) * 1.68);
      tooth.rotation.x = -ta;
      gear.add(tooth);
    }
    for (var h = 0; h < 6; h++) {
      var ha = (h / 6) * Math.PI * 2;
      var hole = cyl(0.16, 0.16, 0.46, 16, MAT.blued);
      hole.position.set(0, Math.cos(ha) * 1.2, Math.sin(ha) * 1.2);
      gear.add(hole);
    }
    root.add(gear);

    /* Обойма подшипника */
    var sleeve = new THREE.Group();
    var sb = cyl(1.12, 1.12, 0.95, 40, MAT.housing);
    sb.position.x = -1.45; sleeve.add(sb);
    var sf = cyl(1.38, 1.38, 0.22, 40, MAT.alloy);
    sf.position.x = -1.08; sleeve.add(sf);
    var sg = cyl(1.135, 1.135, 0.14, 40, MAT.blued);
    sg.position.x = -1.55; sleeve.add(sg);
    root.add(sleeve);

    /* Медный индуктор ТВЧ */
    var inductor = new THREE.Group();
    var coilGeo = track(new THREE.TorusGeometry(0.88, 0.065, 12, lowPower ? 32 : 56));
    [1.32, 1.54].forEach(function (x) {
      var coil = new THREE.Mesh(coilGeo, MAT.copper);
      coil.rotation.y = Math.PI / 2; coil.position.x = x;
      inductor.add(coil);
    });
    [0.12, -0.12].forEach(function (z) {
      var bus = box(0.28, 0.55, 0.09, MAT.copper);
      bus.position.set(1.43, 1.12, z);
      inductor.add(bus);
    });
    var iso = box(0.36, 0.22, 0.42, MAT.blued);
    iso.position.set(1.43, 1.38, 0);
    inductor.add(iso);
    root.add(inductor);

    /* Фланец с крепежом */
    var flange = new THREE.Group();
    var plate = cyl(1.26, 1.26, 0.26, 40, MAT.ground);
    plate.position.x = 2.15; flange.add(plate);
    var boss = cyl(0.86, 0.86, 0.34, 40, MAT.alloy);
    boss.position.x = 1.92; flange.add(boss);
    for (var b = 0; b < 8; b++) {
      var ba = (b / 8) * Math.PI * 2;
      var unit = new THREE.Group();
      var head = cyl(0.095, 0.095, 0.09, 6, MAT.blued);
      head.position.x = 2.33; unit.add(head);
      var wash = cyl(0.115, 0.115, 0.025, 16, MAT.ground);
      wash.position.x = 2.285; unit.add(wash);
      var shk = cyl(0.05, 0.05, 0.42, 12, MAT.blued);
      shk.position.x = 2.08; unit.add(shk);
      unit.position.set(0, Math.cos(ba) * 1.04, Math.sin(ba) * 1.04);
      flange.add(unit);
    }
    root.add(flange);

    var DEF_X = 0.24, DEF_Y = -0.52;
    root.rotation.set(DEF_X, DEF_Y, 0);

    /* Состояние взаимодействия */
    var dragging = false, prevX = 0, prevY = 0;
    var targetX = DEF_X, targetY = DEF_Y, velX = 0, velY = 0;
    var autoRotate = !REDUCED;
    var explodeCur = 0, explodeTarget = 0;
    var PARTS = [
      { g: sleeve, x: -1.15 }, { g: shaft, x: -0.25 }, { g: gear, x: 0 },
      { g: inductor, x: 0.72 }, { g: flange, x: 1.35 }
    ];
    var domCanvas = renderer.domElement;

    function pDown(x, y) {
      dragging = true; autoRotate = false;
      prevX = x; prevY = y; velX = 0; velY = 0;
    }
    function pMove(x, y) {
      if (!dragging) return;
      velY = (x - prevX) * 0.0065;
      velX = (y - prevY) * 0.0055;
      prevX = x; prevY = y;
      targetY += velY;
      targetX = Math.max(-1.1, Math.min(1.1, targetX + velX));
    }
    function pUp() { dragging = false; }

    function onMouseDown(e) { pDown(e.clientX, e.clientY); }
    function onMouseMove(e) { pMove(e.clientX, e.clientY); }
    function onTouchStart(e) {
      if (e.touches.length === 1) pDown(e.touches[0].clientX, e.touches[0].clientY);
    }
    function onTouchMove(e) {
      if (e.touches.length === 1) {
        if (dragging) e.preventDefault();
        pMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }
    function onWheel(e) {
      e.preventDefault();
      targetDist = Math.max(MIN_DIST, Math.min(MAX_DIST, targetDist + e.deltaY * 0.008));
    }

    domCanvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', pUp);
    domCanvas.addEventListener('touchstart', onTouchStart, { passive: true });
    domCanvas.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', pUp);
    domCanvas.addEventListener('wheel', onWheel, { passive: false });
    /* Режимы отображения и зум */
    var hudLabel = document.getElementById('hud-mode-label');
    var modeButtons = document.querySelectorAll('[data-3d-mode]');

    function setWireframe(on) {
      allMats.forEach(function (m) {
        if (m instanceof THREE.MeshStandardMaterial) m.wireframe = on;
      });
      edgeMat.opacity = on ? 0.06 : 0.18;
    }

    function markActiveMode(mode) {
      Array.prototype.forEach.call(modeButtons, function (btn) {
        var on = btn.getAttribute('data-3d-mode') === mode;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    }

    function setMode(mode) {
      if (mode === 'wireframe') {
        setWireframe(true); markActiveMode('wireframe');
        if (hudLabel) hudLabel.textContent = 'РЕЖИМ: КАРКАСНЫЙ (WIREFRAME)';
      } else if (mode === 'explode') {
        explodeTarget = explodeTarget > 0.5 ? 0 : 1;
        markActiveMode(explodeTarget > 0.5 ? 'explode' : 'solid');
        if (hudLabel) hudLabel.textContent = explodeTarget > 0.5 ? 'РЕЖИМ: ВЗРЫВ-СХЕМА УЗЛА' : 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
      } else if (mode === 'reset') {
        setWireframe(false); explodeTarget = 0;
        targetX = DEF_X; targetY = DEF_Y; velX = 0; velY = 0; autoRotate = true;
        markActiveMode('solid');
        if (hudLabel) hudLabel.textContent = 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
      } else {
        setWireframe(false); markActiveMode('solid');
        if (hudLabel) hudLabel.textContent = explodeTarget > 0.5 ? 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ (ВЗРЫВ-СХЕМА)' : 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
      }
    }

    Array.prototype.forEach.call(modeButtons, function (btn) {
      btn.addEventListener('click', function () { setMode(btn.getAttribute('data-3d-mode')); });
    });

    var zoomIn = document.querySelector('[data-3d-zoom="in"]');
    var zoomOut = document.querySelector('[data-3d-zoom="out"]');
    if (zoomIn) zoomIn.addEventListener('click', function () {
      targetDist = Math.max(MIN_DIST, targetDist - 1.2);
    });
    if (zoomOut) zoomOut.addEventListener('click', function () {
      targetDist = Math.min(MAX_DIST, targetDist + 1.2);
    });

    /* RAF-цикл: полностью останавливается вне home */
    var rafId = null;
    var visible = false;

    function animate() {
      rafId = requestAnimationFrame(animate);
      if (!visible) return;

      if (!dragging) {
        if (autoRotate && !REDUCED) targetY += 0.0022;
        else {
          targetY += velY;
          targetX = Math.max(-1.1, Math.min(1.1, targetX + velX));
          velY *= 0.92; velX *= 0.92;
        }
      }

      root.rotation.y += (targetY - root.rotation.y) * 0.1;
      root.rotation.x += (targetX - root.rotation.x) * 0.1;

      explodeCur += (explodeTarget - explodeCur) * 0.085;
      PARTS.forEach(function (p) { p.g.position.x = p.x * explodeCur; });

      gear.rotation.x += 0.0035;
      shaft.rotation.x += 0.0035;

      var dist = camDir.clone().multiplyScalar(targetDist);
      camera.position.copy(dist);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    }

    window.RemThree = {
      setVisible: function (show) {
        visible = !!show;
        if (visible && !rafId) animate();
      },
      handleResize: function () {
        var w = container.clientWidth || 720;
        var h = container.clientHeight || 410;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      },
      dispose: function () {
        visible = false;
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', pUp);
        window.removeEventListener('touchend', pUp);
        window.removeEventListener('resize', handleResize);
        domCanvas.removeEventListener('mousedown', onMouseDown);
        domCanvas.removeEventListener('mousemove', onMouseMove);
        domCanvas.removeEventListener('touchstart', onTouchStart);
        domCanvas.removeEventListener('touchmove', onTouchMove);
        domCanvas.removeEventListener('wheel', onWheel);
        Array.prototype.forEach.call(allGeos, function (g) { g.dispose(); });
        Array.prototype.forEach.call(allMats, function (m) { m.dispose(); });
        if (envTarget) envTarget.dispose();
        renderer.dispose();
        container.innerHTML = '';
      }
    };

    if ('ResizeObserver' in window) {
      new ResizeObserver(window.RemThree.handleResize).observe(container);
    }
    window.addEventListener('resize', window.RemThree.handleResize);
    window.addEventListener('pagehide', window.RemThree.dispose);

    boot();
})();
  /* Запуск после готовности DOM */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
