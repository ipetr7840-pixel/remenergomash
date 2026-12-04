/**
 * Сцена Three.js: демонстрационный механический узел (вал, шестерня, втулка, индуктор, фланец, крепёж).
 * Это условная модель, не чертёж и не изделие предприятия.
 * Публичный API: window.RemScene.init(container, { lite }) -> { handleResize, dispose, resetView } | null
 */
(function () {
  'use strict';

  function renderFallback(container, reason) {
    const message = reason === 'webgl'
      ? 'Интерактивная модель недоступна: браузер не смог запустить WebGL.'
      : 'Интерактивная модель недоступна: не загрузилась библиотека Three.js.';
    container.innerHTML =
      '<div class="scene-fallback">' +
      '<svg viewBox="0 0 640 360" role="img" aria-label="Условная схема механического узла: вал, шестерня, фланец">' +
      '<defs><pattern id="fb-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      '<line x1="0" y1="0" x2="0" y2="6" stroke="#7D8791" stroke-width="0.8"/></pattern></defs>' +
      '<g fill="none" stroke="#20262D" stroke-width="1.4">' +
      '<path d="M60 170h520v20H60z" fill="url(#fb-hatch)"/>' +
      '<path d="M250 110h90v140h-90z" fill="url(#fb-hatch)"/>' +
      '<path d="M120 135h40v90h-40z" fill="url(#fb-hatch)"/>' +
      '<path d="M470 120h28v120h-28z" fill="url(#fb-hatch)"/>' +
      '<path d="M40 180h560" stroke="#164E87" stroke-dasharray="14 4 3 4" stroke-width="1"/></g>' +
      '</svg><p>' + message + '</p></div>';
  }

  function initThreeJsStand(container, options) {
    const opts = options || {};
    const lite = Boolean(opts.lite);
    if (!container) return null;

    if (typeof window.THREE === 'undefined') {
      renderFallback(container, 'script');
      return null;
    }

    const THREE = window.THREE;

    // 1. Прозрачная сцена и WebGLRenderer без «коробки»
    const scene = new THREE.Scene();
    scene.background = null;

    const initialWidth = container.clientWidth || 720;
    const initialHeight = container.clientHeight || 410;

    const camera = new THREE.PerspectiveCamera(33, initialWidth / initialHeight, 0.1, 100);
    camera.position.set(5.3, 3.0, 6.6);
    camera.lookAt(0, 0, 0);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !lite,
        alpha: true,
        powerPreference: lite ? 'default' : 'high-performance'
      });
    } catch (err) {
      renderFallback(container, 'webgl');
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(initialWidth, initialHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 1.75));
    if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
    }
    if (THREE.sRGBEncoding !== undefined) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Процедурная карта окружения через THREE.PMREMGenerator для стальных бликов
    if (typeof THREE.PMREMGenerator === 'function') {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      if (typeof pmremGenerator.compileCubemapShader === 'function') {
        pmremGenerator.compileCubemapShader();
      }

      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xD8E0E8);

      // Верхний широкий студийный софтбокс
      const topSoftbox = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.MeshBasicMaterial({ color: 0xFFFFFF, side: THREE.DoubleSide })
      );
      topSoftbox.position.set(0, 11, 0);
      topSoftbox.rotation.x = Math.PI / 2;
      envScene.add(topSoftbox);

      // Передний правый светлый рефлектор
      const keyReflector = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 14),
        new THREE.MeshBasicMaterial({ color: 0xF9FBFF, side: THREE.DoubleSide })
      );
      keyReflector.position.set(11, 4, 9);
      keyReflector.lookAt(0, 0, 0);
      envScene.add(keyReflector);

      // Левый контрастный тёмно-антрацитовый рефлектор (формирует глубокие металлические градиенты)
      const darkReflectorLeft = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 14),
        new THREE.MeshBasicMaterial({ color: 0x1A2027, side: THREE.DoubleSide })
      );
      darkReflectorLeft.position.set(-11, -1, 7);
      darkReflectorLeft.lookAt(0, 0, 0);
      envScene.add(darkReflectorLeft);

      // Нижний тёмный рефлектор станины
      const darkReflectorBottom = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.MeshBasicMaterial({ color: 0x222831, side: THREE.DoubleSide })
      );
      darkReflectorBottom.position.set(0, -10, 0);
      darkReflectorBottom.rotation.x = Math.PI / 2;
      envScene.add(darkReflectorBottom);

      // Контровой холодный рефлектор для чёткой фаски
      const rimReflector = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 12),
        new THREE.MeshBasicMaterial({ color: 0xE8F1FA, side: THREE.DoubleSide })
      );
      rimReflector.position.set(-6, 7, -11);
      rimReflector.lookAt(0, 0, 0);
      envScene.add(rimReflector);

      const envRenderTarget = pmremGenerator.fromScene(envScene, 0.03);
      scene.environment = envRenderTarget.texture;
      pmremGenerator.dispose();
    }

    // 3. Дополнительное студийное освещение
    const hemiLight = new THREE.HemisphereLight(0xFFFFFF, 0xC6D0DA, 0.9);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xFFFFFF, 0.85);
    keyLight.position.set(8, 12, 9);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xEEF4FA, 0.55);
    fillLight.position.set(-9, 5, 7);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xDCE8F5, 0.5);
    rimLight.position.set(0, -8, -10);
    scene.add(rimLight);

    // 4. Реалистичные материалы шлифованной и воронёной/закалённой стали
    const materials = {
      groundSteel: new THREE.MeshStandardMaterial({
        color: 0xE2E7EC,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      }),
      gearAlloySteel: new THREE.MeshStandardMaterial({
        color: 0xCED5DC,
        metalness: 0.86,
        roughness: 0.25,
        envMapIntensity: 1.2
      }),
      housingSteel: new THREE.MeshStandardMaterial({
        color: 0xB8C1CB,
        metalness: 0.82,
        roughness: 0.28,
        envMapIntensity: 1.15
      }),
      bluedHardenedSteel: new THREE.MeshStandardMaterial({
        color: 0x262B30,
        metalness: 0.85,
        roughness: 0.25,
        envMapIntensity: 1.2
      }),
      copperInductor: new THREE.MeshStandardMaterial({
        color: 0xB87348,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      }),
      fastenerDarkSteel: new THREE.MeshStandardMaterial({
        color: 0x262B30,
        metalness: 0.85,
        roughness: 0.25,
        envMapIntensity: 1.15
      })
    };

    const allMaterials = Object.values(materials);

    // Материал деликатных инженерных граней (THREE.EdgesGeometry)
    const edgeLineMaterial = new THREE.LineBasicMaterial({
      color: 0x121519,
      transparent: true,
      opacity: 0.18
    });

    const addCadEdges = (mesh, thresholdAngle = 24) => {
      const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
      const lineSegments = new THREE.LineSegments(edgesGeo, edgeLineMaterial);
      mesh.add(lineSegments);
      return mesh;
    };

    const rotateAlongX = (mesh) => {
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    };

    const assemblyRoot = new THREE.Group();
    scene.add(assemblyRoot);

    // ------------------------------------------------------------------------
    // УЗЕЛ А: Ступенчатый шлицевой вал с фасками и воронёными закалёнными зонами
    // ------------------------------------------------------------------------
    const shaftGroup = new THREE.Group();

    const shaftCenter = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.8, 48), materials.groundSteel))
    );
    shaftGroup.add(shaftCenter);

    const shaftCollar = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.26, 48), materials.groundSteel))
    );
    shaftCollar.position.x = -0.95;
    shaftGroup.add(shaftCollar);

    const shaftLeftSplineCore = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.85, 40), materials.groundSteel))
    );
    shaftLeftSplineCore.position.x = -1.95;
    shaftGroup.add(shaftLeftSplineCore);

    const chamferLeft = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.14, 40), materials.groundSteel))
    );
    chamferLeft.position.x = -2.94;
    shaftGroup.add(chamferLeft);

    // 12 прямобочных шлицев с чёткими контурными гранями
    const splineCount = 12;
    const splineGeo = new THREE.BoxGeometry(1.55, 0.085, 0.075);
    for (let i = 0; i < splineCount; i++) {
      const angle = (i / splineCount) * Math.PI * 2;
      const splineMesh = addCadEdges(new THREE.Mesh(splineGeo, materials.gearAlloySteel));
      splineMesh.position.set(
        -1.98,
        Math.cos(angle) * 0.55,
        Math.sin(angle) * 0.55
      );
      splineMesh.rotation.x = -angle;
      shaftGroup.add(splineMesh);
    }

    const shaftRightJournal = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.9, 48), materials.groundSteel))
    );
    shaftRightJournal.position.x = 1.85;
    shaftGroup.add(shaftRightJournal);

    // Тёмная воронёная/закалённая втулка ТВЧ на валу (0x262b30)
    const tvchBand = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.592, 0.592, 0.56, 48), materials.bluedHardenedSteel))
    );
    tvchBand.position.x = 1.45;
    shaftGroup.add(tvchBand);

    const chamferRight = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.49, 0.14, 40), materials.groundSteel))
    );
    chamferRight.position.x = 2.87;
    shaftGroup.add(chamferRight);

    const boreLeft = rotateAlongX(
      new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), materials.bluedHardenedSteel)
    );
    boreLeft.position.x = -3.01;
    shaftGroup.add(boreLeft);

    const boreRight = rotateAlongX(
      new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), materials.bluedHardenedSteel)
    );
    boreRight.position.x = 2.94;
    shaftGroup.add(boreRight);

    assemblyRoot.add(shaftGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Б: Цилиндрическое зубчатое колесо с реальными зубьями и гранями
    // ------------------------------------------------------------------------
    const gearGroup = new THREE.Group();

    const gearHub = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.92, 48), materials.gearAlloySteel))
    );
    gearGroup.add(gearHub);

    const gearWeb = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.42, 48), materials.housingSteel))
    );
    gearGroup.add(gearWeb);

    const gearRim = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.72, 56), materials.gearAlloySteel))
    );
    gearGroup.add(gearRim);

    const teethCount = 28;
    const toothGeo = new THREE.BoxGeometry(0.70, 0.22, 0.115);
    for (let i = 0; i < teethCount; i++) {
      const angle = (i / teethCount) * Math.PI * 2;
      const tooth = addCadEdges(new THREE.Mesh(toothGeo, materials.groundSteel));
      const radius = 1.68;
      tooth.position.set(
        0,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius
      );
      tooth.rotation.x = -angle;
      gearGroup.add(tooth);
    }

    const holeCount = 6;
    const reliefGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.46, 24);
    for (let i = 0; i < holeCount; i++) {
      const angle = (i / holeCount) * Math.PI * 2;
      const relief = addCadEdges(rotateAlongX(new THREE.Mesh(reliefGeo, materials.bluedHardenedSteel)));
      relief.position.set(0, Math.cos(angle) * 1.2, Math.sin(angle) * 1.2);
      gearGroup.add(relief);
    }

    assemblyRoot.add(gearGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ В: Корпусная обойма подшипникового узла с воронёным кольцом
    // ------------------------------------------------------------------------
    const sleeveGroup = new THREE.Group();

    const sleeveBody = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.95, 48), materials.housingSteel))
    );
    sleeveBody.position.x = -1.45;
    sleeveGroup.add(sleeveBody);

    const sleeveFlange = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.22, 48), materials.gearAlloySteel))
    );
    sleeveFlange.position.x = -1.08;
    sleeveGroup.add(sleeveFlange);

    const sleeveGroove = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.135, 1.135, 0.14, 48), materials.bluedHardenedSteel))
    );
    sleeveGroove.position.x = -1.55;
    sleeveGroup.add(sleeveGroove);

    assemblyRoot.add(sleeveGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Г: Двухвитковый медный водоохлаждаемый индуктор ТВЧ
    // ------------------------------------------------------------------------
    const inductorGroup = new THREE.Group();

    const coilGeometry = new THREE.TorusGeometry(0.88, 0.065, 20, 56);
    const coilTurn1 = new THREE.Mesh(coilGeometry, materials.copperInductor);
    coilTurn1.rotation.y = Math.PI / 2;
    coilTurn1.position.x = 1.32;
    inductorGroup.add(coilTurn1);

    const coilTurn2 = new THREE.Mesh(coilGeometry, materials.copperInductor);
    coilTurn2.rotation.y = Math.PI / 2;
    coilTurn2.position.x = 1.54;
    inductorGroup.add(coilTurn2);

    const busbarGeo = new THREE.BoxGeometry(0.28, 0.55, 0.09);
    const busbarTop = addCadEdges(new THREE.Mesh(busbarGeo, materials.copperInductor));
    busbarTop.position.set(1.43, 1.12, 0.12);
    inductorGroup.add(busbarTop);

    const busbarBottom = addCadEdges(new THREE.Mesh(busbarGeo, materials.copperInductor));
    busbarBottom.position.set(1.43, 1.12, -0.12);
    inductorGroup.add(busbarBottom);

    const isolatorBlock = addCadEdges(
      new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.42), materials.bluedHardenedSteel)
    );
    isolatorBlock.position.set(1.43, 1.38, 0);
    inductorGroup.add(isolatorBlock);

    assemblyRoot.add(inductorGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Д: Прижимной фланец с кольцом шестигранных болтов
    // ------------------------------------------------------------------------
    const flangeGroup = new THREE.Group();

    const flangePlate = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.26, 48), materials.groundSteel))
    );
    flangePlate.position.x = 2.15;
    flangeGroup.add(flangePlate);

    const flangeBoss = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.34, 48), materials.gearAlloySteel))
    );
    flangeBoss.position.x = 1.92;
    flangeGroup.add(flangeBoss);

    const boltCount = 8;
    const hexHeadGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.09, 6);
    const washerGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.025, 24);
    const shankGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.42, 16);

    for (let i = 0; i < boltCount; i++) {
      const angle = (i / boltCount) * Math.PI * 2;
      const boltRadius = 1.04;
      const yPos = Math.cos(angle) * boltRadius;
      const zPos = Math.sin(angle) * boltRadius;

      const boltUnit = new THREE.Group();

      const hexHead = addCadEdges(rotateAlongX(new THREE.Mesh(hexHeadGeo, materials.fastenerDarkSteel)));
      hexHead.position.x = 2.33;
      boltUnit.add(hexHead);

      const washer = rotateAlongX(new THREE.Mesh(washerGeo, materials.groundSteel));
      washer.position.x = 2.285;
      boltUnit.add(washer);

      const shank = rotateAlongX(new THREE.Mesh(shankGeo, materials.fastenerDarkSteel));
      shank.position.x = 2.08;
      boltUnit.add(shank);

      boltUnit.position.set(0, yPos, zPos);
      flangeGroup.add(boltUnit);
    }

    assemblyRoot.add(flangeGroup);

    const DEFAULT_ROT_X = 0.24;
    const DEFAULT_ROT_Y = -0.52;
    assemblyRoot.rotation.set(DEFAULT_ROT_X, DEFAULT_ROT_Y, 0);

    // 5. Интерактивное вращение с инерцией затухания (damping) и взрыв-схема (lerp)
    let isDragging = false;
    let prevPointerX = 0;
    let prevPointerY = 0;
    let targetRotX = DEFAULT_ROT_X;
    let targetRotY = DEFAULT_ROT_Y;
    let velocityX = 0;
    let velocityY = 0;
    let autoRotateEnabled = true;

    let currentExplodeFactor = 0;
    let targetExplodeFactor = 0;

    // Состояние, управляемое прокруткой страницы, и ручное управление кнопками
    let manualExplode = 0;
    let storyExplode = 0;
    let storyCad = false;
    let storyYaw = 0;
    let storyExplodeOn = false;
    let tiltX = 0;
    let tiltY = 0;
    let tiltTargetX = 0;
    let tiltTargetY = 0;
    let fitScale = 1;
    let viewShift = 0;
    let wireframeApplied = null;

    const explodeOffsets = {
      sleeve: -1.28,
      shaft: -0.38,
      gear: -0.13,
      inductor: 0.59,
      flange: 1.22
    };

    const domCanvas = renderer.domElement;
    domCanvas.setAttribute('role', 'img');
    domCanvas.setAttribute('aria-label', 'Демонстрационная 3D-модель механического узла. Вращение: перетаскивание.');

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) autoRotateEnabled = false;

    const baseCameraPosition = camera.position.clone();
    let zoomTarget = 1;
    let zoomCurrent = 1;
    const ZOOM_MIN = 0.68;
    const ZOOM_MAX = 1.45;

    const cleanups = [];
    const listen = (target, type, handler, opts) => {
      target.addEventListener(type, handler, opts);
      cleanups.push(() => target.removeEventListener(type, handler, opts));
    };

    // Управление: Pointer Events (мышь и касание). Вертикальный скролл страницы на телефоне сохраняется (touch-action: pan-y).
    let activePointerId = null;
    listen(domCanvas, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointerId = e.pointerId;
      isDragging = true;
      autoRotateEnabled = false;
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;
      velocityX = 0;
      velocityY = 0;
      try { domCanvas.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
      domCanvas.classList.add('is-grabbing');
      wake();
    });
    listen(domCanvas, 'pointermove', (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const deltaX = e.clientX - prevPointerX;
      const deltaY = e.clientY - prevPointerY;
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;
      velocityY = deltaX * 0.0065;
      velocityX = e.pointerType === 'mouse' ? deltaY * 0.0055 : 0;
      targetRotY += velocityY;
      targetRotX = Math.max(-1.1, Math.min(1.1, targetRotX + velocityX));
      wake();
    });
    const endDrag = (e) => {
      if (e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;
      domCanvas.classList.remove('is-grabbing');
      wake();
    };
    listen(domCanvas, 'pointerup', endDrag);
    listen(domCanvas, 'pointercancel', endDrag);
    listen(domCanvas, 'wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom(zoomTarget * (e.deltaY > 0 ? 1.06 : 0.94));
    }, { passive: false });
    listen(domCanvas, 'keydown', (e) => {
      if (e.key === 'ArrowLeft') { targetRotY -= 0.12; autoRotateEnabled = false; wake(); }
      if (e.key === 'ArrowRight') { targetRotY += 0.12; autoRotateEnabled = false; wake(); }
      if (e.key === 'ArrowUp') { targetRotX = Math.max(-1.1, targetRotX - 0.1); wake(); }
      if (e.key === 'ArrowDown') { targetRotX = Math.min(1.1, targetRotX + 0.1); wake(); }
    });
    domCanvas.tabIndex = 0;

    function setZoom(value) {
      zoomTarget = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value));
      wake();
    }

    // Режимы: твердотельная модель / чертёжная сетка (CAD) / взрыв-схема (независимый переключатель)
    const state = { cad: false, explode: false };
    const modeButtons = Array.from(document.querySelectorAll('[data-3d-mode]'));
    const hudModeLabel = document.getElementById('hud-mode-label');

    function setWireframeMode(enabled) {
      if (wireframeApplied === enabled) return;
      wireframeApplied = enabled;
      allMaterials.forEach((mat) => {
        mat.wireframe = enabled;
      });
      highlightCache.forEach((clone) => { clone.wireframe = enabled; });
      edgeLineMaterial.opacity = enabled ? 0.06 : 0.18;
    }

    // Итоговые цели сцены: ручное управление и прокрутка складываются
    function syncGoals() {
      targetExplodeFactor = Math.max(manualExplode, storyExplode);
      setWireframeMode(state.cad || storyCad);
    }

    function applyModes() {
      manualExplode = state.explode ? 1 : 0;
      syncGoals();
      const cadOn = state.cad || storyCad;
      const explodeOn = manualExplode > 0 || storyExplode > 0.5;
      modeButtons.forEach((btn) => {
        const mode = btn.getAttribute('data-3d-mode');
        if (mode !== 'solid' && mode !== 'cad' && mode !== 'explode') return;
        const on = mode === 'solid' ? !cadOn : mode === 'cad' ? cadOn : explodeOn;
        btn.setAttribute('aria-pressed', String(on));
        btn.classList.toggle('is-active', on);
      });
      if (hudModeLabel) {
        hudModeLabel.textContent =
          (cadOn ? 'Чертёжная сетка (CAD)' : 'Твердотельная модель') + (explodeOn ? ', взрыв-схема' : '');
      }
      wake();
    }

    function resetView() {
      state.cad = false;
      state.explode = false;
      targetRotX = DEFAULT_ROT_X;
      targetRotY = DEFAULT_ROT_Y;
      velocityX = 0;
      velocityY = 0;
      zoomTarget = 1;
      autoRotateEnabled = !reducedMotion;
      applyModes();
    }

    modeButtons.forEach((btn) => {
      listen(btn, 'click', () => {
        const mode = btn.getAttribute('data-3d-mode');
        if (mode === 'solid') state.cad = false;
        else if (mode === 'cad') state.cad = true;
        else if (mode === 'explode') state.explode = !state.explode;
        else if (mode === 'reset') { resetView(); return; }
        else if (mode === 'zoom-in') { setZoom(zoomTarget * 0.88); return; }
        else if (mode === 'zoom-out') { setZoom(zoomTarget * 1.14); return; }
        applyModes();
      });
    });

    function handleResize() {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      // Компоновка: на ширине от 992 px канвас занимает отдельную колонку справа, ниже стоит поверх всей ширины
      const wide = window.innerWidth >= 992;
      // Масштаб кадра: модель занимает примерно половину ширины на широком экране
      const targetShare = wide ? 0.66 : 0.78;
      fitScale = Math.max(1, (1.24 * height) / (targetShare * width));
      viewShift = 0;
      const area = width * height;
      const dprCap = lite ? 1.25 : (area > 1100000 ? 1.5 : 1.75);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      renderer.setSize(width, height);
      camera.aspect = width / height;
      if (viewShift) camera.setViewOffset(width, height, -viewShift * width, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      wake();
    }

    let resizeObserver = null;
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    }

    // Рендер идёт только когда сцена видна, вкладка активна и контекст WebGL жив
    let inView = true;
    let tabVisible = !document.hidden;
    let contextLost = false;
    let rafId = 0;
    let disposed = false;

    let visibilityObserver = null;
    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        if (inView) wake();
      }, { threshold: 0.02 });
      visibilityObserver.observe(container);
    }
    listen(document, 'visibilitychange', () => {
      tabVisible = !document.hidden;
      if (tabVisible) wake();
    });
    listen(domCanvas, 'webglcontextlost', (e) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    });
    listen(domCanvas, 'webglcontextrestored', () => {
      contextLost = false;
      wake();
    });

    const lerp = (start, end, alpha) => start + (end - start) * alpha;

    function step() {
      rafId = 0;
      if (disposed || contextLost || !inView || !tabVisible) return;

      let moving = isDragging;
      const storyIdle = storyExplode < 0.001 && storyYaw === 0 && !storyCad;
      const autoNow = autoRotateEnabled && storyIdle;
      tiltX = lerp(tiltX, tiltTargetX, 0.06);
      tiltY = lerp(tiltY, tiltTargetY, 0.06);
      if (!isDragging) {
        if (autoNow) {
          targetRotY += 0.0022;
          moving = true;
        } else if (Math.abs(velocityX) > 0.0001 || Math.abs(velocityY) > 0.0001) {
          targetRotY += velocityY;
          targetRotX = Math.max(-1.1, Math.min(1.1, targetRotX + velocityX));
          velocityY *= 0.92;
          velocityX *= 0.92;
          moving = true;
        }
      }

      const goalY = targetRotY + storyYaw + tiltY;
      const goalX = targetRotX + tiltX;
      const dRotY = goalY - assemblyRoot.rotation.y;
      const dRotX = goalX - assemblyRoot.rotation.x;
      const dExplode = targetExplodeFactor - currentExplodeFactor;
      const dZoom = zoomTarget - zoomCurrent;

      assemblyRoot.rotation.y = lerp(assemblyRoot.rotation.y, goalY, 0.1);
      assemblyRoot.rotation.x = lerp(assemblyRoot.rotation.x, goalX, 0.1);
      currentExplodeFactor = lerp(currentExplodeFactor, targetExplodeFactor, 0.085);
      zoomCurrent = lerp(zoomCurrent, zoomTarget, 0.12);

      // Хвост интерполяции: точное возвращение деталей в исходные положения
      if (Math.abs(dExplode) < 0.0005) currentExplodeFactor = targetExplodeFactor;
      if (Math.abs(dZoom) < 0.0005) zoomCurrent = zoomTarget;

      sleeveGroup.position.x = explodeOffsets.sleeve * currentExplodeFactor;
      shaftGroup.position.x = explodeOffsets.shaft * currentExplodeFactor;
      gearGroup.position.x = explodeOffsets.gear * currentExplodeFactor;
      inductorGroup.position.x = explodeOffsets.inductor * currentExplodeFactor;
      flangeGroup.position.x = explodeOffsets.flange * currentExplodeFactor;

      if (!reducedMotion && autoNow) {
        gearGroup.rotation.x += 0.0035;
        shaftGroup.rotation.x += 0.0035;
      }

      camera.position.copy(baseCameraPosition).multiplyScalar(zoomCurrent * fitScale * (1 + 0.5 * currentExplodeFactor));
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      updateLabels();

      const settling = Math.abs(dRotY) > 0.0005 || Math.abs(dRotX) > 0.0005 ||
        Math.abs(dExplode) >= 0.0005 || Math.abs(dZoom) >= 0.0005 ||
        Math.abs(tiltTargetX - tiltX) > 0.0005 || Math.abs(tiltTargetY - tiltY) > 0.0005;
      if (moving || settling) rafId = requestAnimationFrame(step);
    }

    // Выноски деталей: HTML-подписи привязываются к 3D-позициям деталей
    const groupMap = { shaft: shaftGroup, gear: gearGroup, sleeve: sleeveGroup, inductor: inductorGroup, flange: flangeGroup };
    let labelItems = [];
    const labelVector = new THREE.Vector3();

    function setLabels(items) {
      labelItems = (items || []).filter((it) => groupMap[it.part] && it.el).map((it) => ({ group: groupMap[it.part], el: it.el }));
    }

    function updateLabels() {
      if (!labelItems.length) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      const visibility = Math.max(0, Math.min(1, (currentExplodeFactor - 0.45) * 2.2));
      labelItems.forEach((item) => {
        item.el.style.opacity = visibility.toFixed(2);
        if (visibility <= 0) return;
        item.group.getWorldPosition(labelVector);
        labelVector.project(camera);
        const x = (labelVector.x * 0.5 + 0.5) * width;
        const y = (-labelVector.y * 0.5 + 0.5) * height;
        item.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      });
    }

    // Выбор деталей: raycasting при наведении и клике. Подсвечиваются копии материалов,
    // поэтому детали с общим материалом не влияют друг на друга.
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const highlightCache = new Map(); // исходный материал -> копия с медной подсветкой
    const highlighted = new Map();    // mesh -> исходный материал
    const onSelectCallback = typeof opts.onSelect === 'function' ? opts.onSelect : null;
    let hoverPart = null;
    let selectedPart = null;
    let downX = 0;
    let downY = 0;
    let hoverQueued = false;
    let hoverX = 0;
    let hoverY = 0;

    function partOfObject(obj) {
      let node = obj;
      while (node) {
        const keys = Object.keys(groupMap);
        for (let i = 0; i < keys.length; i += 1) {
          if (groupMap[keys[i]] === node) return keys[i];
        }
        node = node.parent;
      }
      return null;
    }

    function pickPartAt(clientX, clientY) {
      const rect = domCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointerNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(Object.keys(groupMap).map((k) => groupMap[k]), true);
      for (let i = 0; i < hits.length; i += 1) {
        const obj = hits[i].object;
        if (obj.isLine || obj.isLineSegments) continue;
        const key = partOfObject(obj);
        if (key) return key;
      }
      return null;
    }

    function highlightMaterial(mat) {
      let clone = highlightCache.get(mat);
      if (!clone) {
        clone = mat.clone();
        if (clone.emissive) {
          clone.emissive.set(0xA9582B);
          clone.emissiveIntensity = 0.42;
        }
        clone.wireframe = mat.wireframe;
        highlightCache.set(mat, clone);
      }
      return clone;
    }

    function applyHighlight() {
      const wanted = [hoverPart, selectedPart].filter(Boolean);
      highlighted.forEach((original, mesh) => {
        if (wanted.indexOf(partOfObject(mesh)) === -1) {
          mesh.material = original;
          highlighted.delete(mesh);
        }
      });
      wanted.forEach((key) => {
        groupMap[key].traverse((mesh) => {
          if (!mesh.isMesh || highlighted.has(mesh)) return;
          const mat = mesh.material;
          if (!mat || Array.isArray(mat) || !mat.emissive) return;
          highlighted.set(mesh, mat);
          mesh.material = highlightMaterial(mat);
        });
      });
      wake();
    }

    function setHover(key) {
      if (key === hoverPart) return;
      hoverPart = key;
      domCanvas.style.cursor = key ? 'pointer' : '';
      applyHighlight();
    }

    function selectPart(key, silent) {
      const next = key && groupMap[key] ? key : null;
      if (next === selectedPart) return;
      selectedPart = next;
      applyHighlight();
      if (onSelectCallback && !silent) onSelectCallback(selectedPart);
    }

    listen(domCanvas, 'pointermove', (e) => {
      if (isDragging || e.pointerType === 'touch') return;
      hoverX = e.clientX;
      hoverY = e.clientY;
      if (hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(() => {
        hoverQueued = false;
        if (disposed || isDragging) return;
        setHover(pickPartAt(hoverX, hoverY));
      });
    });
    listen(domCanvas, 'pointerleave', () => { if (!isDragging) setHover(null); });
    listen(domCanvas, 'pointerdown', (e) => { downX = e.clientX; downY = e.clientY; setHover(null); });
    listen(domCanvas, 'pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return; // это было вращение, а не клик
      const key = pickPartAt(e.clientX, e.clientY);
      selectPart(key === selectedPart ? null : key);
    });

    // Состояние от прокрутки страницы: { explode: 0..1, cad: bool, yaw: радианы }
    function setStory(o) {
      const next = o || {};
      storyExplode = Math.max(0, Math.min(1, next.explode || 0));
      storyYaw = reducedMotion ? 0 : (next.yaw || 0);
      const cad = Boolean(next.cad);
      const explodeOn = storyExplode > 0.5;
      const modeChanged = cad !== storyCad || explodeOn !== storyExplodeOn;
      storyCad = cad;
      storyExplodeOn = explodeOn;
      if (modeChanged) applyModes(); else { syncGoals(); wake(); }
    }

    // Лёгкий параллакс от курсора (только мышь, без reduced-motion)
    const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (finePointer && !reducedMotion) {
      listen(window, 'pointermove', (e) => {
        if (!inView || isDragging) return;
        tiltTargetY = (e.clientX / window.innerWidth - 0.5) * 0.16;
        tiltTargetX = (e.clientY / window.innerHeight - 0.5) * 0.08;
        wake();
      });
    }

    function wake() {
      if (disposed || contextLost || rafId) return;
      rafId = requestAnimationFrame(step);
    }

    function dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      cleanups.forEach((fn) => fn());
      if (resizeObserver) resizeObserver.disconnect();
      if (visibilityObserver) visibilityObserver.disconnect();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => m.dispose());
        }
      });
      highlighted.forEach((original, mesh) => { mesh.material = original; });
      highlightCache.forEach((clone) => clone.dispose());
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
      if (domCanvas.parentNode) domCanvas.parentNode.removeChild(domCanvas);
    }

    applyModes();
    handleResize();
    wake();

    return { handleResize, dispose, resetView, setStory, setLabels, selectPart };
  }

  window.RemScene = { init: initThreeJsStand };
})();
