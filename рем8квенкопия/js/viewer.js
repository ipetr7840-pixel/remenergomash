/* Локальный предпросмотр прикреплённых файлов: STL/OBJ (Three.js), SVG/DXF/растр,
   техническая карточка для STEP/STP/DWG/PDF. Всё разбирается в браузере. */
(function () {
  'use strict';
  var MODEL = ['stl', 'obj'];
  var DRAW = ['svg', 'dxf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];
  var threePromise = null;

  function ensureThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threePromise) return threePromise;
    var srcs = ['js/vendor/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'];
    threePromise = new Promise(function (res, rej) {
      (function next(i) {
        if (window.THREE) return res(window.THREE);
        if (i >= srcs.length) return rej(new Error('three'));
        var s = document.createElement('script'); s.src = srcs[i];
        s.onload = function () { window.THREE ? res(window.THREE) : next(i + 1); };
        s.onerror = function () { s.remove(); next(i + 1); };
        document.head.appendChild(s);
      })(0);
    });
    return threePromise;
  }
  function fmtSize(b) { if (b < 1024) return b + ' Б'; if (b < 1048576) return (b / 1024).toFixed(1).replace('.', ',') + ' КБ'; return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ'; }
  function nf(v, d) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: d }); }
  function readText(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = function () { rej(new Error('read')); }; r.readAsText(file); }); }
  function readBuffer(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('read')); }; r.readAsArrayBuffer(file); }); }

  /* ---------- STL ---------- */
  function parseSTL(buf) {
    var dv = new DataView(buf);
    var tris = 0, binary = false;
    if (buf.byteLength > 84) {
      var n = dv.getUint32(80, true);
      if (84 + n * 50 === buf.byteLength && n > 0) { binary = true; tris = n; }
    }
    var MAX = 180000, stride = 1, positions;
    if (binary) {
      stride = Math.max(1, Math.ceil(tris / MAX));
      var kept = Math.floor(tris / stride);
      positions = new Float32Array(kept * 9);
      var o = 0;
      for (var i = 0; i < tris; i += stride) {
        var base = 84 + i * 50 + 12;
        for (var v = 0; v < 3; v++) {
          positions[o++] = dv.getFloat32(base + v * 12, true);
          positions[o++] = dv.getFloat32(base + v * 12 + 4, true);
          positions[o++] = dv.getFloat32(base + v * 12 + 8, true);
        }
      }
      return { positions: positions, tris: tris, shown: kept, binary: true };
    }
    var text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
    var re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g, m, arr = [];
    while ((m = re.exec(text)) !== null) { arr.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])); if (arr.length > MAX * 9) break; }
    if (arr.length < 9) return null;
    return { positions: new Float32Array(arr), tris: Math.floor(arr.length / 9), shown: Math.floor(arr.length / 9), binary: false };
  }

  /* ---------- OBJ ---------- */
  function parseOBJ(text) {
    var verts = [], out = [], MAX = 180000, faces = 0;
    var lines = text.split(/\r\n|\r|\n/);
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i].trim();
      if (L.charAt(0) === 'v' && L.charAt(1) === ' ') {
        var p = L.split(/\s+/);
        verts.push([parseFloat(p[1]), parseFloat(p[2]), parseFloat(p[3])]);
      } else if (L.charAt(0) === 'f' && L.charAt(1) === ' ') {
        var t = L.split(/\s+/).slice(1).map(function (tok) {
          var idx = parseInt(tok.split('/')[0], 10);
          if (isNaN(idx)) return null;
          return idx > 0 ? verts[idx - 1] : verts[verts.length + idx];
        }).filter(Boolean);
        if (t.length < 3) continue;
        for (var k = 1; k < t.length - 1; k++) {
          faces++;
          if (out.length > MAX * 9) break;
          [t[0], t[k], t[k + 1]].forEach(function (v) { out.push(v[0], v[1], v[2]); });
        }
      }
    }
    if (out.length < 9) return null;
    return { positions: new Float32Array(out), tris: faces, shown: Math.floor(out.length / 9), binary: false };
  }

  /* ---------- DXF: LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE ---------- */
  function parseDXF(text) {
    var lines = text.split(/\r\n|\r|\n/), pairs = [], i = 0;
    while (i + 1 < lines.length) {
      var code = parseInt(lines[i].trim(), 10);
      if (isNaN(code)) { i++; continue; }
      pairs.push([code, lines[i + 1].trim()]);
      i += 2;
    }
    var shapes = [], cur = null, vertex = null, inEnt = false;
    function flushVertex() { if (vertex && cur && vertex.x != null) cur.pts.push([vertex.x, vertex.y || 0]); vertex = null; }
    function flush() {
      flushVertex();
      if (!cur) return;
      if (cur.type === 'LINE' && cur.x1 != null && cur.x2 != null) shapes.push({ t: 'line', a: [cur.x1, cur.y1 || 0], b: [cur.x2, cur.y2 || 0] });
      else if (cur.type === 'CIRCLE' && cur.cx != null && cur.r > 0) shapes.push({ t: 'circle', c: [cur.cx, cur.cy || 0], r: cur.r });
      else if (cur.type === 'ARC' && cur.cx != null && cur.r > 0) shapes.push({ t: 'arc', c: [cur.cx, cur.cy || 0], r: cur.r, a0: cur.a0 || 0, a1: cur.a1 == null ? 360 : cur.a1 });
      else if ((cur.type === 'LWPOLYLINE' || cur.type === 'POLYLINE') && cur.pts.length > 1) shapes.push({ t: 'poly', pts: cur.pts.slice(), closed: !!cur.closed });
      cur = null;
    }
    for (var k = 0; k < pairs.length; k++) {
      var c = pairs[k][0], v = pairs[k][1];
      if (c === 0) {
        if (v === 'SECTION') { inEnt = false; continue; }
        if (v === 'ENDSEC') { flush(); inEnt = false; continue; }
        if (v === 'VERTEX') { flushVertex(); if (cur && cur.type === 'POLYLINE') vertex = {}; continue; }
        if (v === 'SEQEND') { flushVertex(); continue; }
        flush();
        if (inEnt && ['LINE', 'CIRCLE', 'ARC', 'LWPOLYLINE', 'POLYLINE'].indexOf(v) > -1) cur = { type: v, pts: [] };
        continue;
      }
      if (c === 2 && v === 'ENTITIES') { inEnt = true; continue; }
      var target = vertex || cur;
      if (!target) continue;
      var n = parseFloat(v);
      if (vertex) { if (c === 10) vertex.x = n; else if (c === 20) vertex.y = n; continue; }
      if (cur.type === 'LINE') {
        if (c === 10) cur.x1 = n; else if (c === 20) cur.y1 = n; else if (c === 11) cur.x2 = n; else if (c === 21) cur.y2 = n;
      } else if (cur.type === 'CIRCLE' || cur.type === 'ARC') {
        if (c === 10) cur.cx = n; else if (c === 20) cur.cy = n; else if (c === 40) cur.r = n;
        else if (c === 50) cur.a0 = n; else if (c === 51) cur.a1 = n;
      } else {
        if (c === 10) cur.pts.push([n, 0]);
        else if (c === 20 && cur.pts.length) cur.pts[cur.pts.length - 1][1] = n;
        else if (c === 70) cur.closed = (parseInt(v, 10) & 1) === 1;
      }
    }
    flush();
    return shapes;
  }

  function shapesToSvg(shapes) {
    if (!shapes.length) return null;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    function ext(x, y) { if (!isFinite(x) || !isFinite(y)) return; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    shapes.forEach(function (s) {
      if (s.t === 'line') { ext(s.a[0], s.a[1]); ext(s.b[0], s.b[1]); }
      else if (s.t === 'circle' || s.t === 'arc') { ext(s.c[0] - s.r, s.c[1] - s.r); ext(s.c[0] + s.r, s.c[1] + s.r); }
      else s.pts.forEach(function (p) { ext(p[0], p[1]); });
    });
    if (!isFinite(minX) || !isFinite(minY)) return null;
    var w = Math.max(1e-6, maxX - minX), h = Math.max(1e-6, maxY - minY);
    var pad = Math.max(w, h) * 0.06;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', (minX - pad) + ' ' + (-maxY - pad) + ' ' + (w + pad * 2) + ' ' + (h + pad * 2));
    svg.setAttribute('width', '900');
    svg.setAttribute('height', String(Math.max(120, Math.round(900 * (h + pad * 2) / (w + pad * 2)))));
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', 'scale(1,-1)');
    g.setAttribute('fill', 'none');
    g.setAttribute('stroke', '#181B20');
    g.setAttribute('stroke-width', String(Math.max(w, h) / 500));
    g.setAttribute('vector-effect', 'non-scaling-stroke');
    shapes.forEach(function (s) {
      var el;
      if (s.t === 'line') { el = document.createElementNS(NS, 'line'); el.setAttribute('x1', s.a[0]); el.setAttribute('y1', s.a[1]); el.setAttribute('x2', s.b[0]); el.setAttribute('y2', s.b[1]); }
      else if (s.t === 'circle') { el = document.createElementNS(NS, 'circle'); el.setAttribute('cx', s.c[0]); el.setAttribute('cy', s.c[1]); el.setAttribute('r', s.r); }
      else if (s.t === 'arc') {
        var a0 = s.a0 * Math.PI / 180, a1 = s.a1 * Math.PI / 180;
        var x0 = s.c[0] + s.r * Math.cos(a0), y0 = s.c[1] + s.r * Math.sin(a0);
        var x1 = s.c[0] + s.r * Math.cos(a1), y1 = s.c[1] + s.r * Math.sin(a1);
        var delta = ((s.a1 - s.a0) % 360 + 360) % 360;
        el = document.createElementNS(NS, 'path');
        el.setAttribute('d', 'M' + x0 + ',' + y0 + ' A' + s.r + ',' + s.r + ' 0 ' + (delta > 180 ? 1 : 0) + ',1 ' + x1 + ',' + y1);
      } else {
        el = document.createElementNS(NS, s.closed ? 'polygon' : 'polyline');
        el.setAttribute('points', s.pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
      }
      g.appendChild(el);
    });
    svg.appendChild(g);
    return { svg: svg, w: w, h: h, count: shapes.length };
  }

  /* ---------- мини-просмотрщик 3D ---------- */
  function Mini3D(stage, geomData) {
    var THREE = window.THREE, disposed = false, raf = 0;
    var W = stage.clientWidth || 400, H = stage.clientHeight || 260;
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(38, W / H, 0.01, 5000);
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(W, H);
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    stage.appendChild(renderer.domElement);
    var canvas = renderer.domElement;
    canvas.setAttribute('aria-label', 'Предпросмотр модели: вращение перетаскиванием, масштаб колесом');
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0x9A958B, 0.85));
    var k = new THREE.DirectionalLight(0xFFFFFF, 0.85); k.position.set(4, 6, 5); scene.add(k);
    var r = new THREE.DirectionalLight(0xD98A55, 0.4); r.position.set(-5, 2, -4); scene.add(r);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(geomData.positions, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    var bb = geo.boundingBox, size = new THREE.Vector3(), center = new THREE.Vector3();
    bb.getSize(size); bb.getCenter(center);
    geo.translate(-center.x, -center.y, -center.z);
    var maxDim = Math.max(size.x, size.y, size.z) || 1;
    var mat = new THREE.MeshStandardMaterial({ color: 0xC9CFD6, metalness: 0.35, roughness: 0.55, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(geo, mat);
    var group = new THREE.Group(); group.add(mesh); scene.add(group);
    var edges = null;
    if (geomData.shown <= 24000) {
      edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), new THREE.LineBasicMaterial({ color: 0x181B20, transparent: true, opacity: 0.22 }));
      group.add(edges);
    }
    var dist = maxDim * 2.1;
    var rx = 0.35, ry = -0.6, trx = rx, try_ = ry, zoom = 1, tzoom = 1;
    var drag = false, px = 0, py = 0, id = null, auto = true, resume = null;
    function onDown(e) {
      drag = true; id = e.pointerId; px = e.clientX; py = e.clientY; auto = false;
      if (resume) clearTimeout(resume);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      canvas.classList.add('is-grabbing');
    }
    function onMove(e) {
      if (!drag || e.pointerId !== id) return;
      try_ += (e.clientX - px) * 0.008; trx = Math.max(-1.3, Math.min(1.3, trx + (e.clientY - py) * 0.007));
      px = e.clientX; py = e.clientY;
    }
    function onUp(e) {
      if (e.pointerId !== id) return;
      drag = false; id = null; canvas.classList.remove('is-grabbing');
      resume = setTimeout(function () { auto = true; }, 2400);
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    function onWheel(e) { e.preventDefault(); tzoom = Math.max(0.4, Math.min(3, tzoom * (e.deltaY > 0 ? 1.08 : 0.92))); }
    canvas.addEventListener('wheel', onWheel, { passive: false });
    var ro = ('ResizeObserver' in window) ? new ResizeObserver(function () {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    }) : null;
    if (ro) ro.observe(stage);
    var visible = true;
    var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.02 }) : null;
    if (io) io.observe(stage);
    function loop() {
      raf = requestAnimationFrame(loop);
      if (disposed || !visible || document.hidden) return;
      if (auto && !drag) try_ += 0.004;
      rx += (trx - rx) * 0.12; ry += (try_ - ry) * 0.12; zoom += (tzoom - zoom) * 0.12;
      group.rotation.set(rx, ry, 0);
      camera.position.set(0, 0, dist * zoom);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(loop);
    var mx = Math.max(size.x, size.y, size.z) || 1;
    return {
      info: 'Габарит ' + nf(size.x, 2) + ' × ' + nf(size.y, 2) + ' × ' + nf(size.z, 2) + ' · пропорции 1 : ' + nf(size.y / mx, 2) + ' : ' + nf(size.z / mx, 2) + ' · треугольников ' + nf(geomData.tris, 0),
      zoomBy: function (f) { tzoom = Math.max(0.4, Math.min(3, tzoom * f)); },
      reset: function () { trx = 0.35; try_ = -0.6; tzoom = 1; auto = true; },
      dispose: function () {
        disposed = true; cancelAnimationFrame(raf);
        if (resume) clearTimeout(resume);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('wheel', onWheel);
        if (ro) ro.disconnect(); if (io) io.disconnect();
        geo.dispose(); mat.dispose();
        if (edges) { edges.geometry.dispose(); edges.material.dispose(); }
        renderer.dispose();
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
  }

  /* ---------- плоский просмотр с масштабом и панорамой ---------- */
  function Flat(stage, node, natural) {
    var wrap = document.createElement('div'); wrap.className = 'pv-2d';
    var obj = document.createElement('div'); obj.className = 'pv-obj';
    obj.appendChild(node); wrap.appendChild(obj); stage.appendChild(wrap);
    var k = 1, tx = 0, ty = 0, drag = false, px = 0, py = 0, id = null;
    function fit() {
      var w = stage.clientWidth || 400, h = stage.clientHeight || 260;
      k = Math.min((w - 24) / natural.w, (h - 24) / natural.h);
      if (!isFinite(k) || k <= 0) k = 1;
      k = Math.min(k, 4);
      tx = -natural.w * k / 2; ty = -natural.h * k / 2;
      apply();
    }
    function apply() { obj.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')'; }
    function zoomAt(f, cx, cy) {
      var nk = Math.max(0.05, Math.min(24, k * f));
      var r = stage.getBoundingClientRect();
      var ox = cx - r.left - r.width / 2, oy = cy - r.top - r.height / 2;
      tx = ox - (ox - tx) * (nk / k); ty = oy - (oy - ty) * (nk / k);
      k = nk; apply();
    }
    function down(e) { drag = true; id = e.pointerId; px = e.clientX; py = e.clientY; try { wrap.setPointerCapture(e.pointerId); } catch (_) {} wrap.classList.add('is-grabbing'); }
    function move(e) { if (!drag || e.pointerId !== id) return; tx += e.clientX - px; ty += e.clientY - py; px = e.clientX; py = e.clientY; apply(); }
    function up(e) { if (e.pointerId !== id) return; drag = false; id = null; wrap.classList.remove('is-grabbing'); }
    function wheel(e) { e.preventDefault(); zoomAt(e.deltaY > 0 ? 0.9 : 1.1, e.clientX, e.clientY); }
    wrap.addEventListener('pointerdown', down);
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', wheel, { passive: false });
    fit();
    var ro = ('ResizeObserver' in window) ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(stage);
    return {
      zoomBy: function (f) { var r = stage.getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); },
      reset: fit,
      dispose: function () {
        wrap.removeEventListener('pointerdown', down); wrap.removeEventListener('pointermove', move);
        wrap.removeEventListener('pointerup', up); wrap.removeEventListener('pointercancel', up);
        wrap.removeEventListener('wheel', wheel);
        if (ro) ro.disconnect();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  function create(root) {
    if (!root) return { setFiles: function () {}, destroy: function () {} };
    root.innerHTML =
      '<section class="pv" hidden>' +
      '<div class="pv-head"><h4>Предпросмотр прикреплённого файла</h4><span class="pv-local">Локально в браузере</span></div>' +
      '<div class="pv-tabs" role="tablist" aria-label="Файлы для предпросмотра"></div>' +
      '<div class="pv-stage"></div>' +
      '<div class="pv-bar"><span class="pv-meta"></span><div class="pv-tools">' +
      '<button class="chip chip-sq" type="button" data-pv="out" aria-label="Отдалить">−</button>' +
      '<button class="chip chip-sq" type="button" data-pv="in" aria-label="Приблизить">+</button>' +
      '<button class="chip" type="button" data-pv="fit">Сброс</button>' +
      '</div></div><p class="pv-note"></p></section>';
    var box = root.querySelector('.pv'), tabs = root.querySelector('.pv-tabs'), stage = root.querySelector('.pv-stage');
    var meta = root.querySelector('.pv-meta'), note = root.querySelector('.pv-note'), tools = root.querySelector('.pv-tools');
    var current = null, activeId = null, files = [], url = null, token = 0;

    function kill() {
      if (current && current.dispose) current.dispose();
      current = null;
      if (url) { URL.revokeObjectURL(url); url = null; }
      stage.innerHTML = '';
    }
    function card(f, extra, ready) {
      var d = document.createElement('div'); d.className = 'pv-card';
      var rows = '<div class="row"><span class="k">Файл</span><span class="v">' + f.name.replace(/[&<>"]/g, '') + '</span></div>' +
        '<div class="row"><span class="k">Формат</span><span class="v">' + (f.ext || '—').toUpperCase() + '</span></div>' +
        '<div class="row"><span class="k">Размер</span><span class="v">' + fmtSize(f.size) + '</span></div>' +
        '<div class="row"><span class="k">Проверка формата</span><span class="v ' + (f.error ? 'bad' : 'ok') + '">' + (f.error ? 'не пройден' : 'пройден') + '</span></div>' +
        '<div class="row"><span class="k">Готовность к передаче в ПТО</span><span class="v ' + (ready ? 'ok' : 'bad') + '">' + (ready ? 'готов' : 'требует замены') + '</span></div>';
      d.innerHTML = '<h5>Техническая карточка файла</h5>' + rows;
      var p = document.createElement('p'); p.textContent = extra;
      d.appendChild(p);
      stage.appendChild(d);
      tools.hidden = true;
      meta.textContent = (f.ext || '').toUpperCase() + ' · ' + fmtSize(f.size);
    }
    function show(f) {
      kill();
      var my = ++token;
      activeId = f.id;
      Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('is-on', Number(b.getAttribute('data-id')) === f.id); });
      tools.hidden = false;
      meta.textContent = 'Разбор файла…';
      note.textContent = 'Файл не покидает ваше устройство: разбор выполняется в браузере, отправки на сервер нет.';
      var limit = (window.REM_DATA && window.REM_DATA.fileRules.previewBytes) || 20 * 1024 * 1024;
      var ready = !f.error && f.size > 0;
      if (f.error) { card(f, 'Файл не прошёл проверку формата или размера. Замените его допустимым файлом перед передачей в ПТО.', false); return; }
      if (f.size > limit) { card(f, 'Файл больше 20 МБ: автоматический разбор в браузере отключён, чтобы не блокировать страницу. Передайте файл в ПТО согласованным способом.', ready); return; }

      if (MODEL.indexOf(f.ext) > -1) {
        meta.textContent = 'Загрузка几何…'.replace('几何', 'геометрии');
        Promise.all([ensureThree(), readBuffer(f.file)]).then(function (res) {
          if (my !== token) return;
          var data = f.ext === 'stl' ? parseSTL(res[1]) : null;
          if (f.ext === 'obj') return readText(f.file).then(function (t) { return parseOBJ(t); });
          return data;
        }).then(function (data) {
          if (my !== token) return;
          if (!data) { card(f, 'Не удалось разобрать геометрию файла. Поддерживаются STL (ASCII и бинарный) и OBJ с полигональными гранями. Проверьте экспорт из CAD.', ready); return; }
          current = Mini3D(stage, data);
          meta.textContent = current.info;
          note.textContent = 'Единицы измерения — как в файле. Пропорции рассчитаны по габаритному параллелепипеду. Вращение — перетаскиванием, масштаб — колесом.' +
            (data.shown < data.tris ? ' Показана упрощённая сетка: ' + nf(data.shown, 0) + ' из ' + nf(data.tris, 0) + ' треугольников.' : '');
        }).catch(function () {
          if (my !== token) return;
          card(f, 'Библиотека трёхмерного просмотра недоступна в этой среде. Файл проверен и готов к передаче в ПТО; геометрию можно посмотреть в CAD.', ready);
        });
        return;
      }
      if (f.ext === 'svg' || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].indexOf(f.ext) > -1) {
        url = URL.createObjectURL(f.file);
        var img = document.createElement('img');
        img.alt = 'Предпросмотр чертежа ' + f.name;
        img.onload = function () {
          if (my !== token) return;
          var nw = img.naturalWidth || 800, nh = img.naturalHeight || 600;
          current = Flat(stage, img, { w: nw, h: nh });
          meta.textContent = 'Растр/вектор · ' + nw + ' × ' + nh + ' px · ' + fmtSize(f.size);
          note.textContent = 'Масштаб — колесом или кнопками, перемещение — перетаскиванием. Изображение открыто локально, без загрузки на сервер.';
        };
        img.onerror = function () { if (my !== token) return; card(f, 'Не удалось открыть изображение. Проверьте целостность файла.', false); };
        img.src = url;
        return;
      }
      if (f.ext === 'dxf') {
        readText(f.file).then(function (text) {
          if (my !== token) return;
          var shapes = parseDXF(text);
          var built = shapesToSvg(shapes);
          if (!built) { card(f, 'В файле не найдены поддерживаемые примитивы. Разбираются LINE, CIRCLE, ARC, LWPOLYLINE и POLYLINE из секции ENTITIES. Передайте DXF с 2D-геометрией или PDF чертежа.', ready); return; }
          current = Flat(stage, built.svg, { w: 900, h: parseFloat(built.svg.getAttribute('height')) || 600 });
          meta.textContent = 'DXF · примитивов ' + built.count + ' · габарит ' + nf(built.w, 2) + ' × ' + nf(built.h, 2);
          note.textContent = 'Базовый разбор 2D-примитивов DXF. Слои, размеры, текст и блоки не отображаются — для полного чертежа передайте PDF по ЕСКД.';
        }).catch(function () { if (my === token) card(f, 'Файл DXF не читается как текст. Проверьте кодировку и версию формата.', false); });
        return;
      }
      var why = {
        step: 'Нейтральный 3D-формат обмена. Геометрия STEP не разбирается браузером без серверного ядра CAD — файл принимается ПТО как есть.',
        stp: 'Нейтральный 3D-формат обмена. Геометрия STEP не разбирается браузером без серверного ядра CAD — файл принимается ПТО как есть.',
        dwg: 'Двоичный формат чертежа. Для просмотра на сайте выгрузите PDF или DXF; исходный DWG передаётся в ПТО без изменений.',
        cdw: 'Формат чертежа КОМПАС. Для просмотра на сайте выгрузите PDF или DXF; исходный файл передаётся в ПТО.',
        pdf: 'Документ чертежа по ЕСКД. Предпросмотр PDF встроен в браузер отдельно; карточка подтверждает формат и готовность к передаче.',
        zip: 'Архив с комплектом документации. Содержимое не распаковывается на сайте — архив передаётся в ПТО целиком.'
      }[f.ext] || 'Предпросмотр для этого формата не предусмотрен. Файл проверен и может быть передан в ПТО.';
      card(f, why, ready);
    }

    function setFiles(list) {
      files = (list || []).filter(function (f) { return MODEL.concat(DRAW).indexOf(f.ext) > -1 || ['step', 'stp', 'dwg', 'cdw', 'pdf', 'zip'].indexOf(f.ext) > -1; });
      if (!files.length) { kill(); box.hidden = true; tabs.innerHTML = ''; activeId = null; return; }
      box.hidden = false;
      tabs.innerHTML = files.map(function (f) {
        return '<button class="pv-tab" type="button" role="tab" data-id="' + f.id + '" title="' + f.name.replace(/"/g, '') + '">' + f.name.replace(/[&<>]/g, '') + '</button>';
      }).join('');
      var keep = files.filter(function (f) { return f.id === activeId; })[0];
      show(keep || files[0]);
    }
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('.pv-tab'); if (!b) return;
      var f = files.filter(function (x) { return x.id === Number(b.getAttribute('data-id')); })[0];
      if (f) show(f);
    });
    tools.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pv]'); if (!b || !current) return;
      var a = b.getAttribute('data-pv');
      if (a === 'in') current.zoomBy(0.85);
      else if (a === 'out') current.zoomBy(1.18);
      else current.reset();
    });
    return {
      setFiles: setFiles,
      destroy: function () { token++; kill(); box.hidden = true; }
    };
  }

  window.REM_VIEWER = { create: create };
})();