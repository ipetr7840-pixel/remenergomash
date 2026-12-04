/* ============================================================
   REMENERGOMASH · scene — процедурная геометрия сборочного
   узла для 3D-стенда (Three.js r128, только примитивы и Shape).
   Ось сборки — X. Пять деталей с метаданными для выносок.
   ============================================================ */
'use strict';

var REM = REM || {};

REM.scene3d = (function () {

  /* ---------- helpers ---------- */
  function cyl(r, len, x, mat, seg) {
    var g = new THREE.CylinderGeometry(r, r, len, seg || 48);
    g.rotateZ(Math.PI / 2);            /* ось Y → ось X */
    g.translate(x, 0, 0);
    var m = new THREE.Mesh(g, mat);
    m.userData.anchor = false;
    return m;
  }

  /* прямобочный шлицевый профиль (ГОСТ 1139 — прямые боковые грани) */
  function splineShape(r0, r1, n, halfRoot, halfTip) {
    var sh = new THREE.Shape();
    var pitch = Math.PI * 2 / n;
    for (var i = 0; i < n; i++) {
      var a = i * pitch;
      var pts = [
        [r0, a - halfRoot],
        [r1, a - halfTip],
        [r1, a + halfTip],
        [r0, a + halfRoot],
        [r0, a + pitch / 2]           /* дно впадины до следующего зуба */
      ];
      for (var j = 0; j < pts.length; j++) {
        var x = pts[j][0] * Math.cos(pts[j][1]);
        var y = pts[j][0] * Math.sin(pts[j][1]);
        if (i === 0 && j === 0) { sh.moveTo(x, y); } else { sh.lineTo(x, y); }
      }
    }
    sh.closePath();
    return sh;
  }

  /* зубчатый венец: трапецеидальные зубья, ступица и облегчающие отверстия */
  function gearShape(N, rRoot, rTip, hubR, holeR, holesN, holeRad) {
    var sh = new THREE.Shape();
    var pitch = Math.PI * 2 / N;
    for (var i = 0; i < N; i++) {
      var a = i * pitch;
      var pts = [
        [rRoot, a - pitch * 0.50],
        [rRoot, a - pitch * 0.20],
        [rTip,  a - pitch * 0.11],
        [rTip,  a + pitch * 0.11],
        [rRoot, a + pitch * 0.20],
        [rRoot, a + pitch * 0.28]
      ];
      for (var j = 0; j < pts.length; j++) {
        var x = pts[j][0] * Math.cos(pts[j][1]);
        var y = pts[j][0] * Math.sin(pts[j][1]);
        if (i === 0 && j === 0) { sh.moveTo(x, y); } else { sh.lineTo(x, y); }
      }
    }
    sh.closePath();
    /* отверстие под вал */
    var bore = new THREE.Path();
    bore.absarc(0, 0, hubR, 0, Math.PI * 2, true);
    sh.holes.push(bore);
    /* облегчающие отверстия в диске */
    for (var k = 0; k < holesN; k++) {
      var ang = k / holesN * Math.PI * 2 + Math.PI / holesN;
      var h = new THREE.Path();
      h.absarc(holeRad * Math.cos(ang), holeRad * Math.sin(ang), holeR, 0, Math.PI * 2, true);
      sh.holes.push(h);
    }
    return sh;
  }

  /* подшипниковая обойма — тело вращения с фасками */
  function ringMesh(rIn, rOut, width, mat) {
    var w = width / 2, ch = 0.055;
    var pts = [
      new THREE.Vector2(rIn, -w),
      new THREE.Vector2(rOut - ch, -w),
      new THREE.Vector2(rOut, -w + ch),
      new THREE.Vector2(rOut, w - ch),
      new THREE.Vector2(rOut - ch, w),
      new THREE.Vector2(rIn, w),
      new THREE.Vector2(rIn, -w)
    ];
    var g = new THREE.LatheGeometry(pts, 72);
    g.rotateZ(Math.PI / 2);            /* ось вращения Y → X */
    return new THREE.Mesh(g, mat);
  }

  /* медный спиральный индуктор ТВЧ */
  function coilGroup(mat) {
    var grp = new THREE.Group();
    var turns = 3.5, x0 = -0.92, x1 = 0.34, R = 0.98;
    var pts = [];
    for (var i = 0; i <= 140; i++) {
      var t = i / 140;
      var ang = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(
        x0 + (x1 - x0) * t,
        R * Math.cos(ang),
        R * Math.sin(ang)
      ));
    }
    var curve = new THREE.CatmullRomCurve3(pts);
    var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.075, 14), mat);
    grp.add(tube);
    /* выводы катушки и клеммные башмаки */
    [[-1, -1], [1, 1]].forEach(function (side) {
      var lead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.62, 20), mat);
      var bx = side[0] < 0 ? x0 - 0.24 : x1 + 0.24;
      lead.geometry.rotateZ(Math.PI / 2);
      lead.position.set(bx, R * side[1], 0);
      grp.add(lead);
      var shoe = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.24, 0.24), mat);
      shoe.position.set(bx + side[0] * 0.3, R * side[1], 0);
      grp.add(shoe);
    });
    return grp;
  }

  /* ============================================================
     build(): собирает узел целиком
     ============================================================ */
  function build() {
    var root = new THREE.Group();

    var M = {
      shaft: new THREE.MeshStandardMaterial({ color: 0x9aa2ac, metalness: 0.82, roughness: 0.34 }),
      gear:  new THREE.MeshStandardMaterial({ color: 0x89909a, metalness: 0.86, roughness: 0.27 }),
      ring:  new THREE.MeshStandardMaterial({ color: 0xc9d2da, metalness: 0.95, roughness: 0.14 }),
      flange:new THREE.MeshStandardMaterial({ color: 0x7e8892, metalness: 0.8,  roughness: 0.32 }),
      bolt:  new THREE.MeshStandardMaterial({ color: 0x3d444d, metalness: 0.75, roughness: 0.38 }),
      coil:  new THREE.MeshStandardMaterial({ color: 0xb86230, metalness: 0.96, roughness: 0.22,
                emissive: 0xd4814a, emissiveIntensity: 0 })
    };

    /* --- 01 · ступенчатый вал со шлицами --- */
    var shaft = new THREE.Group();
    shaft.name = 'shaft';
    shaft.add(cyl(0.48, 0.85, -2.28, M.shaft));
    shaft.add(cyl(0.68, 0.82, -1.45, M.shaft));
    var splGeo = new THREE.ExtrudeGeometry(
      splineShape(0.60, 0.76, 8, 0.27, 0.12),
      { depth: 1.34, bevelEnabled: false, curveSegments: 6 });
    splGeo.rotateY(Math.PI / 2);       /* экструзия Z → X */
    splGeo.translate(-0.75 + 0, 0, 0); /* секция начинается с x = -0.75 */
    var splineMesh = new THREE.Mesh(splGeo, M.shaft);
    splineMesh.name = 'splineZone';
    shaft.add(splineMesh);
    shaft.add(cyl(0.52, 0.72, 1.02, M.shaft));
    shaft.add(cyl(0.37, 0.72, 1.72, M.shaft));
    root.add(shaft);

    /* --- 02 · зубчатое колесо --- */
    var gear = new THREE.Group();
    gear.name = 'gear';
    var gearGeo = new THREE.ExtrudeGeometry(
      gearShape(18, 1.0, 1.24, 0.36, 0.17, 6, 0.66),
      { depth: 0.5, bevelEnabled: false, curveSegments: 10 });
    gearGeo.rotateY(Math.PI / 2);
    gearGeo.translate(0, 0, 0.55);     /* венец: x 0.55…1.05 */
    gear.add(new THREE.Mesh(gearGeo, M.gear));
    gear.add(cyl(0.5, 1.06, 0.8, M.gear, 40));   /* ступица */
    root.add(gear);

    /* --- 03 · подшипниковая обойма --- */
    var ring = new THREE.Group();
    ring.name = 'ring';
    var ringM = ringMesh(0.7, 1.0, 0.5, M.ring);
    ringM.position.x = -1.42;
    ring.add(ringM);
    root.add(ring);

    /* --- 04 · прижимной фланец с крепежом --- */
    var flange = new THREE.Group();
    flange.name = 'flange';
    flange.add(cyl(0.94, 0.26, 2.12, M.flange, 56));
    flange.add(cyl(0.52, 0.42, 2.4, M.flange, 40));
    for (var b = 0; b < 6; b++) {
      var ang = b / 6 * Math.PI * 2 + Math.PI / 6;
      var head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.17, 6), M.bolt);
      head.geometry.rotateZ(Math.PI / 2);
      head.position.set(2.3, 0.74 * Math.cos(ang), 0.74 * Math.sin(ang));
      flange.add(head);
      var shank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.3, 18), M.bolt);
      shank.geometry.rotateZ(Math.PI / 2);
      shank.position.set(2.08, 0.74 * Math.cos(ang), 0.74 * Math.sin(ang));
      flange.add(shank);
    }
    root.add(flange);

    /* --- 05 · медный виток индуктора ТВЧ --- */
    var coil = coilGroup(M.coil);
    coil.name = 'coil';
    root.add(coil);

    /* база узла чуть ниже начала координат сцены */
    root.position.set(-0.15, 0, 0);

    return {
      root: root,
      parts: { shaft: shaft, gear: gear, ring: ring, flange: flange, coil: coil },
      materials: M,
      /* векторы разнесения и точки выносок (мировые координаты узла) */
      explode: {
        shaft: new THREE.Vector3(0, 0, 0),
        gear:  new THREE.Vector3(2.1, 0, 0),
        ring:  new THREE.Vector3(-2.0, 0, 0),
        flange:new THREE.Vector3(3.2, 0.35, 0),
        coil:  new THREE.Vector3(1.15, 1.85, 0.45)
      },
      anchors: {
        shaft: new THREE.Vector3(-0.1, 0.85, 0),
        gear:  new THREE.Vector3(0.8, 1.42, 0),
        ring:  new THREE.Vector3(-1.42, 1.12, 0),
        flange:new THREE.Vector3(2.12, 1.08, 0),
        coil:  new THREE.Vector3(-0.35, 1.12, 0.55)
      }
    };
  }

  return { build: build };
})();
