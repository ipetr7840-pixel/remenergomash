/* ============================================================
   scene.js — процедурная 3D-сборка узла (Three.js r128)
   5 деталей: шлицевой вал, зубчатое колесо, подшипниковая обойма,
   прижимной фланец, медный виток индуктора ТВЧ
   ============================================================ */
(function () {
  'use strict';

  var host = document.getElementById('assembly');
  if (!host || typeof THREE === 'undefined') return;

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- проверка WebGL ---------- */
  function webglOK() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext &&
        (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }
  if (!webglOK()) {
    host.setAttribute('data-fallback', 'true');
    host.style.display = 'none';
    var sch = document.getElementById('schematic-fallback');
    if (sch) sch.hidden = false;
    return;
  }

  /* ---------- сцена ---------- */
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth || 1, host.clientHeight || 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(3.6, 2.4, 6.2);

  /* ---------- окружение: процедурная equirect-карта ---------- */
  function buildEnvTexture() {
    var w = 1024, h = 512;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');

    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#2b3138');
    g.addColorStop(0.34, '#6d747c');
    g.addColorStop(0.48, '#cfd4da');
    g.addColorStop(0.54, '#8d939b');
    g.addColorStop(0.72, '#23262a');
    g.addColorStop(1.00, '#0b0c0e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    /* мягкие источники света */
    function glow(x, y, rx, ry, col, alpha) {
      var rg = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      rg.addColorStop(0, 'rgba(' + col + ',' + alpha + ')');
      rg.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.save();
      ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
      ctx.fillStyle = rg;
      ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
      ctx.restore();
    }
    glow(210, 120, 200, 130, '255,248,236', 0.95);
    glow(760, 90, 170, 110, '255,236,214', 0.75);
    glow(560, 300, 240, 90, '226,120,60', 0.30);
    glow(950, 300, 160, 70, '150,170,190', 0.35);

    var tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  var pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  var envRT = pmrem.fromEquirectangular(buildEnvTexture());
  scene.environment = envRT.texture;

  /* ---------- свет ---------- */
  var key = new THREE.DirectionalLight(0xfff4e6, 2.1);
  key.position.set(4.5, 6.4, 5.2);
  scene.add(key);

  var rim = new THREE.DirectionalLight(0xff8a4a, 1.35);
  rim.position.set(-5.5, 1.6, -3.4);
  scene.add(rim);

  var fill = new THREE.DirectionalLight(0x9fb6cc, 0.85);
  fill.position.set(-2.0, -3.2, 4.6);
  scene.add(fill);

  var amb = new THREE.HemisphereLight(0xdfe6ee, 0x0a0b0d, 0.55);
  scene.add(amb);

  /* ---------- материалы ---------- */
  function mat(opts) {
    var m = new THREE.MeshStandardMaterial(Object.assign({
      color: 0xb8bec5, metalness: 1.0, roughness: 0.3, envMapIntensity: 1.25
    }, opts || {}));
    m.userData.baseEmissive = m.emissive.clone();
    return m;
  }

  var MAT = {
    steel:    mat({ color: 0xb4bac1, roughness: 0.27 }),
    steelDark:mat({ color: 0x767e86, roughness: 0.42 }),
    chrome:   mat({ color: 0xdde3e9, roughness: 0.07, envMapIntensity: 1.7 }),
    copper:   mat({ color: 0xb9673a, roughness: 0.24, envMapIntensity: 1.5 }),
    brass:    mat({ color: 0xb08c4e, roughness: 0.31 }),
    bolt:     mat({ color: 0x9aa1a9, roughness: 0.34 })
  };

  var root = new THREE.Group();
  scene.add(root);

  /* ---------- хелперы геометрии ---------- */
  function cylX(rTop, rBot, len, seg, material) {
    var g = new THREE.CylinderGeometry(rTop, rBot, len, seg || 64, 1, false);
    g.rotateZ(-Math.PI / 2);
    return new THREE.Mesh(g, material);
  }

  /* кольцо (обойма, фланец) через ExtrudeGeometry с отверстием */
  function ringMesh(rOut, rIn, depth, material, seg) {
    var s = new THREE.Shape();
    s.absarc(0, 0, rOut, 0, Math.PI * 2, false);
    var hole = new THREE.Path();
    hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
    s.holes.push(hole);
    var g = new THREE.ExtrudeGeometry(s, {
      depth: depth, bevelEnabled: true, bevelSize: 0.012,
      bevelThickness: 0.012, bevelSegments: 2, curveSegments: seg || 72
    });
    g.translate(0, 0, -depth / 2);
    g.rotateY(Math.PI / 2);
    return new THREE.Mesh(g, material);
  }

  /* ============================================================
     ДЕТАЛЬ 1 — ступенчатый шлицевой вал
     ось X, от -2.00 до +1.30
     ============================================================ */
  var shaft = new THREE.Group();
  shaft.name = 'shaft';

  (function buildShaft() {
    /* журнал слева */
    var a = cylX(0.30, 0.30, 0.45, 56, MAT.steelDark); a.position.x = -1.775; shaft.add(a);
    /* бурт */
    var b = cylX(0.40, 0.40, 0.075, 56, MAT.steel); b.position.x = -1.5125; shaft.add(b);
    /* корень шлицевого участка */
    var c = cylX(0.336, 0.336, 0.93, 64, MAT.steel); c.position.x = -1.01; shaft.add(c);

    /* 12 шлицев */
    var splineGeo = new THREE.BoxGeometry(0.93, 0.096, 0.070);
    for (var i = 0; i < 12; i++) {
      var ang = (i / 12) * Math.PI * 2;
      var s = new THREE.Mesh(splineGeo, MAT.steel);
      s.position.set(-1.01, Math.cos(ang) * 0.352, Math.sin(ang) * 0.352);
      s.rotation.x = -ang;
      shaft.add(s);
    }
    /* фаски шлицевого участка */
    var ch1 = new THREE.TorusGeometry(0.352, 0.020, 8, 48); ch1.rotateY(Math.PI / 2);
    var m1 = new THREE.Mesh(ch1, MAT.steelDark); m1.position.x = -1.468; shaft.add(m1);
    var ch2 = new THREE.TorusGeometry(0.352, 0.020, 8, 48); ch2.rotateY(Math.PI / 2);
    var m2 = new THREE.Mesh(ch2, MAT.steelDark); m2.position.x = -0.552; shaft.add(m2);

    /* посадочная шейка под колесо */
    var d = cylX(0.42, 0.42, 0.92, 64, MAT.chrome); d.position.x = -0.09; shaft.add(d);
    /* бурт под подшипник */
    var e = cylX(0.50, 0.50, 0.075, 56, MAT.steel); e.position.x = 0.4075; shaft.add(e);
    /* подшипниковая шейка */
    var f = cylX(0.358, 0.358, 0.62, 56, MAT.chrome); f.position.x = 0.755; shaft.add(f);
    /* резьбовой конец */
    var g = cylX(0.272, 0.272, 0.30, 48, MAT.steelDark); g.position.x = 1.215; shaft.add(g);
    /* кольцевая проточка */
    var gr = new THREE.TorusGeometry(0.272, 0.014, 6, 40); gr.rotateY(Math.PI / 2);
    var gm = new THREE.Mesh(gr, MAT.steel); gm.position.x = 1.10; shaft.add(gm);
  })();

  shaft.userData.part = {
    no: '1', short: 'Шлицевой вал',
    name: 'Ступенчатый шлицевой вал',
    desc: 'Базовая деталь узла: 12 прямобочных шлицев, посадочная шейка под колесо, подшипниковая шейка и резьбовой конец под крепёж.',
    rows: [
      ['Операция', 'Точение → фрезерование шлицев'],
      ['Контроль', 'Биение, шаг и профиль шлицев'],
      ['Материал', 'Конструкционная сталь по КД'],
      ['Термообработка', 'По требованию чертежа']
    ]
  };

  /* ============================================================
     ДЕТАЛЬ 2 — зубчатое колесо со ступицей и облегчающими отверстиями
     ============================================================ */
  var gear = new THREE.Group();
  gear.name = 'gear';

  (function buildGear() {
    var TEETH = 28;
    var bore = 0.425;        /* посадка на шейку вала 0.42 */
    var hubOut = 0.500;
    var webOut = 0.640;
    var rimOut = 0.680;
    var rRoot = 0.675, rTip = 0.780;
    var thick = 0.22;

    /* --- тело колеса: ступица + тонкое полотно с 5 отверстиями --- */
    var shape = new THREE.Shape();
    shape.absarc(0, 0, webOut, 0, Math.PI * 2, false);
    var borePath = new THREE.Path();
    borePath.absarc(0, 0, bore, 0, Math.PI * 2, true);
    shape.holes.push(borePath);

    /* 5 облегчающих отверстий именно в полотне */
    for (var h = 0; h < 5; h++) {
      var ha = (h / 5) * Math.PI * 2 + Math.PI / 2;
      var hp = new THREE.Path();
      hp.absarc(Math.cos(ha) * 0.570, Math.sin(ha) * 0.570, 0.043, 0, Math.PI * 2, true);
      shape.holes.push(hp);
    }
    var webGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.075, bevelEnabled: true, bevelSize: 0.005,
      bevelThickness: 0.005, bevelSegments: 1, curveSegments: 64
    });
    webGeo.translate(0, 0, -0.0375);
    webGeo.rotateY(Math.PI / 2);
    gear.add(new THREE.Mesh(webGeo, MAT.steel));

    /* --- ступица (утолщение вокруг отверстия) --- */
    gear.add(ringMesh(hubOut, bore, 0.34, MAT.steel, 72));
    /* торцевые буртики ступицы */
    [-0.172, 0.172].forEach(function (x) {
      var t = new THREE.TorusGeometry(0.470, 0.026, 8, 56);
      t.rotateY(Math.PI / 2);
      var m = new THREE.Mesh(t, MAT.steelDark);
      m.position.x = x; gear.add(m);
    });

    /* шпоночный паз в ступице */
    var kw = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.052, 0.048), MAT.steelDark);
    kw.position.set(0, 0.472, 0);
    gear.add(kw);

    /* --- зубчатый венец --- */
    gear.add(ringMesh(rimOut, webOut - 0.004, thick, MAT.steel, 96));

    /* зубья */
    var toothShape = new THREE.Shape();
    toothShape.moveTo(-0.054, rRoot - 0.012);
    toothShape.lineTo(-0.034, rTip);
    toothShape.lineTo(0.034, rTip);
    toothShape.lineTo(0.054, rRoot - 0.012);
    toothShape.closePath();
    var toothGeo = new THREE.ExtrudeGeometry(toothShape, {
      depth: thick, bevelEnabled: true, bevelSize: 0.005,
      bevelThickness: 0.005, bevelSegments: 1, curveSegments: 4
    });
    toothGeo.translate(0, 0, -thick / 2);
    toothGeo.rotateY(Math.PI / 2);

    for (var t = 0; t < TEETH; t++) {
      var pivot = new THREE.Group();
      pivot.add(new THREE.Mesh(toothGeo, MAT.steel));
      pivot.rotation.x = (t / TEETH) * Math.PI * 2;
      gear.add(pivot);
    }
  })();

  gear.position.x = -0.09;

  gear.userData.part = {
    no: '2', short: 'Зубчатое колесо',
    name: 'Зубчатое колесо со ступицей',
    desc: '28 зубьев, ступица со шпоночным пазом и пять облегчающих отверстий в теле венца — снижение инерции при сохранении жёсткости.',
    rows: [
      ['Операция', 'Зубофрезерование / долбление'],
      ['Контроль', 'Шаг, толщина зуба, пятно контакта'],
      ['Сопряжение', 'Посадка на шейку вала'],
      ['Балансировка', 'По требованию КД']
    ]
  };

  /* ============================================================
     ДЕТАЛЬ 3 — подшипниковая обойма (наружное кольцо с дорожкой)
     ============================================================ */
  var bearing = new THREE.Group();
  bearing.name = 'bearing';

  (function buildBearing() {
    /* внешнее кольцо */
    var outer = ringMesh(0.660, 0.552, 0.185, MAT.chrome, 96);
    bearing.add(outer);
    /* внутреннее кольцо на шейку вала 0.358 */
    var inner = ringMesh(0.478, 0.3605, 0.185, MAT.chrome, 80);
    bearing.add(inner);

    /* дорожка качения */
    var groove = new THREE.TorusGeometry(0.552, 0.028, 10, 72);
    groove.rotateY(Math.PI / 2);
    var gm = new THREE.Mesh(groove, MAT.steelDark); bearing.add(gm);

    /* тела качения — 12 шариков между кольцами */
    var ballGeo = new THREE.SphereGeometry(0.042, 18, 14);
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      var ball = new THREE.Mesh(ballGeo, MAT.chrome);
      ball.position.set(0, Math.cos(a) * 0.5155, Math.sin(a) * 0.5155);
      bearing.add(ball);
    }

    /* сепаратор */
    [-0.075, 0.075].forEach(function (x) {
      var cage = new THREE.TorusGeometry(0.5155, 0.011, 6, 64);
      cage.rotateY(Math.PI / 2);
      var cm = new THREE.Mesh(cage, MAT.brass); cm.position.x = x; bearing.add(cm);
    });
  })();

  bearing.position.x = 0.755;

  bearing.userData.part = {
    no: '3', short: 'Подшипниковая обойма',
    name: 'Подшипниковая обойма',
    desc: 'Наружное и внутреннее кольца с дорожкой качения, латунный сепаратор и тела качения — узел воспринимает радиальную нагрузку вала.',
    rows: [
      ['Операция', 'Точение, шлифование дорожек'],
      ['Контроль', 'Круглость, шероховатость дорожки'],
      ['Посадка', 'На шейку вала и в корпус'],
      ['Смазка', 'По регламенту эксплуатации']
    ]
  };

  /* ============================================================
     ДЕТАЛЬ 4 — прижимной фланец с крепежом
     ============================================================ */
  var flange = new THREE.Group();
  flange.name = 'flange';

  (function buildFlange() {
    /* фланец прижимает наружное кольцо обоймы (R 0.66) */
    var body = ringMesh(0.790, 0.654, 0.105, MAT.steel, 96);
    flange.add(body);

    /* центрирующий бурт внутрь */
    var boss = ringMesh(0.700, 0.654, 0.075, MAT.steelDark, 72);
    boss.position.x = 0.062; flange.add(boss);

    /* 6 крепёжных позиций по большому диаметру */
    var boltGeo = new THREE.CylinderGeometry(0.040, 0.040, 0.34, 14);
    boltGeo.rotateZ(Math.PI / 2);
    var headGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.050, 6);
    headGeo.rotateZ(Math.PI / 2);
    var washerGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.015, 20);
    washerGeo.rotateZ(Math.PI / 2);

    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      var r = 0.722;
      var py = Math.cos(a) * r, pz = Math.sin(a) * r;

      var pad = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.115, 20), MAT.steel);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(0, py, pz); flange.add(pad);

      var bolt = new THREE.Mesh(boltGeo, MAT.bolt);
      bolt.position.set(0.03, py, pz); flange.add(bolt);

      var washer = new THREE.Mesh(washerGeo, MAT.steelDark);
      washer.position.set(0.196, py, pz); flange.add(washer);

      var head = new THREE.Mesh(headGeo, MAT.bolt);
      head.position.set(0.228, py, pz); flange.add(head);
    }

    /* уплотнительная канавка */
    var seal = new THREE.TorusGeometry(0.672, 0.012, 8, 56);
    seal.rotateY(Math.PI / 2);
    var sm = new THREE.Mesh(seal, MAT.steelDark); sm.position.x = -0.056; flange.add(sm);
  })();

  flange.position.x = 1.008;

  flange.userData.part = {
    no: '4', short: 'Прижимной фланец',
    name: 'Прижимной фланец с крепежом',
    desc: 'Фиксирует обойму и колесо на валу: шесть болтовых позиций с бобышками, уплотнительная канавка и центрирующий бурт.',
    rows: [
      ['Операция', 'Точение, сверление, зенковка'],
      ['Контроль', 'Соосность, плоскостность торца'],
      ['Крепёж', '6 болтов по КД'],
      ['Сборка', 'Затяжка по схеме']
    ]
  };

  /* ============================================================
     ДЕТАЛЬ 5 — охватывающий медный виток индуктора ТВЧ
     спираль вокруг зубчатого колеса, виток за витком
     ============================================================ */
  var coil = new THREE.Group();
  coil.name = 'coil';

  (function buildCoil() {
    var TURNS = 2.6;
    var rCoil = 0.960;      /* охватывает зубчатый венец (R зуба 0.78) */
    var step = 0.155;       /* шаг между витками по X */
    var PHASE = Math.PI;    /* начинаем снизу, чтобы выводы шли вниз */
    var pts = [];
    var SEG = 220;
    for (var i = 0; i <= SEG; i++) {
      var t = i / SEG;
      var ang = PHASE + t * TURNS * Math.PI * 2;
      pts.push(new THREE.Vector3(
        -0.460 + t * TURNS * step,
        Math.cos(ang) * rCoil,
        Math.sin(ang) * rCoil
      ));
    }
    var curve = new THREE.CatmullRomCurve3(pts);
    var tubeGeo = new THREE.TubeGeometry(curve, 340, 0.040, 14, false);
    coil.add(new THREE.Mesh(tubeGeo, MAT.copper));

    /* подающие шины: сначала наружу по радиусу, затем вниз — в обход деталей */
    function lead(points) {
      var cv = new THREE.CatmullRomCurve3(points);
      var g = new THREE.TubeGeometry(cv, 90, 0.036, 12, false);
      return new THREE.Mesh(g, MAT.copper);
    }
    var s0 = pts[0].clone();
    var e0 = pts[pts.length - 1].clone();

    /* вертикальный спуск держим на радиусе ~1,1 — вне вала и фланца */
    /* выводы коротко уходят за заднюю часть витка — в кадре не видны */
    function lead(a, mid, end) {
      var cv = new THREE.CatmullRomCurve3([a, mid, end]);
      return new THREE.Mesh(new THREE.TubeGeometry(cv, 40, 0.032, 10, false), MAT.copper);
    }
    coil.add(lead(s0,
      new THREE.Vector3(s0.x, s0.y - 0.10, s0.z - 0.34),
      new THREE.Vector3(s0.x, s0.y - 0.26, s0.z - 0.60)));
    coil.add(lead(e0,
      new THREE.Vector3(e0.x, e0.y - 0.10, e0.z - 0.34),
      new THREE.Vector3(e0.x, e0.y - 0.26, e0.z - 0.60)));

    /* зона нагрева — светящийся поясок на шейке под колесо */
    var heat = new THREE.Mesh(
      new THREE.TorusGeometry(0.425, 0.028, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xe2622c, transparent: true, opacity: 0 })
    );
    heat.rotation.y = Math.PI / 2;
    heat.position.x = -0.09;
    heat.userData.noPick = true;      /* не участвует в режимах и подсветке */
    heat.visible = false;
    coil.add(heat);
    coil.userData.heatMesh = heat;
  })();

  coil.userData.part = {
    no: '5', short: 'Виток индуктора ТВЧ',
    name: 'Медный виток индуктора ТВЧ',
    desc: 'Профильная медная трубка с водяным охлаждением, охватывающая зону посадки колеса. Нагрев под закалку/сборку выполняется без контакта с деталью.',
    rows: [
      ['Технология', 'Индукционный нагрев ТВЧ'],
      ['Материал', 'Медь, профильная трубка'],
      ['Охлаждение', 'Водяной контур'],
      ['Зона нагрева', 'Посадочный поясок']
    ]
  };

  /* ---------- сборка ---------- */
  var PARTS = [shaft, gear, bearing, flange, coil];

  /* материалы общие между деталями — клонируем для каждой детали,
     чтобы подсветка одной позиции не задевала соседние */
  PARTS.forEach(function (p) {
    var map = new Map();
    p.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      if (Array.isArray(o.material)) {
        o.material = o.material.map(function (mm) {
          if (!map.has(mm)) map.set(mm, mm.clone());
          return map.get(mm);
        });
      } else {
        if (!map.has(o.material)) map.set(o.material, o.material.clone());
        o.material = map.get(o.material);
      }
      o.castShadow = false;
      o.receiveShadow = false;
      if (o.userData.noPick) return;
      o.userData.partGroup = p;
    });
    root.add(p);
  });

  /* материал нагрева имеет отдельный, не участвующий в PBR-клонировании экземпляр */
  var coilHeat = coil.userData.heatMesh;
  if (coilHeat && coilHeat.material) coilHeat.material = coilHeat.material.clone();

  /* исходные позиции и «взрывные» смещения */
  PARTS.forEach(function (p) {
    p.userData.home = p.position.clone();
  });

  var EXPLODE = [
    new THREE.Vector3(-0.70, 0.12, 0.00),   /* вал — влево */
    new THREE.Vector3(-0.05, 0.52, 0.34),   /* колесо — вверх и на зрителя */
    new THREE.Vector3(0.86, 0.46, 0.56),    /* обойма */
    new THREE.Vector3(1.52, 0.14, 0.00),    /* фланец — вправо */
    new THREE.Vector3(-0.10, -0.16, -1.05)  /* виток — назад, чтобы освободить вид */
  ];

  /* материалы для подсветки: клонируем, чтобы светить по детали */
  PARTS.forEach(function (p) {
    p.userData.mats = [];
    p.traverse(function (o) {
      if (o.isMesh && o.material && !o.userData.noPick) {
        if (p.userData.mats.indexOf(o.material) === -1) p.userData.mats.push(o.material);
      }
    });
  });

  /* ---------- выноски (HTML-слой) ---------- */
  var overlay = document.getElementById('scene-labels');
  var labels = [];

  (function buildLabels() {
    if (!overlay) return;
    PARTS.forEach(function (p, i) {
      var info = p.userData.part;
      var el = document.createElement('div');
      el.className = 'scene-label';
      el.setAttribute('data-leader', String(i));
      el.textContent = info.no + ' · ' + info.short.toUpperCase();
      overlay.appendChild(el);
      labels.push({ el: el, part: p });
    });
  })();

  /* ---------- состояния ---------- */
  var state = {
    mode: 'assembly',        /* assembly | explode | wire */
    exploded: 0,             /* 0..1 анимируемая величина */
    explodedPrev: -1,
    explodedTarget: 0,
    progress: 0,             /* 0..1 скролл-прогресс */
    hover: null,
    selected: null,
    pointer: new THREE.Vector2(-10, -10),
    pointerActive: false,
    manual: false,
    idle: 0
  };

  /* группы для «взрыва»: собственный offset детали */
  PARTS.forEach(function (p) {
    p.userData.offset = new THREE.Vector3();
  });

  /* ---------- режимы ---------- */
  var allMats = [];
  PARTS.forEach(function (p) {
    p.userData.mats.forEach(function (m) {
      if (allMats.indexOf(m) === -1) allMats.push(m);
    });
  });
  allMats.forEach(function (m) {
    m.userData.baseColor = m.color.clone();
    m.userData.origMetalness = m.metalness;
    m.userData.origEnv = m.envMapIntensity;
    m.userData.origTransparent = m.transparent;
  });

  function setMode(mode) {
    state.mode = mode;
    state.explodedTarget = mode === 'explode' ? 1 : 0;

    $$('[data-scene-mode]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-scene-mode') === mode));
    });

    var wire = (mode === 'wire');

    allMats.forEach(function (m) {
      m.wireframe = wire;
      m.transparent = wire;
      m.opacity = 1;
      m.depthWrite = !wire;
      m.envMapIntensity = wire ? 0 : m.userData.origEnv;
      m.roughness = wire ? 1 : m.userData.origRoughness;
      m.metalness = wire ? 0 : m.userData.origMetalness;
      if (wire) m.color.setHex(0x2f353b);
      else m.color.copy(m.userData.baseColor);
      m.needsUpdate = true;
    });

    /* в каркасе гасим свет, иначе плотная сетка выбеливается */
    var k = wire ? 0.28 : 1;
    key.intensity = 2.1 * k;
    rim.intensity = 1.35 * k;
    fill.intensity = 0.85 * k;
    amb.intensity = 0.55 * (wire ? 2.4 : 1);
    renderer.setClearColor(wire ? 0x0d0e10 : 0x000000, wire ? 1 : 0);

    var hint = document.getElementById('scene-hint');
    if (hint) {
      hint.textContent = mode === 'wire'
        ? 'Каркас: тяните мышью для поворота'
        : mode === 'explode'
          ? 'Взрыв-схема: пять позиций сборки'
          : 'Потяните мышью · выберите деталь';
    }
  }
  allMats.forEach(function (m) { m.userData.origRoughness = m.roughness; });

  /* ---------- подсветка ---------- */
  function applyHighlight() {
    PARTS.forEach(function (p) {
      var isHover = state.hover === p;
      var isSel = state.selected === p;
      p.userData.mats.forEach(function (m) {
        var base = m.userData.baseEmissive;
        if (!(base && base.isColor)) base = m.userData.baseEmissive = new THREE.Color(0x000000);
        /* у медного витка базовая эмиссия — «нагрев», задаётся скроллом */
        if (m.userData.heatEm) base.setRGB(m.userData.heatEm[0], m.userData.heatEm[1], m.userData.heatEm[2]);
        else base.setRGB(0, 0, 0);
        if (isSel) m.emissive.copy(base).lerp(new THREE.Color(0xb4491f), 0.75);
        else if (isHover) m.emissive.copy(base).lerp(new THREE.Color(0xe2622c), 0.45);
        else m.emissive.copy(base);
      });
    });
    host.style.cursor = state.hover ? 'pointer' : 'grab';
  }

  /* ---------- карточка детали ---------- */
  var card = document.getElementById('part-card');

  function showPartCard(part) {
    if (!card || !part) return;
    var info = part.userData.part;
    card.innerHTML =
      '<div class="part-card__head">' +
        '<div><div class="part-card__no">ПОЗИЦИЯ ' + info.no + '</div>' +
        '<h4>' + esc(info.name) + '</h4></div>' +
        '<button class="part-card__close" data-part-close aria-label="Закрыть карточку"></button>' +
      '</div>' +
      '<p>' + esc(info.desc) + '</p>' +
      '<dl>' + info.rows.map(function (r) {
        return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
      }).join('') + '</dl>';
    card.setAttribute('data-open', 'true');

    /* позиционируем у курсора, не выходя за границы */
    var rect = host.getBoundingClientRect();
    var x = state.pointer.x * rect.width + rect.left;
    var y = state.pointer.y * rect.height + rect.top;
    var cw = card.offsetWidth || 330, ch = card.offsetHeight || 300;
    var left = Math.min(Math.max(x + 22, rect.left + 16), rect.right - cw - 16);
    var top = Math.min(Math.max(y - 40, rect.top + 90), rect.top + rect.height - ch - 20);
    card.style.left = (left - rect.left) + 'px';
    card.style.top = (top - rect.top) + 'px';
    card.style.right = 'auto';
    card.style.bottom = 'auto';
  }

  function hidePartCard() {
    if (!card) return;
    card.setAttribute('data-open', 'false');
  }

  function selectPart(part) {
    state.selected = part;
    applyHighlight();
    if (part) showPartCard(part); else hidePartCard();
  }

  /* ---------- раскладка камеры по этапам ---------- */
  var STEPS = [
    { p: new THREE.Vector3(5.30, 2.95, 6.90), t: new THREE.Vector3(-0.10, 0.00, 0.00), fov: 34 },
    { p: new THREE.Vector3(2.65, 1.70, 6.05), t: new THREE.Vector3(-1.05, 0.10, 0.00), fov: 34 },
    { p: new THREE.Vector3(-2.55, 1.45, 6.15), t: new THREE.Vector3(-0.35, 0.00, 0.00), fov: 34 },
    { p: new THREE.Vector3(1.95, 2.35, 5.85), t: new THREE.Vector3(0.45, 0.05, 0.00), fov: 34 },
    { p: new THREE.Vector3(2.30, 3.05, 8.00), t: new THREE.Vector3(0.10, -0.05, 0.00), fov: 40 },
    { p: new THREE.Vector3(5.10, 2.85, 6.70), t: new THREE.Vector3(-0.10, 0.00, 0.00), fov: 34 }
  ];

  var camFrom = new THREE.Vector3();
  var camTgt = new THREE.Vector3();
  var targetTmp = new THREE.Vector3();
  var smoothTarget = new THREE.Vector3(-0.10, 0, 0);

  function lerpStep(pr) {
    var n = STEPS.length - 1;
    var f = Math.min(Math.max(pr, 0), 0.9999) * n;
    var i = Math.floor(f);
    var t = f - i;
    var e = t * t * (3 - 2 * t);
    var a = STEPS[i], b = STEPS[Math.min(i + 1, n)];
    camFrom.copy(a.p).lerp(b.p, e);
    targetTmp.copy(a.t).lerp(b.t, e);
    return { p: camFrom, t: targetTmp, fov: a.fov + (b.fov - a.fov) * e };
  }

  /* ---------- ручное вращение ---------- */
  var drag = { active: false, x: 0, y: 0, rotY: 0, rotX: 0, targetRotY: 0, targetRotX: 0 };

  host.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    drag.active = true;
    drag.x = e.clientX; drag.y = e.clientY;
    host.setPointerCapture && host.setPointerCapture(e.pointerId);
    state.manual = true;
    host.style.cursor = 'grabbing';
    state.idle = 0;
  });
  window.addEventListener('pointerup', function () {
    if (!drag.active) return;
    drag.active = false;
    host.style.cursor = state.hover ? 'pointer' : 'grab';
  });
  host.addEventListener('pointermove', function (e) {
    var rect = host.getBoundingClientRect();
    state.pointer.set((e.clientX - rect.left) / rect.width * 2 - 1,
                      -((e.clientY - rect.top) / rect.height) * 2 + 1);
    state.pointerActive = true;

    if (drag.active) {
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      drag.targetRotY += dx * 0.0062;
      drag.targetRotX = Math.min(Math.max(drag.targetRotX + dy * 0.0038, -0.55), 0.55);
      state.idle = 0;
    }
  });
  host.addEventListener('pointerleave', function () {
    state.pointerActive = false;
    if (state.hover) { state.hover = null; applyHighlight(); }
  });
  host.addEventListener('dblclick', function () {
    drag.targetRotY = 0; drag.targetRotX = 0;
    state.manual = false;
    state.idle = 0;
  });

  /* ---------- raycast ---------- */
  var raycaster = new THREE.Raycaster();
  var pickables = [];
  root.traverse(function (o) { if (o.isMesh) pickables.push(o); });

  function pickPart() {
    if (!state.pointerActive) return null;
    raycaster.setFromCamera(state.pointer, camera);
    var hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    for (var i = 0; i < hits.length; i++) {
      var g = hits[i].object;
      while (g && !g.userData.part) g = g.parent;
      if (g) return g;
    }
    return null;
  }

  host.addEventListener('click', function (e) {
    if (drag.active) return;
    var p = pickPart();
    if (p) {
      if (state.selected === p) selectPart(null);
      else selectPart(p);
    } else {
      selectPart(null);
    }
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-part-close]')) selectPart(null);
  });

  /* ---------- кнопки режимов ---------- */
  $$('[data-scene-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      setMode(b.getAttribute('data-scene-mode'));
    });
  });

  /* ---------- прогресс скролла ---------- */
  var stage = document.querySelector('.stage');
  var stepEls = $$('.step-card');
  var railEls = $$('.step-rail span');

  function updateProgress() {
    if (!stage) return;
    var rect = stage.getBoundingClientRect();
    var total = stage.offsetHeight - window.innerHeight;
    if (total <= 0) return;
    var pr = (-rect.top) / total;
    state.progress = Math.min(Math.max(pr, 0), 1);

    /* этап 0 — герой, далее по одной карточке; переключение строго по границам */
    var cards = stepEls.length;
    var n = cards + 1;
    var idx = Math.min(n - 1, Math.floor(state.progress * n * 0.9999));

    stepEls.forEach(function (el, i) {
      el.classList.toggle('is-on', i === idx - 1);
    });
    railEls.forEach(function (el, i) { el.classList.toggle('is-on', i === idx); });
    if (stage) stage.setAttribute('data-step', String(idx));

    /* герой виден ровно на первом этапе — и исчезает вместе с переключением на карточку */
    var hero = document.querySelector('.hero-copy');
    if (hero) hero.classList.toggle('is-faded', idx > 0);

    /* виток разогревается на этапе ТВЧ и полностью остывает к концу */
    var heat = coil.userData.heatMesh;
    if (heat) {
      var h = Math.max(0, Math.min(1, (state.progress - 0.30) / 0.09));
      h = h * (1 - Math.max(0, (state.progress - 0.50) / 0.14));
      h = Math.max(0, h);
      heat.material.opacity = h * 0.85;
      heat.visible = h > 0.01;
      coil.userData.mats.forEach(function (m) {
        if (!m.emissive) return;
        m.userData.heatEm = h > 0.002 ? [0.54 * h, 0.16 * h, 0.03 * h] : null;
      });
      applyHighlight();
    }

    /* разнесение на предпоследнем этапе, обратная сборка — на последнем */
    if (state.mode === 'assembly') {
      var ex;
      if (state.progress < 0.66) ex = 0;                                  /* собран */
      else if (state.progress < 0.76) ex = (state.progress - 0.66) / 0.10; /* разнесение */
      else if (state.progress < 0.84) ex = 1;                             /* схема раскрыта */
      else if (state.progress < 0.97) ex = 1 - (state.progress - 0.84) / 0.13; /* сборка */
      else ex = 0;                                                        /* цельный узел */
      state.explodedTarget = Math.max(0, Math.min(1, ex));
    }
  }


  window.addEventListener('scroll', updateProgress, { passive: true });

  /* ---------- выноски: покадровая привязка к мировым координатам ---------- */
  var v3 = new THREE.Vector3();

  function updateLabels() {
    if (!overlay || !labels.length) return;
    var w = host.clientWidth, h = host.clientHeight;

    var show = state.mode === 'explode' || (state.mode === 'assembly' && state.exploded > 0.55);
    overlay.classList.toggle('is-on', show);

    if (!show) {
      labels.forEach(function (L) { L.el.style.visibility = 'hidden'; });
      return;
    }

    /* занятые позиции — минимальное разведение пересекающихся подписей */
    var taken = [];

    labels.forEach(function (L) {
      L.el.style.visibility = 'visible';

      /* мировая точка детали с учётом вращения root и взрыв-схемы */
      L.part.getWorldPosition(v3);
      var z = v3.z;
      v3.project(camera);

      if (v3.z > 1) { L.el.style.visibility = 'hidden'; return; }

      var sx = (v3.x * 0.5 + 0.5) * w;
      var sy = (-v3.y * 0.5 + 0.5) * h;

      /* подпись — чуть выше и правее самой точки */
      var tx = sx + 12;
      var ty = sy - 18;

      var guard = 0;
      while (guard++ < 8 && taken.some(function (t) {
        return Math.abs(t.x - tx) < 150 && Math.abs(t.y - ty) < 18;
      })) {
        ty -= 19;
      }
      taken.push({ x: tx, y: ty });

      /* не даём подписи уехать за край сцены */
      tx = Math.max(8, Math.min(w - 150, tx));
      ty = Math.max(8, Math.min(h - 24, ty));

      L.el.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';

      /* глубина: дальние детали чуть приглушаем */
      var near = Math.max(0.35, Math.min(1, 1 - (z + 6) * 0.055));
      L.el.style.opacity = near.toFixed(2);
    });
  }

  /* ---------- рендер-цикл ---------- */
  var clock = new THREE.Clock();
  var hoverTick = 0;
  var isVisible = true;

  function frame() {
    var dt = Math.min(clock.getDelta(), 0.05);
    requestAnimationFrame(frame);
    if (!isVisible) return;

    /* сглаживание ручного вращения */
    drag.rotY += (drag.targetRotY - drag.rotY) * Math.min(1, dt * 9);
    drag.rotX += (drag.targetRotX - drag.rotX) * Math.min(1, dt * 9);

    /* плавный взрыв и обратная сборка */
    state.exploded += (state.explodedTarget - state.exploded) * Math.min(1, dt * 3.4);

    PARTS.forEach(function (p, i) {
      var e = state.exploded;
      var ee = e * e * (3 - 2 * e);
      p.position.copy(p.userData.home).addScaledVector(EXPLODE[i], ee);
    });
    /* авто-вращение, когда пользователь не трогает */
    if (!drag.active) {
      state.idle += dt;
      if (state.idle > 2.4) drag.targetRotY += dt * 0.055;
    }
    root.rotation.y = drag.rotY;
    root.rotation.x = drag.rotX * 0.55;

    /* камера по прогрессу скролла */
    var pr = state.progress;
    var step = lerpStep(pr);
    /* lerpStep уже положил позицию и точку взгляда в camFrom / targetTmp */
    if (!drag.active && state.pointerActive) {
      camFrom.x += state.pointer.x * 0.16;
      camFrom.y += state.pointer.y * 0.10;
    }
    /* адаптивный отъезд на узких экранах */
    var aspect = camera.aspect;
    if (aspect < 1.15) {
      var k = 1 + (1.15 - aspect) * 0.75;
      camFrom.sub(targetTmp).multiplyScalar(k).add(targetTmp);
    }

    camera.position.lerp(camFrom, Math.min(1, dt * 3.4));
    smoothTarget.lerp(targetTmp, Math.min(1, dt * 3.4));
    camera.lookAt(smoothTarget);

    var targetFov = step.fov + (aspect < 0.8 ? 8 : 0);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();

    /* hover — раз в 2 кадра */
    hoverTick++;
    if (hoverTick % 2 === 0) {
      var hovered = pickPart();
      if (hovered !== state.hover) {
        state.hover = hovered;
        applyHighlight();
      }
    }

    updateLabels();
    renderer.render(scene, camera);
  }

  /* ---------- resize ---------- */
  function resize() {
    var w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;

    /* на широких экранах смещаем кадр вправо: текст героя занимает левую половину */
    if (w >= 1000) {
      var shift = Math.min(w * 0.175, 260);
      camera.setViewOffset(w, h, -shift, 0, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    PARTS.forEach(function (p) { p.userData.bbox = null; });
  }

  var ro = ('ResizeObserver' in window) ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(host);
  window.addEventListener('resize', resize);

  /* ---------- старт ---------- */
  resize();
  updateProgress();
  setMode('assembly');
  camera.position.copy(STEPS[0].p);
  camera.lookAt(STEPS[0].t);
  applyHighlight();
  requestAnimationFrame(frame);
  window.addEventListener('resize', function () { updateProgress(); }, { passive: true });

  /* пауза рендера, когда сцена вне экрана */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        isVisible = en.isIntersecting;
        if (isVisible) clock.getDelta();
      });
    }, { threshold: 0 }).observe(host);
  }









})();
