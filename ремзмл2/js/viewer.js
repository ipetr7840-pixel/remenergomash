/* ============================================================
   REMENERGOMASH · viewer — интерактивный слой 3D-стенда:
   рендер, орбита, режимы вида, цикл обработки, подсветки,
   выноски взрыв-схемы, карточка детали по клику (raycasting).
   ============================================================ */
'use strict';

var REM = REM || {};

REM.viewer = (function () {

  var STAGE_NAMES = [
    '01 · Точение вала',
    '02 · Зубофрезерование',
    '03 · Индукционный нагрев ТВЧ',
    '04 · Сборка и ОТК'
  ];

  /* мягкие ease-функции */
  function easeIO(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function webglOK() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext &&
        (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  /* маленькая «студия» для environment-отражений металла */
  function makeEnv(renderer) {
    var s = new THREE.Scene();
    function panel(w, h, color, x, y, z, ry, rx) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      if (ry) { m.rotation.y = ry; }
      if (rx) { m.rotation.x = rx; }
      s.add(m);
    }
    panel(5, 5, 0xfff4e2, 0, 3, 0, 0, Math.PI / 2);   /* тёплый потолок */
    panel(5, 4, 0xd4814a, -3, 1, 0, Math.PI / 2);     /* медная заливка слева */
    panel(5, 4, 0x9db4e8, 3, 1, 0, -Math.PI / 2);     /* холодная сталь справа */
    panel(6, 4, 0x2c313b, 0, 1, -3, 0, 0);            /* графитовый фон */
    panel(6, 4, 0x14161a, 0, -1.8, 0, 0, Math.PI / 2);/* тёмный пол */
    var pm = new THREE.PMREMGenerator(renderer);
    var tex = pm.fromScene(s, 0.055).texture;
    pm.dispose();
    return tex;
  }

  function init() {
    var stage = document.getElementById('standStage');
    var stand = stage ? stage.closest('.stand') : null;
    if (!stage || !stand) { return; }
    if (!window.THREE || !webglOK()) { stand.classList.add('is-fallback'); return; }

    var asm;
    try { asm = REM.scene3d.build(); }
    catch (e) { stand.classList.add('is-fallback'); return; }

    /* ---------- рендер, сцена, камера ---------- */
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) { stand.classList.add('is-fallback'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    stage.insertBefore(renderer.domElement, stage.firstChild);

    var scene = new THREE.Scene();
    scene.environment = makeEnv(renderer);
    var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

    scene.add(asm.root);

    /* сетка-пол и оси для режима «Координатная сетка» */
    var gridGroup = new THREE.Group();
    var grid = new THREE.GridHelper(11, 22, 0x4a5162, 0x2a2f38);
    grid.position.y = -1.75;
    gridGroup.add(grid);
    [[1.9, 0, 0, 0xd4814a, 'X'], [0, 1.9, 0, 0x7fa1f0, 'Y'], [0, 0, 1.9, 0x8fd2a0, 'Z']].forEach(function (a) {
      var ln = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-a[0], -a[1], -a[2]), new THREE.Vector3(a[0], a[1], a[2])]),
        new THREE.LineBasicMaterial({ color: a[3] }));
      gridGroup.add(ln);
    });
    gridGroup.visible = false;
    scene.add(gridGroup);

    /* ---------- свет (3 режима × общий ползунок) ---------- */
    var hemi = new THREE.HemisphereLight(0xffffff, 0x39404b, 0.85);
    var key = new THREE.DirectionalLight(0xfff1e0, 1.15); key.position.set(4, 6, 3);
    var fill = new THREE.DirectionalLight(0xdde7ff, 0.5); fill.position.set(-5, 2, -2);
    var rim = new THREE.DirectionalLight(0xffd9b8, 0.65); rim.position.set(-2, 4, -6);
    var copperPt = new THREE.PointLight(0xff9a4d, 0, 9); copperPt.position.set(0, 1.15, 0.35);
    scene.add(hemi, key, fill, rim, copperPt);

    var LIGHTS = {
      studio: { hemi: [0xffffff, 0x39404b, .85], key: [0xfff1e0, 1.15], fill: [0xdde7ff, .5], rim: [0xffd9b8, .65], pt: 0 },
      tvch:   { hemi: [0xffd9c0, 0x241713, .16], key: [0xffc890, .42], fill: [0xff9a4d, .2], rim: [0xd4814a, .55], pt: 2.2 },
      uz:     { hemi: [0xdfeaff, 0x232833, .55], key: [0xcfe0ff, .55], fill: [0x9db4e8, .3], rim: [0x7fa1f0, 1.0], pt: 0 }
    };
    var lightK = 1, lightMode = 'studio';
    function applyLight() {
      var L = LIGHTS[lightMode];
      hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2] * lightK;
      key.color.setHex(L.key[0]); key.intensity = L.key[1] * lightK;
      fill.color.setHex(L.fill[0]); fill.intensity = L.fill[1] * lightK;
      rim.color.setHex(L.rim[0]); rim.intensity = L.rim[1] * lightK;
      copperPt.userData.base = L.pt * lightK;
    }
    applyLight();

    /* ---------- орбитальная камера (кастомная) ---------- */
    var orbit = {
      r: 7.6, theta: 1.02, phi: 1.18,       /* текущие */
      tr: 7.6, tTheta: 1.02, tPhi: 1.18,    /* целевые */
      target: new THREE.Vector3(0.15, 0.05, 0)
    };
    var DEF = { r: 7.6, theta: 1.02, phi: 1.18 };
    var dragging = false, dragMoved = 0, lastX = 0, lastY = 0, pinchD = 0;

    stage.addEventListener('pointerdown', function (e) {
      dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
      stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', function (e) {
      if (dragging) {
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        dragMoved += Math.abs(dx) + Math.abs(dy);
        lastX = e.clientX; lastY = e.clientY;
        orbit.tTheta -= dx * 0.0052;
        orbit.tPhi = Math.max(0.22, Math.min(2.72, orbit.tPhi - dy * 0.0045));
      } else {
        onHover(e);
      }
    });
    stage.addEventListener('pointerup', function (e) {
      dragging = false;
      if (dragMoved < 6) { onClick(e); }
    });
    stage.addEventListener('pointerleave', function () { dragging = false; setHover(null); });
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      orbit.tr = clampR(orbit.tr * (1 + e.deltaY * 0.0011));
    }, { passive: false });
    stage.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2) {
        var d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY);
        if (pinchD) { orbit.tr = clampR(orbit.tr * (pinchD / d)); }
        pinchD = d;
      }
    }, { passive: true });
    stage.addEventListener('touchend', function () { pinchD = 0; });
    function clampR(r) { return Math.max(3.4, Math.min(15, r)); }

    /* ---------- режимы вида ---------- */
    var wireSteel = new THREE.MeshBasicMaterial({ wireframe: true, color: 0x7fa1f0, transparent: true, opacity: .5 });
    var wireCopper = new THREE.MeshBasicMaterial({ wireframe: true, color: 0xd4814a, transparent: true, opacity: .6 });

    var meshes = [];
    Object.keys(asm.parts).forEach(function (id) {
      asm.parts[id].traverse(function (o) {
        if (o.isMesh) { o.userData.partId = id; meshes.push(o); }
      });
    });
    function setWire(on) {
      meshes.forEach(function (m) {
        if (on) {
          m.userData.solidMat = m.material;
          m.material = (m.userData.partId === 'coil') ? wireCopper : wireSteel;
        } else if (m.userData.solidMat) {
          m.material = m.userData.solidMat;
        }
      });
    }

    var viewMode = 'solid';
    var calloutsOn = false;

    /* ---------- выноски взрыв-схемы ---------- */
    var calloutBox = document.getElementById('standCallouts');
    var callouts = [], lines = [];
    if (calloutBox) {
      var svg = calloutBox.querySelector('svg');
      var SHORT = { shaft: 'Вал шлицевой', gear: 'Колесо зубчатое', ring: 'Обойма', flange: 'Фланец', coil: 'Индуктор ТВЧ' };
      var OFFSET = { shaft: [72, -44], gear: [98, -16], ring: [-102, -44], flange: [102, 18], coil: [-108, -74] };
      Object.keys(asm.parts).forEach(function (id) {
        var el = document.createElement('div');
        el.className = 'callout';
        el.innerHTML = '<b>' + String(REM.PARTS.indexOf(REM.PARTS.filter(function (p) { return p.id === id; })[0]) + 1).padStart(2, '0') + '</b>' + SHORT[id];
        calloutBox.appendChild(el);
        callouts.push({ id: id, el: el });
        var ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        svg.appendChild(ln);
        lines.push(ln);
      });
    }
    var _v = new THREE.Vector3();
    function updateCallouts() {
      if (!calloutBox) { return; }
      var w = stage.clientWidth, h = stage.clientHeight;
      callouts.forEach(function (c, i) {
        var part = asm.parts[c.id];
        _v.copy(asm.anchors[c.id]);
        part.localToWorld(_v);
        _v.project(camera);
        var ax = (_v.x * 0.5 + 0.5) * w, ay = (-_v.y * 0.5 + 0.5) * h;
        var off = OFFSET[c.id];
        var lx = Math.max(10, Math.min(w - 10, ax + off[0]));
        var ly = Math.max(12, Math.min(h - 12, ay + off[1]));
        c.el.style.transform = 'translate(-50%,-50%) translate(' + lx + 'px,' + ly + 'px)';
        /* c.el uses absolute transform; simpler: left/top */
        c.el.style.transform = 'translate(-50%,-50%)';
        c.el.style.left = lx + 'px';
        c.el.style.top = ly + 'px';
        lines[i].setAttribute('x1', ax.toFixed(1)); lines[i].setAttribute('y1', ay.toFixed(1));
        lines[i].setAttribute('x2', (lx - off[0] * 0.32).toFixed(1));
        lines[i].setAttribute('y2', (ly - off[1] * 0.32).toFixed(1));
      });
    }

    /* ---------- карточка детали ---------- */
    var partCard = document.getElementById('partCard');
    var hoverId = null;
    var emissiveBackup = {};
    function setHover(id) {
      if (id === hoverId) { return; }
      if (hoverId) { restoreEmissive(hoverId); }
      hoverId = id;
      stage.style.cursor = id ? 'pointer' : '';
      if (!id || viewMode === 'wire' || cycle.on) { return; }
      asm.parts[id].traverse(function (o) {
        if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
          emissiveBackup[o.material.uuid] = { hex: o.material.emissive.getHex(), k: o.material.emissiveIntensity };
          o.material.emissive.setHex(0xb86230);
          o.material.emissiveIntensity = 0.35;
        }
      });
    }
    function restoreEmissive(id) {
      asm.parts[id].traverse(function (o) {
        if (o.isMesh && o.material && emissiveBackup[o.material.uuid]) {
          o.material.emissive.setHex(emissiveBackup[o.material.uuid].hex);
          o.material.emissiveIntensity = emissiveBackup[o.material.uuid].k;
          delete emissiveBackup[o.material.uuid];
        }
      });
    }
    function onHover(e) {
      if (cycle.on) { stage.style.cursor = ''; return; }
      var rect = renderer.domElement.getBoundingClientRect();
      var ndc = new THREE.Vector2(
        (e.clientX - rect.left) / rect.width * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1);
      var ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObjects(meshes, false);
      setHover(hits.length ? hits[0].object.userData.partId : null);
    }
    function onClick(e) {
      var rect = renderer.domElement.getBoundingClientRect();
      var ndc = new THREE.Vector2(
        (e.clientX - rect.left) / rect.width * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1);
      var ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObjects(meshes, false);
      if (!hits.length || !partCard) { return; }
      var p = REM.PARTS.filter(function (x) { return x.id === hits[0].object.userData.partId; })[0];
      if (!p) { return; }
      partCard.querySelector('.part-card__idx').textContent = 'ДЕТАЛЬ ' + p.no + ' / 05';
      partCard.querySelector('h4').textContent = p.name;
      partCard.querySelector('p').textContent = p.mat + '. ' + p.tech;
      var a = partCard.querySelector('a');
      a.href = p.link.href; a.textContent = p.link.text + ' →';
      partCard.classList.add('is-open');
    }
    if (partCard) {
      partCard.querySelector('.part-card__close').addEventListener('click', function () {
        partCard.classList.remove('is-open');
      });
    }

    /* ---------- разнесение ---------- */
    var explodeV = 0, explodeT = 0;
    var sldExplode = document.getElementById('sldExplode');
    function syncSliderFill(el) {
      var pct = ((parseFloat(el.value) - parseFloat(el.min)) /
        (parseFloat(el.max) - parseFloat(el.min))) * 100;
      el.style.setProperty('--fill', pct + '%');
    }
    if (sldExplode) {
      syncSliderFill(sldExplode);
      sldExplode.addEventListener('input', function () {
        explodeT = parseFloat(sldExplode.value);
        syncSliderFill(sldExplode);
      });
    }
    function applyExplode() {
      var e = easeIO(explodeV);
      Object.keys(asm.parts).forEach(function (id) {
        asm.parts[id].position.copy(asm.explode[id]).multiplyScalar(e);
      });
    }

    /* ---------- смена режима вида ---------- */
    var viewBtns = stand.querySelectorAll('[data-view]');
    viewBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        setView(b.getAttribute('data-view'));
      });
    });
    function setView(mode) {
      if (cycle.on) { stopCycle(); }
      viewMode = mode;
      viewBtns.forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-view') === mode); });
      setWire(mode === 'wire');
      gridGroup.visible = (mode === 'grid');
      calloutsOn = (mode === 'explode');
      if (calloutBox) { calloutBox.classList.toggle('is-on', calloutsOn); }
      if (mode === 'explode') {
        explodeT = 1;
        if (sldExplode) { sldExplode.value = 1; syncSliderFill(sldExplode); }
      }
    }

    /* ---------- освещение: кнопки и ползунок ---------- */
    var lightBtns = stand.querySelectorAll('[data-light]');
    lightBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        lightMode = b.getAttribute('data-light');
        lightBtns.forEach(function (x) { x.classList.toggle('is-on', x === b); });
        asm.materials.coil.emissiveIntensity = lightMode === 'tvch' ? 0.55 : 0;
        asm.root.position.y = 0;
        applyLight();
      });
    });
    var sldLight = document.getElementById('sldLight');
    if (sldLight) {
      syncSliderFill(sldLight);
      sldLight.addEventListener('input', function () {
        lightK = parseFloat(sldLight.value);
        syncSliderFill(sldLight);
        applyLight();
      });
    }

    /* ---------- автоповорот, зум, сброс ---------- */
    var autoSpin = false;
    var spinBtn = document.getElementById('btnSpin');
    if (spinBtn) {
      spinBtn.addEventListener('click', function () {
        autoSpin = !autoSpin;
        spinBtn.classList.toggle('is-on', autoSpin);
      });
    }
    var zIn = document.getElementById('btnZoomIn'), zOut = document.getElementById('btnZoomOut');
    if (zIn) { zIn.addEventListener('click', function () { orbit.tr = clampR(orbit.tr * 0.8); }); }
    if (zOut) { zOut.addEventListener('click', function () { orbit.tr = clampR(orbit.tr * 1.24); }); }
    var resetBtn = document.getElementById('btnReset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        orbit.tr = DEF.r; orbit.tTheta = DEF.theta; orbit.tPhi = DEF.phi;
        explodeT = 0;
        if (sldExplode) { sldExplode.value = 0; syncSliderFill(sldExplode); }
      });
    }

    /* ---------- цикл обработки (4 этапа) ---------- */
    var cycle = { on: false, idx: 0, t0: 0, stageDur: 4400, saved: null };
    var cycBtn = document.getElementById('btnCycle');
    var ind = document.getElementById('cycleInd');
    var indName = ind ? ind.querySelector('.cycle-ind__name') : null;
    var indStep = ind ? ind.querySelector('.cycle-ind__step') : null;
    var indFill = ind ? ind.querySelector('.cycle-ind__fill') : null;

    /* призрачное затенение остальных деталей */
    var ghostTargets = {};
    function setGhost(keepIds) {
      meshes.forEach(function (m) {
        var keep = keepIds.indexOf(m.userData.partId) !== -1;
        ghostTargets[m.material.uuid] = keep ? 1 : 0.13;
        m.material.transparent = true;
      });
    }
    function clearGhost() {
      meshes.forEach(function (m) {
        ghostTargets[m.material.uuid] = 1;
      });
    }
    function ghostTick() {
      Object.keys(ghostTargets).forEach(function () { /* noop для структуры */ });
      meshes.forEach(function (m) {
        var mat = m.material;
        var tgt = ghostTargets[mat.uuid];
        if (tgt == null) { return; }
        mat.opacity += (tgt - mat.opacity) * 0.12;
        if (tgt === 1 && Math.abs(mat.opacity - 1) < 0.01) {
          mat.opacity = 1; mat.transparent = false; delete ghostTargets[mat.uuid];
        }
      });
    }

    function startCycle() {
      cycle.saved = { mode: viewMode, spin: autoSpin };
      cycle.on = true; cycle.idx = 0; cycle.t0 = performance.now();
      ghostTargets = {};
      viewMode = 'solid';
      setWire(false);
      gridGroup.visible = false; calloutsOn = false;
      if (calloutBox) { calloutBox.classList.remove('is-on'); }
      viewBtns.forEach(function (b) { b.classList.remove('is-on'); });
      explodeT = 0;
      if (sldExplode) { sldExplode.value = 0; syncSliderFill(sldExplode); }
      if (cycBtn) { cycBtn.classList.add('is-run'); cycBtn.querySelector('span').textContent = 'Остановить цикл'; }
      if (ind) { ind.classList.add('is-on'); }
      setHover(null);
    }
    function stopCycle(restore) {
      cycle.on = false;
      clearGhost();
      asm.materials.gear.wireframe = false;
      /* сброс подсветки этапов: сталь — чистая, медь — к базовому состоянию */
      ['shaft', 'gear', 'ring', 'flange', 'bolt'].forEach(function (k) {
        asm.materials[k].emissive.setHex(0x000000);
        asm.materials[k].emissiveIntensity = 0;
      });
      asm.materials.coil.emissive.setHex(0xd4814a);
      asm.materials.coil.emissiveIntensity = lightMode === 'tvch' ? 0.55 : 0;
      if (restore && cycle.saved) {
        autoSpin = cycle.saved.spin;
        if (spinBtn) { spinBtn.classList.toggle('is-on', autoSpin); }
        setView(cycle.saved.mode);
      }
      if (cycBtn) { cycBtn.classList.remove('is-run'); cycBtn.querySelector('span').textContent = 'Цикл обработки'; }
      if (ind) {
        setTimeout(function () { ind.classList.remove('is-on'); }, 900);
      }
    }
    if (cycBtn) {
      cycBtn.addEventListener('click', function () {
        if (cycle.on) { stopCycle(true); } else { startCycle(); }
      });
    }

    function cycleTick(now) {
      var p = (now - cycle.t0) / cycle.stageDur;
      if (p >= 1) {
        cycle.idx++;
        cycle.t0 = now;
        p = 0;
        if (cycle.idx > 3) {
          if (indName) { indName.textContent = 'Узел принят ОТК'; }
          if (indStep) { indStep.textContent = '04 / 04 · конец цикла'; }
          if (indFill) { indFill.style.width = '100%'; }
          stopCycle(true);
          return;
        }
        asm.materials.gear.wireframe = false;
      }
      if (indName) { indName.textContent = STAGE_NAMES[cycle.idx]; }
      if (indStep) { indStep.textContent = (cycle.idx + 1) + ' / 4'; }
      if (indFill) { indFill.style.width = Math.round(p * 100) + '%'; }

      if (cycle.idx === 0) {
        setGhost(['shaft']);
        asm.parts.shaft.rotation.x += 0.014;
      } else if (cycle.idx === 1) {
        setGhost(['gear']);
        asm.parts.gear.rotation.x += 0.012;
        asm.materials.gear.wireframe = true;
      } else if (cycle.idx === 2) {
        setGhost(['coil', 'shaft']);
        var pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
        asm.materials.coil.emissiveIntensity = 0.45 + 0.75 * pulse;
        copperPt.userData.base = (1.4 + 1.2 * pulse) * lightK;
        asm.materials.shaft.emissive.setHex(0xff7a2a);
        asm.materials.shaft.emissiveIntensity = 0.15 + 0.75 * p;
      } else {
        clearGhost();
        /* разнесение 1 → 0: наглядная сборка узла */
        var from = Math.max(0, 1 - p * 1.6);
        explodeV = explodeT = from;
        asm.parts.shaft.emissiveIntensity = Math.max(0, 0.9 * (1 - p * 2.2));
        if (p > 0.72) {
          var g = Math.sin((p - 0.72) / 0.28 * Math.PI) * 0.55;
          Object.keys(asm.materials).forEach(function (k) {
            if (k === 'coil') { return; }
            asm.materials[k].emissive.setHex(0x2e7d32);
            asm.materials[k].emissiveIntensity = g;
          });
        }
      }
    }

    /* ---------- видимость и размеры ---------- */
    var visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; },
        { rootMargin: '80px' }).observe(stage);
    }
    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) { return; }
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    if ('ResizeObserver' in window) { new ResizeObserver(resize).observe(stage); }
    else { window.addEventListener('resize', resize); }
    resize();

    /* ---------- главный цикл кадра ---------- */
    var t = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible || document.hidden) { return; }
      t = now * 0.001;

      /* камера: сглаживание к цели */
      if (autoSpin && !dragging && !cycle.on) { orbit.tTheta += 0.0028; }
      if (cycle.on && !dragging) { orbit.tTheta += 0.0016; }
      orbit.r += (orbit.tr - orbit.r) * 0.12;
      orbit.theta += (orbit.tTheta - orbit.theta) * 0.14;
      orbit.phi += (orbit.tPhi - orbit.phi) * 0.14;
      camera.position.set(
        orbit.target.x + orbit.r * Math.sin(orbit.phi) * Math.cos(orbit.theta),
        orbit.target.y + orbit.r * Math.cos(orbit.phi),
        orbit.target.z + orbit.r * Math.sin(orbit.phi) * Math.sin(orbit.theta));
      camera.lookAt(orbit.target);

      /* разнесение */
      if (!cycle.on) { explodeV += (explodeT - explodeV) * 0.1; }
      applyExplode();

      /* УЗ-режим: лёгкая вибрация узла */
      if (lightMode === 'uz' && !REDUCED) {
        asm.root.position.y = Math.sin(t * 42) * 0.006;
      } else if (lightMode !== 'uz') {
        asm.root.position.y = 0;
      }

      /* пульс меди в режиме ТВЧ */
      if (lightMode === 'tvch' && !cycle.on) {
        asm.materials.coil.emissiveIntensity = 0.45 + 0.3 * Math.sin(t * 2.4);
      }
      if (copperPt.userData.base != null) { copperPt.intensity = copperPt.userData.base; }

      if (cycle.on) { cycleTick(now); }
      ghostTick();

      if (calloutsOn) { updateCallouts(); }
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }

  return { init: init, webglOK: webglOK };
})();
