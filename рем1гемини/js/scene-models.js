(function (global) {
  'use strict';
  const REM = (global.REM = global.REM || {});

  function createMachinedTextures() {
    // 1. Brushed / turned steel roughness & bump canvas map
    const c1 = document.createElement('canvas');
    c1.width = 512;
    c1.height = 512;
    const ctx1 = c1.getContext('2d');
    ctx1.fillStyle = '#808080';
    ctx1.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = 105 + Math.floor(Math.sin(y * 0.45) * 18 + (Math.random() - 0.5) * 38);
      ctx1.fillStyle = `rgb(${v},${v},${v})`;
      ctx1.fillRect(0, y, 512, 1);
    }
    const brushedMap = new THREE.CanvasTexture(c1);
    brushedMap.wrapS = THREE.RepeatWrapping;
    brushedMap.wrapT = THREE.RepeatWrapping;
    brushedMap.repeat.set(2, 3);

    // 2. Milled crosshatch / subtle face pattern
    const c2 = document.createElement('canvas');
    c2.width = 512;
    c2.height = 512;
    const ctx2 = c2.getContext('2d');
    ctx2.fillStyle = '#787878';
    ctx2.fillRect(0, 0, 512, 512);
    ctx2.strokeStyle = 'rgba(220,220,220,0.16)';
    ctx2.lineWidth = 1;
    for (let r = 12; r < 640; r += 7) {
      ctx2.beginPath();
      ctx2.arc(256, 256, r, 0, Math.PI * 2);
      ctx2.stroke();
    }
    const milledMap = new THREE.CanvasTexture(c2);
    milledMap.wrapS = THREE.RepeatWrapping;
    milledMap.wrapT = THREE.RepeatWrapping;

    return { brushedMap, milledMap };
  }

  function createMaterialLibrary(envMap) {
    const tex = createMachinedTextures();

    const make = (opts) => {
      const mat = new THREE.MeshStandardMaterial(Object.assign({
        envMap: envMap || null,
        envMapIntensity: 1.25
      }, opts));
      return mat;
    };

    return {
      milledSteel: make({
        color: 0x9aa4b2,
        metalness: 0.88,
        roughness: 0.34,
        roughnessMap: tex.milledMap,
        bumpMap: tex.milledMap,
        bumpScale: 0.008
      }),
      turnedSteel: make({
        color: 0xb2bcc9,
        metalness: 0.90,
        roughness: 0.28,
        roughnessMap: tex.brushedMap,
        bumpMap: tex.brushedMap,
        bumpScale: 0.007
      }),
      groundChrome: make({
        color: 0xdce4ee,
        metalness: 0.96,
        roughness: 0.14,
        roughnessMap: tex.brushedMap
      }),
      darkOxideSteel: make({
        color: 0x3b4452,
        metalness: 0.80,
        roughness: 0.42,
        roughnessMap: tex.milledMap
      }),
      castHousing: make({
        color: 0x5c6776,
        metalness: 0.78,
        roughness: 0.44,
        roughnessMap: tex.milledMap,
        bumpMap: tex.milledMap,
        bumpScale: 0.012
      }),
      brass: make({
        color: 0xd4a44a,
        metalness: 0.90,
        roughness: 0.25,
        roughnessMap: tex.brushedMap
      }),
      copper: make({
        color: 0xd87a4a,
        metalness: 0.92,
        roughness: 0.22,
        roughnessMap: tex.brushedMap
      }),
      ferrite: make({
        color: 0x242933,
        metalness: 0.35,
        roughness: 0.65
      }),
      ceramic: make({
        color: 0xd9d5c9,
        metalness: 0.05,
        roughness: 0.52
      }),
      thermalSteel: make({
        color: 0x9aa4b2,
        metalness: 0.88,
        roughness: 0.30,
        roughnessMap: tex.brushedMap,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0
      })
    };
  }

  // Helper: attach clickable metadata & blueprint edge lines to a part group
  function registerPart(parent, group, info, explodeVec, isThermalTarget) {
    group.userData.isPartRoot = true;
    group.userData.partInfo = info;
    group.userData.basePos = group.position.clone();
    group.userData.explodeOffset = explodeVec || new THREE.Vector3(0, 0, 0);
    group.userData.isThermalTarget = !!isThermalTarget;

    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.userData.partRoot = group;
        obj.userData.origMaterial = obj.material;

        // Pre-build crisp technical edge lines for Wireframe/Blueprint & Hover states
        const edgesGeo = new THREE.EdgesGeometry(obj.geometry, 26);
        const edgeMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.0
        });
        const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
        edgeLines.userData.isBlueprintEdge = true;
        edgeLines.raycast = function () {}; // Never block mesh raycasting
        obj.add(edgeLines);
      }
    });

    parent.add(group);
    return group;
  }

  // Helper: Build a detailed hex socket cap bolt (head + hex recess + washer + shank)
  function createHexBolt(mats, headR, headH, shankR, shankL) {
    const g = new THREE.Group();
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(headR, headR, headH, 16),
      mats.darkOxideSteel
    );
    head.position.y = headH * 0.5;
    g.add(head);

    const chamfer = new THREE.Mesh(
      new THREE.CylinderGeometry(headR * 0.84, headR, headH * 0.18, 16),
      mats.darkOxideSteel
    );
    chamfer.position.y = headH + headH * 0.09;
    g.add(chamfer);

    const socket = new THREE.Mesh(
      new THREE.CylinderGeometry(headR * 0.48, headR * 0.48, headH * 0.25, 6),
      mats.ferrite
    );
    socket.position.y = headH + 0.01;
    g.add(socket);

    const washer = new THREE.Mesh(
      new THREE.CylinderGeometry(headR * 1.28, headR * 1.28, headH * 0.18, 18),
      mats.groundChrome
    );
    washer.position.y = -headH * 0.09;
    g.add(washer);

    if (shankL > 0) {
      const shank = new THREE.Mesh(
        new THREE.CylinderGeometry(shankR, shankR, shankL, 12),
        mats.darkOxideSteel
      );
      shank.position.y = -shankL * 0.5 - headH * 0.18;
      g.add(shank);
    }
    return g;
  }

  // ====================================================================
  // ASSEMBLY 1: Редукторный вал-шестерня в сборе (shaft-gear)
  // ====================================================================
  function buildShaftGearAssembly(mats) {
    const root = new THREE.Group();
    root.name = 'shaft-gear';

    // --- PART 1: Stepped Splined Shaft (Lathe + ExtrudeGeometry Splines) ---
    const shaftGroup = new THREE.Group();
    const lathePts = [
      new THREE.Vector2(0.01, -2.55),
      new THREE.Vector2(0.32, -2.55),
      new THREE.Vector2(0.37, -2.48), // end chamfer
      new THREE.Vector2(0.37, -1.60), // spline root zone
      new THREE.Vector2(0.33, -1.56), // relief undercut
      new THREE.Vector2(0.33, -1.48),
      new THREE.Vector2(0.46, -1.44), // bearing journal step
      new THREE.Vector2(0.46, -0.78),
      new THREE.Vector2(0.56, -0.74), // gear seating shoulder
      new THREE.Vector2(0.56, 0.58),
      new THREE.Vector2(0.68, 0.62),  // thrust collar
      new THREE.Vector2(0.68, 0.84),
      new THREE.Vector2(0.48, 0.88),  // right journal
      new THREE.Vector2(0.48, 1.85),
      new THREE.Vector2(0.42, 1.90),
      new THREE.Vector2(0.42, 2.38),
      new THREE.Vector2(0.36, 2.45),  // end chamfer
      new THREE.Vector2(0.01, 2.45)
    ];
    const shaftGeo = new THREE.LatheGeometry(lathePts, 48);
    shaftGeo.rotateZ(-Math.PI / 2); // Align shaft along X axis
    const shaftMesh = new THREE.Mesh(shaftGeo, mats.groundChrome);
    shaftGroup.add(shaftMesh);

    // Real extruded splines along left section (X: -2.46 .. -1.62)
    const splineShape = new THREE.Shape();
    const splineCount = 10;
    const rRoot = 0.365;
    const rTip = 0.445;
    for (let i = 0; i < splineCount; i++) {
      const a0 = (i / splineCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / splineCount * 0.14;
      const a2 = a0 + (Math.PI * 2) / splineCount * 0.46;
      const a3 = a0 + (Math.PI * 2) / splineCount * 0.60;
      const p0x = Math.cos(a0) * rRoot, p0y = Math.sin(a0) * rRoot;
      const p1x = Math.cos(a1) * rTip,  p1y = Math.sin(a1) * rTip;
      const p2x = Math.cos(a2) * rTip,  p2y = Math.sin(a2) * rTip;
      const p3x = Math.cos(a3) * rRoot, p3y = Math.sin(a3) * rRoot;
      if (i === 0) splineShape.moveTo(p0x, p0y);
      else splineShape.lineTo(p0x, p0y);
      splineShape.lineTo(p1x, p1y);
      splineShape.lineTo(p2x, p2y);
      splineShape.lineTo(p3x, p3y);
    }
    splineShape.closePath();
    const splineGeo = new THREE.ExtrudeGeometry(splineShape, {
      depth: 0.84,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.015,
      bevelSegments: 2
    });
    splineGeo.rotateY(Math.PI / 2);
    const splineMesh = new THREE.Mesh(splineGeo, mats.turnedSteel);
    splineMesh.position.x = -2.46;
    shaftGroup.add(splineMesh);

    // Keyway bar on right journal
    const keyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.11, 0.14),
      mats.darkOxideSteel
    );
    keyMesh.position.set(1.36, 0.49, 0);
    shaftGroup.add(keyMesh);

    registerPart(root, shaftGroup, {
      code: 'РЭМ-01.01',
      name: 'Ступенчатый шлицевой вал',
      material: 'По КД заказчика (легированная сталь)',
      process: 'Токарно-фрезерная обработка ЧПУ, нарезание эвольвентных/прямобочных шлицев, круглое шлифование шеек и термообработка по чертежу.',
      link: 'machining.html#op-shaft',
      linkLabel: 'Валы и шлицы'
    }, new THREE.Vector3(-0.35, 0, 0), false);

    // --- PART 2: Gear Wheel with Hub & 6 Lightening Holes (ExtrudeGeometry) ---
    const gearGroup = new THREE.Group();
    const gearShape = new THREE.Shape();
    const teeth = 22;
    const rDed = 1.24;
    const rAdd = 1.44;
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.16;
      const a2 = a0 + step * 0.44;
      const a3 = a0 + step * 0.60;
      const x0 = Math.cos(a0) * rDed, y0 = Math.sin(a0) * rDed;
      const x1 = Math.cos(a1) * rAdd, y1 = Math.sin(a1) * rAdd;
      const x2 = Math.cos(a2) * rAdd, y2 = Math.sin(a2) * rAdd;
      const x3 = Math.cos(a3) * rDed, y3 = Math.sin(a3) * rDed;
      if (i === 0) gearShape.moveTo(x0, y0);
      else gearShape.lineTo(x0, y0);
      gearShape.lineTo(x1, y1);
      gearShape.lineTo(x2, y2);
      gearShape.lineTo(x3, y3);
    }
    gearShape.closePath();

    // Central bore hole
    const centerHole = new THREE.Path();
    centerHole.absarc(0, 0, 0.565, 0, Math.PI * 2, true);
    gearShape.holes.push(centerHole);

    // 6 lightening holes in gear web
    for (let h = 0; h < 6; h++) {
      const ha = (h / 6) * Math.PI * 2;
      const hx = Math.cos(ha) * 0.92;
      const hy = Math.sin(ha) * 0.92;
      const lh = new THREE.Path();
      lh.absarc(hx, hy, 0.165, 0, Math.PI * 2, true);
      gearShape.holes.push(lh);
    }

    const gearMat = mats.thermalSteel.clone();
    const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16
    });
    gearGeo.center();
    gearGeo.rotateY(Math.PI / 2);
    const gearMesh = new THREE.Mesh(gearGeo, gearMat);
    gearGroup.add(gearMesh);

    // Hub bosses on both sides of the gear
    const hubPts = [
      new THREE.Vector2(0.565, -0.36),
      new THREE.Vector2(0.73, -0.36),
      new THREE.Vector2(0.77, -0.32),
      new THREE.Vector2(0.77, 0.32),
      new THREE.Vector2(0.73, 0.36),
      new THREE.Vector2(0.565, 0.36)
    ];
    const hubGeo = new THREE.LatheGeometry(hubPts, 36);
    hubGeo.rotateZ(-Math.PI / 2);
    const hubMesh = new THREE.Mesh(hubGeo, mats.turnedSteel);
    gearGroup.add(hubMesh);

    gearGroup.position.set(-0.08, 0, 0);
    registerPart(root, gearGroup, {
      code: 'РЭМ-01.02',
      name: 'Зубчатое колесо со ступицей',
      material: 'По КД заказчика + закалка ТВЧ зубьев',
      process: 'Зубофрезерование, сверление облегчающих отверстий, индукционная закалка ТВЧ рабочей зоны зубьев с контролем твёрдости.',
      link: 'machining.html#op-gear',
      linkLabel: 'Зуборезные работы'
    }, new THREE.Vector3(-0.05, 0.85, 0), true);

    // --- PART 3: Rolling Bearing Assembly (Inner, Outer, Brass Cage, Chrome Balls) ---
    const bearingGroup = new THREE.Group();
    const outerPts = [
      new THREE.Vector2(0.84, -0.22),
      new THREE.Vector2(0.98, -0.22),
      new THREE.Vector2(1.01, -0.19),
      new THREE.Vector2(1.01, 0.19),
      new THREE.Vector2(0.98, 0.22),
      new THREE.Vector2(0.84, 0.22),
      new THREE.Vector2(0.84, -0.22)
    ];
    const outerGeo = new THREE.LatheGeometry(outerPts, 42);
    outerGeo.rotateZ(-Math.PI / 2);
    bearingGroup.add(new THREE.Mesh(outerGeo, mats.groundChrome));

    const innerPts = [
      new THREE.Vector2(0.465, -0.22),
      new THREE.Vector2(0.62, -0.22),
      new THREE.Vector2(0.62, 0.22),
      new THREE.Vector2(0.465, 0.22),
      new THREE.Vector2(0.465, -0.22)
    ];
    const innerGeo = new THREE.LatheGeometry(innerPts, 42);
    innerGeo.rotateZ(-Math.PI / 2);
    bearingGroup.add(new THREE.Mesh(innerGeo, mats.groundChrome));

    const cageGeo = new THREE.TorusGeometry(0.73, 0.045, 10, 32);
    cageGeo.rotateY(Math.PI / 2);
    const cageL = new THREE.Mesh(cageGeo, mats.brass);
    cageL.position.x = -0.12;
    const cageR = new THREE.Mesh(cageGeo, mats.brass);
    cageR.position.x = 0.12;
    bearingGroup.add(cageL, cageR);

    const ballGeo = new THREE.SphereGeometry(0.115, 16, 16);
    for (let b = 0; b < 12; b++) {
      const ba = (b / 12) * Math.PI * 2;
      const ball = new THREE.Mesh(ballGeo, mats.groundChrome);
      ball.position.set(0, Math.cos(ba) * 0.73, Math.sin(ba) * 0.73);
      bearingGroup.add(ball);
    }

    bearingGroup.position.set(-1.12, 0, 0);
    registerPart(root, bearingGroup, {
      code: 'РЭМ-01.03',
      name: 'Подшипниковая опора и обойма',
      material: 'Посадочная шейка — шлифование по КД',
      process: 'Подготовка и круглое шлифование посадочных шеек и сопрягаемых обойм с межоперационным контролем соосности и биения.',
      link: 'machining.html#op-grind',
      linkLabel: 'Шлифование'
    }, new THREE.Vector3(-1.25, 0, 0), false);

    // --- PART 4: End Flange with 6 Hex Socket Bolts ---
    const flangeGroup = new THREE.Group();
    const flShape = new THREE.Shape();
    flShape.absarc(0, 0, 1.06, 0, Math.PI * 2, false);
    const flHole = new THREE.Path();
    flHole.absarc(0, 0, 0.485, 0, Math.PI * 2, true);
    flShape.holes.push(flHole);

    const flGeo = new THREE.ExtrudeGeometry(flShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 40
    });
    flGeo.center();
    flGeo.rotateY(Math.PI / 2);
    flangeGroup.add(new THREE.Mesh(flGeo, mats.milledSteel));

    // Collar step on flange
    const flCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.69, 0.34, 32),
      mats.turnedSteel
    );
    flCollar.rotation.z = Math.PI / 2;
    flCollar.position.x = -0.18;
    flangeGroup.add(flCollar);

    // 6 hex socket bolts radially
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const bolt = createHexBolt(mats, 0.095, 0.11, 0.055, 0.24);
      bolt.rotation.z = -Math.PI / 2;
      bolt.position.set(0.13, Math.cos(a) * 0.83, Math.sin(a) * 0.83);
      flangeGroup.add(bolt);
    }

    flangeGroup.position.set(1.92, 0, 0);
    registerPart(root, flangeGroup, {
      code: 'РЭМ-01.04',
      name: 'Торцевой крепёжный фланец',
      material: 'По КД заказчика',
      process: 'Токарная обработка с последующей координатной сверловкой и фрезеровкой отверстий под крепёж на станках ЧПУ.',
      link: 'machining.html#op-cnc',
      linkLabel: 'ЧПУ обработка'
    }, new THREE.Vector3(1.25, 0, 0), false);

    // --- PART 5: Copper ТВЧ Inductor Loop embracing the gear ---
    const indGroup = new THREE.Group();
    const coilPts = [];
    const rCoil = 1.66;
    // Lead-in upper busbar leg
    coilPts.push(new THREE.Vector3(-0.14, 2.38, -0.22));
    coilPts.push(new THREE.Vector3(-0.14, 1.88, -0.22));
    // Nearly full circular loop around the gear perimeter
    const segs = 36;
    for (let s = 0; s <= segs; s++) {
      const ang = Math.PI * 0.54 + (s / segs) * (Math.PI * 1.92);
      const xWave = -0.14 + (s / segs) * 0.28;
      coilPts.push(new THREE.Vector3(xWave, Math.sin(ang) * rCoil, Math.cos(ang) * rCoil));
    }
    // Lead-out upper busbar leg
    coilPts.push(new THREE.Vector3(0.14, 1.88, 0.22));
    coilPts.push(new THREE.Vector3(0.14, 2.38, 0.22));

    const coilCurve = new THREE.CatmullRomCurve3(coilPts);
    const coilGeo = new THREE.TubeGeometry(coilCurve, 96, 0.095, 14, false);
    indGroup.add(new THREE.Mesh(coilGeo, mats.copper));

    // Insulating spacer block & terminal flange at top of inductor
    const spacer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.62), mats.ceramic);
    spacer.position.set(0, 2.15, 0);
    indGroup.add(spacer);

    const termBlock = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.72), mats.brass);
    termBlock.position.set(0, 2.40, 0);
    indGroup.add(termBlock);

    indGroup.position.set(-0.08, 0, 0);
    registerPart(root, indGroup, {
      code: 'РЭМ-01.05',
      name: 'Медный индуктор закалки ТВЧ',
      material: 'Медь электротехническая М1 (водоохлаждаемый)',
      process: 'Проектирование и изготовление профильных индукторов ТВЧ под геометрию зубчатых колёс и шеек валов на собственном участке.',
      link: 'machining.html#op-tvch',
      linkLabel: 'Закалка ТВЧ'
    }, new THREE.Vector3(0, -1.15, 0.85), false);

    return root;
  }

  // ====================================================================
  // ASSEMBLY 2: Корпусной фланцевый узел ЧПУ (cnc-housing)
  // ====================================================================
  function buildCncHousingAssembly(mats) {
    const root = new THREE.Group();
    root.name = 'cnc-housing';

    // --- PART 1: Multi-level Milled Base Plate & Upper Turret ---
    const bodyGroup = new THREE.Group();
    // Rounded rectangular base with central bore & 4 corner holes
    const w = 1.9, h = 1.6, r = 0.28;
    const baseShape = new THREE.Shape();
    baseShape.moveTo(-w + r, -h);
    baseShape.lineTo(w - r, -h);
    baseShape.quadraticCurveTo(w, -h, w, -h + r);
    baseShape.lineTo(w, h - r);
    baseShape.quadraticCurveTo(w, h, w - r, h);
    baseShape.lineTo(-w + r, h);
    baseShape.quadraticCurveTo(-w, h, -w, h - r);
    baseShape.lineTo(-w, -h + r);
    baseShape.quadraticCurveTo(-w, -h, -w + r, -h);

    const centralBore = new THREE.Path();
    centralBore.absarc(0, 0, 0.76, 0, Math.PI * 2, true);
    baseShape.holes.push(centralBore);

    const cornerCoords = [[-1.5, -1.2], [1.5, -1.2], [1.5, 1.2], [-1.5, 1.2]];
    cornerCoords.forEach(([cx, cy]) => {
      const ch = new THREE.Path();
      ch.absarc(cx, cy, 0.16, 0, Math.PI * 2, true);
      baseShape.holes.push(ch);
    });

    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2
    });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, mats.castHousing);
    baseMesh.position.y = -0.82;
    bodyGroup.add(baseMesh);

    // Cylindrical upper machined housing body
    const bodyLathePts = [
      new THREE.Vector2(0.76, -0.42),
      new THREE.Vector2(1.24, -0.42),
      new THREE.Vector2(1.24, 0.10),
      new THREE.Vector2(1.16, 0.18),
      new THREE.Vector2(1.16, 0.92),
      new THREE.Vector2(1.28, 0.96),
      new THREE.Vector2(1.28, 1.18),
      new THREE.Vector2(1.23, 1.22),
      new THREE.Vector2(0.78, 1.22),
      new THREE.Vector2(0.78, 0.65),
      new THREE.Vector2(0.76, 0.65)
    ];
    const turretGeo = new THREE.LatheGeometry(bodyLathePts, 48);
    bodyGroup.add(new THREE.Mesh(turretGeo, mats.milledSteel));

    registerPart(root, bodyGroup, {
      code: 'РЭМ-02.01',
      name: 'Фрезерованный базовый корпус',
      material: 'По КД заказчика (сталь / чугун / сплав)',
      process: 'Многоуровневая фрезерная обработка плоскостей, уступов и контуров на обрабатывающих центрах ЧПУ по 3D-модели STEP.',
      link: 'machining.html#op-shaft',
      linkLabel: 'Корпусные детали'
    }, new THREE.Vector3(0, -0.55, 0), false);

    // --- PART 2: Structural Stiffening Ribs (6 Gussets) ---
    const ribsGroup = new THREE.Group();
    const ribShape = new THREE.Shape();
    ribShape.moveTo(0, 0);
    ribShape.lineTo(0.62, 0);
    ribShape.lineTo(0.62, 0.16);
    ribShape.lineTo(0.14, 1.26);
    ribShape.lineTo(0, 1.26);
    ribShape.closePath();

    const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2
    });
    ribGeo.translate(0, 0, -0.07);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, mats.milledSteel);
      rib.position.set(Math.cos(ang) * 1.12, -0.38, Math.sin(ang) * 1.12);
      rib.rotation.y = -ang;
      ribsGroup.add(rib);
    }

    registerPart(root, ribsGroup, {
      code: 'РЭМ-02.02',
      name: 'Рёбра жёсткости корпуса',
      material: 'Монолитная выборка или сварно-фрезерованный узел',
      process: 'Силовая выборка карманов и рёбер жёсткости с обеспечением геометрической стабильности после снятия внутренних напряжений.',
      link: 'machining.html#op-cnc',
      linkLabel: 'Фрезеровка ЧПУ'
    }, new THREE.Vector3(0, 0.25, 0), false);

    // --- PART 3: Precision Bored Bearing Sleeve Seat ---
    const sleeveGroup = new THREE.Group();
    const slPts = [
      new THREE.Vector2(0.60, -0.58),
      new THREE.Vector2(0.755, -0.58),
      new THREE.Vector2(0.755, 0.62),
      new THREE.Vector2(0.86, 0.62),
      new THREE.Vector2(0.86, 0.92),
      new THREE.Vector2(0.82, 0.96),
      new THREE.Vector2(0.60, 0.96),
      new THREE.Vector2(0.60, -0.58)
    ];
    const sleeveMat = mats.thermalSteel.clone();
    const sleeveGeo = new THREE.LatheGeometry(slPts, 48);
    sleeveGroup.add(new THREE.Mesh(sleeveGeo, sleeveMat));

    // Oil groove ring inside bore
    const groove = new THREE.Mesh(
      new THREE.TorusGeometry(0.602, 0.018, 8, 36),
      mats.brass
    );
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 0.15;
    sleeveGroup.add(groove);

    registerPart(root, sleeveGroup, {
      code: 'РЭМ-02.03',
      name: 'Расточенное посадочное гнездо',
      material: 'Расточка и внутреннее шлифование по КД',
      process: 'Координатная расточка соосных отверстий под подшипники качения/скольжения с контролем цилиндричности и перпендикулярности.',
      link: 'machining.html#op-grind',
      linkLabel: 'Точность и шлифовка'
    }, new THREE.Vector3(0, 1.15, 0), true);

    // --- PART 4: Threaded Bosses & Corner Fasteners ---
    const bossGroup = new THREE.Group();
    cornerCoords.forEach(([cx, cz]) => {
      const boss = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.28, 24),
        mats.turnedSteel
      );
      boss.position.set(cx, -0.26, cz);
      bossGroup.add(boss);

      const bolt = createHexBolt(mats, 0.14, 0.15, 0.09, 0.35);
      bolt.position.set(cx, -0.10, cz);
      bossGroup.add(bolt);
    });

    registerPart(root, bossGroup, {
      code: 'РЭМ-02.04',
      name: 'Резьбовые бобышки и крепёж',
      material: 'Метрическая резьба ГОСТ 24705',
      process: 'Фрезерование опорных бобышек, сверление и резьбофрезерование крепёжных отверстий с контролем резьбовыми калибрами.',
      link: 'quality.html#gost-ref',
      linkLabel: 'Справочник резьб'
    }, new THREE.Vector3(0, 0.65, 0), false);

    // --- PART 5: Top Flanged Cover & Hardened Centering Dowel Pins ---
    const coverGroup = new THREE.Group();
    const covShape = new THREE.Shape();
    covShape.absarc(0, 0, 1.26, 0, Math.PI * 2, false);
    const covHole = new THREE.Path();
    covHole.absarc(0, 0, 0.62, 0, Math.PI * 2, true);
    covShape.holes.push(covHole);

    const covGeo = new THREE.ExtrudeGeometry(covShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 42
    });
    covGeo.rotateX(-Math.PI / 2);
    const covMesh = new THREE.Mesh(covGeo, mats.turnedSteel);
    covMesh.position.y = 1.24;
    coverGroup.add(covMesh);

    // 6 cover bolts + 2 hardened chrome dowel pins
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = createHexBolt(mats, 0.085, 0.09, 0.045, 0.16);
      b.position.set(Math.cos(a) * 1.04, 1.44, Math.sin(a) * 1.04);
      coverGroup.add(b);
    }

    [-1, 1].forEach((dir) => {
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.54, 18),
        mats.groundChrome
      );
      pin.position.set(dir * 1.04, 1.32, 0.28 * dir);
      coverGroup.add(pin);
    });

    registerPart(root, coverGroup, {
      code: 'РЭМ-02.05',
      name: 'Торцевая крышка и центрирующие штифты',
      material: 'Закалённые шлифованные штифты по КД',
      process: 'Совместная координатная развёртка отверстий под центрирующие штифты и плоское шлифование привалочной плоскости крышки.',
      link: 'quality.html',
      linkLabel: 'Процесс и ОТК'
    }, new THREE.Vector3(0, 1.65, 0), false);

    return root;
  }

  // ====================================================================
  // ASSEMBLY 3: Индукционный нагревательный блок ТВЧ (tvch-block)
  // ====================================================================
  function buildTvchBlockAssembly(mats) {
    const root = new THREE.Group();
    root.name = 'tvch-block';

    // --- PART 1: Water-Cooled Multi-Turn Copper Helical Inductor ---
    const coilGroup = new THREE.Group();
    const turns = 5;
    const pts = [];
    // Inlet leg
    pts.push(new THREE.Vector3(-2.15, -1.18, 0.34));
    pts.push(new THREE.Vector3(-1.30, -1.18, 0.34));
    const totalSegs = 120;
    for (let i = 0; i <= totalSegs; i++) {
      const t = i / totalSegs;
      const angle = t * turns * Math.PI * 2 + Math.PI * 0.7;
      const y = -1.12 + t * 2.24;
      pts.push(new THREE.Vector3(Math.cos(angle) * 1.08, y, Math.sin(angle) * 1.08));
    }
    // Outlet leg
    pts.push(new THREE.Vector3(-1.30, 1.18, -0.34));
    pts.push(new THREE.Vector3(-2.15, 1.18, -0.34));

    const helixCurve = new THREE.CatmullRomCurve3(pts);
    const helixGeo = new THREE.TubeGeometry(helixCurve, 180, 0.115, 14, false);
    coilGroup.add(new THREE.Mesh(helixGeo, mats.copper));

    // Brass water cooling union fittings at tube ends
    [-1.18, 1.18].forEach((yPos, idx) => {
      const zPos = idx === 0 ? 0.34 : -0.34;
      const nut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.24, 6),
        mats.brass
      );
      nut.rotation.z = Math.PI / 2;
      nut.position.set(-2.22, yPos, zPos);
      coilGroup.add(nut);

      const stub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.32, 14),
        mats.brass
      );
      stub.rotation.z = Math.PI / 2;
      stub.position.set(-2.46, yPos, zPos);
      coilGroup.add(stub);
    });

    registerPart(root, coilGroup, {
      code: 'РЭМ-03.01',
      name: 'Водоохлаждаемый медный индуктор ТВЧ',
      material: 'Медная профильная трубка М1 + латунные штуцеры',
      process: 'Расчёт геометрии витков, гибка, твёрдая пайка токоподводов и гидравлическая опрессовка канала охлаждения.',
      link: 'equipment.html',
      linkLabel: 'Оборудование ТВЧ'
    }, new THREE.Vector3(0.45, 0, 0), false);

    // --- PART 2: Laminated Copper Busbars & Clamp Block ---
    const busGroup = new THREE.Group();
    const busBar1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.75, 0.14), mats.copper);
    busBar1.position.set(-1.72, 0, 0.34);
    const busBar2 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.75, 0.14), mats.copper);
    busBar2.position.set(-1.72, 0, -0.34);
    busGroup.add(busBar1, busBar2);

    // Ceramic / fiberglass insulating spacer between busbars
    const insulator = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.86, 0.44), mats.ceramic);
    insulator.position.set(-1.72, 0, 0);
    busGroup.add(insulator);

    // Clamping steel plates & hex bolts
    [-0.9, 0.9].forEach((y) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.96), mats.darkOxideSteel);
      plate.position.set(-1.72, y, 0);
      busGroup.add(plate);

      [-0.36, 0.36].forEach((xOff) => {
        const bolt = createHexBolt(mats, 0.08, 0.09, 0.045, 0.1);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(-1.72 + xOff, y, 0.49);
        busGroup.add(bolt);
      });
    });

    registerPart(root, busGroup, {
      code: 'РЭМ-03.02',
      name: 'Токоподводящие шины и изолятор',
      material: 'Медные шины М1, термостойкая изоляция',
      process: 'Изготовление низкоиндуктивных токоподводящих пакетов для подключения индуктора к согласующему трансформатору ТВЧ.',
      link: 'equipment.html#configurator',
      linkLabel: 'Опросный лист'
    }, new THREE.Vector3(-1.35, 0, 0), false);

    // --- PART 3: Ferrite Magnetic Flux Concentrator Segments ---
    const concGroup = new THREE.Group();
    const uShape = new THREE.Shape();
    uShape.moveTo(0, -1.24);
    uShape.lineTo(0.46, -1.24);
    uShape.lineTo(0.46, 1.24);
    uShape.lineTo(0, 1.24);
    uShape.lineTo(0, 0.96);
    uShape.lineTo(0.24, 0.96);
    uShape.lineTo(0.24, -0.96);
    uShape.lineTo(0, -0.96);
    uShape.closePath();

    const uGeo = new THREE.ExtrudeGeometry(uShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2
    });
    uGeo.translate(0, 0, -0.13);

    const concAngles = [-Math.PI * 0.42, 0, Math.PI * 0.42];
    concAngles.forEach((a) => {
      const seg = new THREE.Mesh(uGeo, mats.ferrite);
      seg.position.set(Math.cos(a) * 1.12, 0, Math.sin(a) * 1.12);
      seg.rotation.y = -a;
      concGroup.add(seg);
    });

    // Retaining brass strap
    const strapGeo = new THREE.TorusGeometry(1.60, 0.032, 8, 36, Math.PI * 1.15);
    strapGeo.rotateX(Math.PI / 2);
    strapGeo.rotateY(-Math.PI * 0.57);
    const strapTop = new THREE.Mesh(strapGeo, mats.brass);
    strapTop.position.y = 0.72;
    const strapBot = new THREE.Mesh(strapGeo, mats.brass);
    strapBot.position.y = -0.72;
    concGroup.add(strapTop, strapBot);

    registerPart(root, concGroup, {
      code: 'РЭМ-03.03',
      name: 'Ферритовый концентратор магнитного потока',
      material: 'Магнитодиэлектрик / феррит + латунная стяжка',
      process: 'Локализация электромагнитного поля в рабочей зоне детали для равномерного распределения глубины индукционного нагрева.',
      link: 'equipment.html',
      linkLabel: 'Установки ТВЧ'
    }, new THREE.Vector3(1.25, 0, 0), false);

    // --- PART 4: Steel Workpiece in Heating Zone + Ceramic Mandrel ---
    const workGroup = new THREE.Group();
    const wpPts = [
      new THREE.Vector2(0.01, -1.62),
      new THREE.Vector2(0.46, -1.62),
      new THREE.Vector2(0.50, -1.56),
      new THREE.Vector2(0.50, -1.08),
      new THREE.Vector2(0.68, -1.02),
      new THREE.Vector2(0.68, 1.02),
      new THREE.Vector2(0.50, 1.08),
      new THREE.Vector2(0.50, 1.56),
      new THREE.Vector2(0.46, 1.62),
      new THREE.Vector2(0.01, 1.62)
    ];
    const wpGeo = new THREE.LatheGeometry(wpPts, 44);
    const wpMat = mats.thermalSteel.clone();
    const wpMesh = new THREE.Mesh(wpGeo, wpMat);
    workGroup.add(wpMesh);

    // Ceramic support base under workpiece
    const mandrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.64, 0.74, 0.34, 32),
      mats.ceramic
    );
    mandrel.position.y = -1.79;
    workGroup.add(mandrel);

    // Subtle induction field indicator rings (visible only in thermal mode)
    const fieldGroup = new THREE.Group();
    fieldGroup.name = 'thermalFieldRings';
    fieldGroup.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42
    });
    [-0.75, -0.25, 0.25, 0.75].forEach((y) => {
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.014, 8, 40), ringMat);
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = y;
      fieldGroup.add(rMesh);
    });
    workGroup.add(fieldGroup);

    registerPart(root, workGroup, {
      code: 'РЭМ-03.04',
      name: 'Заготовка в зоне индукционного нагрева',
      material: 'Конструкционная сталь по КД заказчика',
      process: 'Индукционный нагрев поверхности под закалку, пайку или термопосадку с контролем технологического цикла.',
      link: 'machining.html#op-tvch',
      linkLabel: 'Режимы ТВЧ'
    }, new THREE.Vector3(0, 1.45, 0), true);

    return root;
  }

  REM.SceneModels = {
    createMaterialLibrary: createMaterialLibrary,
    buildAssembly: function (id, mats) {
      if (id === 'cnc-housing') return buildCncHousingAssembly(mats);
      if (id === 'tvch-block') return buildTvchBlockAssembly(mats);
      return buildShaftGearAssembly(mats);
    }
  };
})(window);