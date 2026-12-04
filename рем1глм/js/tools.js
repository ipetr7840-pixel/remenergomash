/* ============================================================
   REMENERGOMASH · tools — инженерные инструменты разделов:
   калькулятор массы · шпаргалка ГОСТ · конфигуратор опросного
   листа · чек-лист КД · форма ПТО с предпросмотром файлов.
   Каждый модуль активируется только при наличии своей секции.
   ============================================================ */
'use strict';

var REM = REM || {};
REM.tools = {};

(function () {
  var $ = REM.$, $$ = REM.$$;

  /* ============================================================
     1 · КАЛЬКУЛЯТОР ТЕОРЕТИЧЕСКОЙ МАССЫ ЗАГОТОВКИ
     ============================================================ */
  REM.tools.initMassCalc = function () {
    var root = $('#massCalc');
    if (!root) { return; }

    var SHAPES = {
      rod:   { name: 'Круг / вал',      fields: ['d', 'l'],            vol: function (v) { return Math.PI / 4 * v.d * v.d * v.l; },           f: 'm = π/4 · D² · L · ρ' },
      tube:  { name: 'Труба',           fields: ['d', 'd2', 'l'],      vol: function (v) { return Math.PI / 4 * (v.d * v.d - v.d2 * v.d2) * v.l; }, f: 'm = π/4 · (D² − d²) · L · ρ' },
      hex:   { name: 'Шестигранник',    fields: ['s', 'l'],            vol: function (v) { return Math.sqrt(3) / 2 * v.s * v.s * v.l; },       f: 'm = √3/2 · S² · L · ρ' },
      plate: { name: 'Плита',           fields: ['a', 'b', 't'],       vol: function (v) { return v.a * v.b * v.t; },                          f: 'm = a · b · t · ρ' }
    };
    var FIELDS = {
      d:  { label: 'D, мм',       ph: 'диаметр' },
      d2: { label: 'd, мм',       ph: 'внутренний Ø' },
      s:  { label: 'S, мм',       ph: 'под ключ' },
      a:  { label: 'a, мм',       ph: 'длина' },
      b:  { label: 'b, мм',       ph: 'ширина' },
      t:  { label: 't, мм',       ph: 'толщина' },
      l:  { label: 'L, мм',       ph: 'длина' }
    };

    var state = { shape: 'rod' };

    /* переключатель профиля */
    var shapeRow = $('.mass-shapes', root);
    Object.keys(SHAPES).forEach(function (key) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stand-mode';
      b.textContent = SHAPES[key].name;
      b.setAttribute('data-shape', key);
      if (key === state.shape) { b.classList.add('is-on'); }
      b.addEventListener('click', function () {
        state.shape = key;
        $$('.stand-mode', shapeRow).forEach(function (x) { x.classList.toggle('is-on', x === b); });
        buildFields();
        calc();
      });
      shapeRow.appendChild(b);
    });

    /* поля под текущий профиль */
    var fieldsBox = $('.mass-fields', root);
    function buildFields() {
      fieldsBox.innerHTML = '';
      SHAPES[state.shape].fields.forEach(function (f) {
        var wrap = document.createElement('label');
        wrap.className = 'field';
        wrap.innerHTML = '<span>' + FIELDS[f].label + '</span>' +
          '<input class="inp" type="number" min="0" step="any" inputmode="decimal" ' +
          'data-f="' + f + '" placeholder="' + FIELDS[f].ph + '">';
        fieldsBox.appendChild(wrap);
      });
      $$('input', fieldsBox).forEach(function (inp) {
        inp.addEventListener('input', calc);
      });
    }

    /* марка сплава */
    var alloySel = $('.mass-alloy', root);
    if (alloySel) {
      REM.ALLOYS.forEach(function (a) {
        var o = document.createElement('option');
        o.value = String(a.rho);
        o.textContent = a.name + ' · ' + a.rho + ' кг/м³';
        alloySel.appendChild(o);
      });
      alloySel.addEventListener('change', calc);
    }

    var outM = $('.mass-out-m', root), outV = $('.mass-out-v', root),
        outF = $('.mass-out-f', root), outP = $('.mass-out-p', root);

    function calc() {
      var vals = {};
      $$('input', fieldsBox).forEach(function (i) { vals[i.getAttribute('data-f')] = parseFloat(i.value); });
      var rho = parseFloat(alloySel.value) || 7850;
      var vol = SHAPES[state.shape].vol(vals);
      var ok = isFinite(vol) && vol > 0 &&
        Object.keys(vals).every(function (k) { return isFinite(vals[k]) && vals[k] > 0; });
      if (!ok) {
        outM.textContent = '—'; outV.textContent = 'объём: —';
        outP.textContent = ''; outF.textContent = SHAPES[state.shape].f + ', ρ = ' + rho + ' кг/м³';
        return;
      }
      var mass = vol * rho / 1e9;                 /* мм³ → м³ → кг */
      var perM = (SHAPES[state.shape].fields.indexOf('l') !== -1)
        ? (mass / vals.l * 1000) : NaN;
      outM.textContent = (mass < 1 ? mass.toFixed(4) : mass.toFixed(3)) + ' кг';
      outV.textContent = 'объём: ' + (vol / 1000).toFixed(1) + ' см³';
      outF.textContent = SHAPES[state.shape].f + ', ρ = ' + rho + ' кг/м³';
      outP.textContent = isFinite(perM) && perM > 0
        ? 'погонная масса: ' + perM.toFixed(3) + ' кг/м' : '';
    }

    buildFields();
    calc();

    $('.mass-to-tz', root).addEventListener('click', function () {
      REM.TZ.add('op', 'Расчёт массы заготовки (' + SHAPES[state.shape].name + ')',
        outM.textContent !== '—'
          ? 'Теоретическая масса: ' + outM.textContent + '; ' + outV.textContent + '. Параметры уточню при передаче КД.'
          : 'Параметры заготовки укажу при передаче КД (профиль — ' + SHAPES[state.shape].name + ').');
    });
  };

  /* ============================================================
     2 · ШПАРГАЛКА ГОСТ: РЕЗЬБЫ М6–М48 + ШКАЛА Ra
     ============================================================ */
  REM.tools.initGostSheet = function () {
    var root = $('#gostSheet');
    if (!root) { return; }

    /* таблица резьб */
    var tbody = $('.gost-threads tbody', root);
    REM.THREADS.forEach(function (t) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td class="num">' + t.m + '</td><td class="num">' +
        t.pitch.toFixed(2).replace('.', ',') + '</td><td class="num">' + t.drill.replace('.', ',') + '</td>';
      tr.setAttribute('data-search', (t.m + ' ' + t.pitch + ' ' + t.drill).toLowerCase());
      tbody.appendChild(tr);
    });

    /* шкала Ra */
    var raBox = $('.ra-scale', root);
    REM.RA.forEach(function (r, i) {
      var d = document.createElement('div');
      d.className = 'ra-step';
      d.setAttribute('data-search', (r.ra + ' ' + r.note).toLowerCase());
      var gap = Math.max(1.5, 2.2 * Math.pow(1.35, i));
      d.innerHTML = '<b>Ra ' + r.ra + '</b><span class="ra-vis"><i style="--gap:' + gap.toFixed(1) + 'px"></i></span>' +
        '<small>' + r.note + '</small>';
      raBox.appendChild(d);
    });

    /* быстрый поиск по обеим таблицам */
    var search = $('.gost-search input', root);
    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase().replace(',', '.');
      var qRu = search.value.trim().toLowerCase();
      $$('.gost-threads tbody tr', root).forEach(function (tr) {
        var hit = !q || tr.getAttribute('data-search').indexOf(q) !== -1 ||
          tr.getAttribute('data-search').indexOf(qRu) !== -1;
        tr.style.display = hit ? '' : 'none';
      });
      $$('.ra-step', root).forEach(function (st) {
        var hit = !qRu || st.getAttribute('data-search').indexOf(qRu) !== -1;
        st.classList.toggle('is-dim', !hit);
      });
      var none = $$('.gost-threads tbody tr', root).every(function (tr) { return tr.style.display === 'none'; });
      $('.gost-none', root).hidden = !none;
    });
  };

  /* ============================================================
     3 · КОНФИГУРАТОР ОПРОСНОГО ЛИСТА (оборудование)
     ============================================================ */
  REM.tools.initConfigurator = function () {
    var root = $('#equipConfig');
    if (!root) { return; }

    var model = { cls: '', obj: '', mat: '', size: '', proc: '', time: '', spec: '',
                  power: '380 В, 50 Гц', cool: 'Водяное', ctrl: 'Кнопочное управление',
                  name: '', phone: '', note: '' };

    var steps = $$('.config-pane', root);
    var dots = $$('.config-step', root);
    var idx = 0;

    /* чипы-радио */
    $$('.chips--radio', root).forEach(function (box) {
      var bind = box.getAttribute('data-bind');
      $$('.chip', box).forEach(function (chip) {
        chip.addEventListener('click', function () {
          $$('.chip', box).forEach(function (c) { c.classList.remove('is-on'); });
          chip.classList.add('is-on');
          model[bind] = chip.getAttribute('data-val');
        });
      });
    });
    /* текстовые поля */
    $$('input[data-bind], textarea[data-bind]', root).forEach(function (inp) {
      inp.addEventListener('input', function () { model[inp.getAttribute('data-bind')] = inp.value; });
    });

    function show(n, silent) {
      idx = Math.max(0, Math.min(steps.length - 1, n));
      steps.forEach(function (p, i) { p.classList.toggle('is-on', i === idx); });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-now', i === idx);
        d.classList.toggle('is-done', i < idx);
      });
      if (!silent) { root.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
    $$('.config-nav [data-next]', root).forEach(function (b) {
      b.addEventListener('click', function () { show(idx + 1); refresh(); });
    });
    $$('.config-nav [data-prev]', root).forEach(function (b) {
      b.addEventListener('click', function () { show(idx - 1); refresh(); });
    });
    dots.forEach(function (d) {
      d.addEventListener('click', function () { show(parseInt(d.getAttribute('data-step'), 10) - 1); refresh(); });
    });

    function text() {
      var L = [];
      L.push('ОПРОСНЫЙ ЛИСТ · ' + (model.cls || 'класс установки — уточнить'));
      L.push('Объект: ' + (model.obj || '—') + '; материал: ' + (model.mat || '—') +
        '; габариты/масса: ' + (model.size || '—'));
      L.push('Процесс: ' + (model.proc || '—') + '; цикл/производительность: ' + (model.time || '—'));
      if (model.spec) { L.push('Особые требования: ' + model.spec); }
      L.push('Исполнение: питание ' + model.power + ', охлаждение ' + model.cool.toLowerCase() +
        ', ' + model.ctrl.toLowerCase() + '.');
      if (model.name || model.phone) { L.push('Контакт: ' + (model.name || '—') + ', ' + (model.phone || '—')); }
      if (model.note) { L.push('Комментарий: ' + model.note); }
      L.push('Параметры предварительные — уточняются инженером при подготовке предложения.');
      return L.join('\n');
    }
    function refresh() { $('.config-preview', root).textContent = text(); }

    $('.config-to-tz', root).addEventListener('click', function () {
      REM.TZ.add('equip', 'Опросный лист: ' + (model.cls || 'оборудование по задаче'), text());
    });
    $('.config-copy', root).addEventListener('click', function () {
      refresh();
      REM.copyText(text(), 'Опросный лист скопирован');
    });

    show(0, true); refresh();
  };

  /* ============================================================
     4 · ЧЕК-ЛИСТ ГОТОВНОСТИ КД
     ============================================================ */
  REM.tools.initChecklist = function () {
    var root = $('#kdCheck');
    if (!root) { return; }

    var box = $('.check-list', root);
    REM.KD_CHECK.forEach(function (item) {
      var row = document.createElement('label');
      row.className = 'check-row';
      row.innerHTML =
        '<input type="checkbox" data-id="' + item.id + '">' +
        '<span><span class="c-title">' + item.title + '</span><span class="c-hint">' + item.hint + '</span></span>' +
        '<span class="badge badge--off">нет</span>';
      var cb = row.querySelector('input');
      var badge = row.querySelector('.badge');
      cb.addEventListener('change', function () {
        badge.textContent = cb.checked ? 'готово' : 'нет';
        badge.classList.toggle('badge--ok', cb.checked);
        badge.classList.toggle('badge--off', !cb.checked);
        meter();
      });
      box.appendChild(row);
    });

    function meter() {
      var all = $$('input', box);
      var done = all.filter(function (c) { return c.checked; }).length;
      var pct = Math.round(done / all.length * 100);
      $('.check-meter__fill', root).style.width = pct + '%';
      $('.check-meter__num', root).textContent = done + ' / ' + all.length + ' · ' + pct + '%';
      $('.check-meter__hint', root).textContent =
        pct === 100 ? 'Комплект выглядит полным — можно передавать КД.' :
        'Отметьте имеющиеся позиции: пропуски покажем в ТЗ, чтобы закрыть их до запуска.';
    }
    meter();

    $('.check-to-tz', root).addEventListener('click', function () {
      var have = [], miss = [];
      $$('input', box).forEach(function (c) {
        (c.checked ? have : miss).push(REM.KD_CHECK.filter(function (i) {
          return i.id === c.getAttribute('data-id');
        })[0].title);
      });
      var note = '';
      if (have.length) { note += 'В наличии: ' + have.join('; ') + '.'; }
      if (miss.length) { note += ' Требуется доработка: ' + miss.join('; ') + '.'; }
      if (!note) { note = 'Состав КД уточню при обращении.'; }
      REM.TZ.add('kd', 'Чек-лист готовности КД — ' + have.length + ' из ' + (have.length + miss.length), note);
    });
  };

  /* ============================================================
     5 · ФОРМА ПТО + ПРЕДПРОСМОРТ ФАЙЛОВ ЧЕРТЕЖЕЙ
     ============================================================ */
  var files = [];

  function fmtSize(b) {
    return b < 1024 ? b + ' Б' : b < 1048576 ? (b / 1024).toFixed(1) + ' КБ' : (b / 1048576).toFixed(2) + ' МБ';
  }

  /* STL (бинарный): парсинг треугольников и превью в Three.js */
  function parseSTL(buffer) {
    var dv = new DataView(buffer);
    var tris = Math.min(dv.getUint32(80, true), 2e6);
    if (80 + 4 + tris * 50 > buffer.byteLength) { tris = Math.floor((buffer.byteLength - 84) / 50); }
    var pos = new Float32Array(tris * 9);
    for (var i = 0; i < tris; i++) {
      var off = 84 + i * 50 + 12;
      for (var v = 0; v < 9; v++) { pos[i * 9 + v] = dv.getFloat32(off + v * 4, true); }
    }
    return { tris: tris, pos: pos };
  }

  /* OBJ (текст): вершины + грани */
  function parseOBJ(text) {
    var verts = [], faces = 0, pos = [];
    text.split(/\r?\n/).forEach(function (line) {
      if (line.indexOf('v ') === 0) {
        var p = line.trim().split(/\s+/);
        verts.push([parseFloat(p[1]), parseFloat(p[2]), parseFloat(p[3])]);
      } else if (line.indexOf('f ') === 0) {
        var f = line.trim().split(/\s+/).slice(1).map(function (t) {
          return parseInt(t.split('/')[0], 10) - 1;
        });
        faces++;
        for (var k = 1; k + 1 < f.length; k++) {
          [f[0], f[k], f[k + 1]].forEach(function (ix) {
            var v = verts[ix] || [0, 0, 0];
            pos.push(v[0], v[1], v[2]);
          });
        }
      }
    });
    return { tris: faces, pos: new Float32Array(pos), verts: verts.length };
  }

  /* DXF (текст): подсчёт сущностей + отрезки LINE для мини-превью */
  function parseDXF(text) {
    /* DXF строго чередует строки «код группы — значение»; идём парами */
    var counts = { LINE: 0, CIRCLE: 0, ARC: 0, LWPOLYLINE: 0, TEXT: 0 };
    var lines = text.replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l !== ''; });
    var segs = [], cur = null;
    for (var i = 0; i + 1 < lines.length; i += 2) {
      var code = lines[i], val = lines[i + 1];
      if (code === '0') {
        if (cur && cur.x1 !== undefined && cur.x2 !== undefined) { segs.push(cur); }
        cur = (val === 'LINE') ? {} : null;
        if (counts[val] !== undefined) { counts[val]++; }
      } else if (cur) {
        if (code === '10') { cur.x1 = parseFloat(val); }
        else if (code === '20') { cur.y1 = parseFloat(val); }
        else if (code === '11') { cur.x2 = parseFloat(val); }
        else if (code === '21') { cur.y2 = parseFloat(val); }
      }
    }
    if (cur && cur.x1 !== undefined && cur.x2 !== undefined) { segs.push(cur); }
    return { counts: counts, segs: segs };
  }

  /* снимок 3D-модели в маленький canvas */
  function renderMeshPreview(pos) {
    if (!window.THREE || !pos || !pos.length) { return null; }
    try {
      var W = 160, H = 112;
      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(W, H);
      renderer.setPixelRatio(1);
      var scene = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
      cam.position.set(2.6, 1.9, 3.2);
      cam.lookAt(0, 0, 0);
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      var bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3());
      var size = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) || 1;
      var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: 0x9aa3ae, metalness: 0.55, roughness: 0.4
      }));
      mesh.position.sub(c).multiplyScalar(2.4 / size);
      scene.add(mesh);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x33251b, 0.95));
      var key = new THREE.DirectionalLight(0xffffff, 0.85); key.position.set(3, 5, 2); scene.add(key);
      var rim = new THREE.DirectionalLight(0xd4814a, 0.5); rim.position.set(-4, 1, -3); scene.add(rim);
      renderer.render(scene, cam);
      var url = renderer.domElement.toDataURL('image/png');
      renderer.dispose(); geo.dispose();
      return url;
    } catch (e) { return null; }
  }

  function addFileCard(file) {
    var card = document.createElement('div');
    card.className = 'file-card';
    card.innerHTML =
      '<div class="file-card__view"><span class="fb-badge">' + fmtSize(file.size) + '</span></div>' +
      '<div class="file-card__meta"><span class="file-card__name">' + REM.escapeHtml(file.name) + '</span>' +
      '<span class="file-card__info">' + fmtSize(file.size) + '</span></div>' +
      '<button class="file-card__del" type="button">убрать</button>';
    var view = card.querySelector('.file-card__view');
    var badge = card.querySelector('.fb-badge');
    $('.file-previews').appendChild(card);

    function setBadge(text) { badge.textContent = text; view.appendChild(badge); }

    var ext = (file.name.split('.').pop() || '').toLowerCase();
    var reader = new FileReader();

    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp') {
      reader.onload = function () {
        view.innerHTML = '';
        var img = document.createElement('img');
        img.src = reader.result; img.alt = file.name;
        view.appendChild(img);
      };
      reader.readAsDataURL(file);
    } else if (ext === 'svg') {
      reader.onload = function () {
        view.innerHTML = '';
        var img = document.createElement('img');
        img.src = reader.result; img.alt = file.name;
        view.appendChild(img);
        var info = document.createElement('span');
        info.className = 'fb-badge'; info.style.cssText = 'position:absolute;bottom:4px;left:6px';
        info.textContent = 'SVG · вектор';
        view.appendChild(info);
      };
      reader.readAsDataURL(file);
    } else if (ext === 'stl') {
      reader.onload = function () {
        var r = parseSTL(reader.result);
        var url = renderMeshPreview(r.pos);
        if (url) {
          view.innerHTML = '';
          var img = document.createElement('img'); img.src = url; img.alt = 'STL-превью';
          view.appendChild(img);
          setBadge('STL · ' + r.tris + ' тр.');
        } else { setBadge('STL · ' + r.tris + ' треуг.'); }
      };
      reader.readAsArrayBuffer(file);
    } else if (ext === 'obj') {
      reader.onload = function () {
        var r = parseOBJ(reader.result);
        var url = renderMeshPreview(r.pos);
        if (url) {
          view.innerHTML = '';
          var img = document.createElement('img'); img.src = url; img.alt = 'OBJ-превью';
          view.appendChild(img);
          setBadge('OBJ · ' + r.verts + ' верш.');
        } else { setBadge('OBJ · ' + r.verts + ' вершин'); }
      };
      reader.readAsText(file);
    } else if (ext === 'dxf') {
      reader.onload = function () {
        var r = parseDXF(reader.result);
        var total = r.counts.LINE + r.counts.CIRCLE + r.counts.ARC + r.counts.LWPOLYLINE;
        if (r.segs.length > 1) {
          view.innerHTML = '';
          var cnv = document.createElement('canvas');
          cnv.width = 160; cnv.height = 112;
          var ctx = cnv.getContext('2d');
          var xs = [], ys = [];
          r.segs.forEach(function (s) { xs.push(s.x1, s.x2); ys.push(s.y1, s.y2); });
          var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
          var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
          var w = (maxX - minX) || 1, h = (maxY - minY) || 1;
          var k = Math.min(136 / w, 88 / h);
          ctx.strokeStyle = '#D4D1C8'; ctx.lineWidth = 1;
          r.segs.forEach(function (s) {
            ctx.beginPath();
            ctx.moveTo(80 + (s.x1 - (minX + maxX) / 2) * k, 56 - (s.y1 - (minY + maxY) / 2) * k);
            ctx.lineTo(80 + (s.x2 - (minX + maxX) / 2) * k, 56 - (s.y2 - (minY + maxY) / 2) * k);
            ctx.stroke();
          });
          view.appendChild(cnv);
          setBadge('DXF · ' + r.counts.LINE + ' лин.');
        } else {
          setBadge('DXF · сущностей: ' + total);
        }
      };
      reader.readAsText(file);
    } else if (ext === 'pdf') {
      reader.onload = function () {
        view.innerHTML = '';
        var blob = new Blob([reader.result], { type: 'application/pdf' });
        var fr = document.createElement('iframe');
        fr.src = URL.createObjectURL(blob);
        fr.title = 'PDF-предпросмотр';
        fr.style.cssText = 'width:100%;height:100%;border:0;background:#fff';
        view.appendChild(fr);
        setBadge('PDF · ' + fmtSize(file.size));
      };
      reader.readAsArrayBuffer(file);
    } else {
      setBadge(ext.toUpperCase() || 'файл');
    }

    card.querySelector('.file-card__del').addEventListener('click', function () {
      files = files.filter(function (f) { return f !== file; });
      card.remove();
    });
  }

  REM.tools.initContactForm = function () {
    var form = $('#ptoForm');
    if (!form) { return; }

    var zone = $('.file-zone', form);
    var input = $('.file-input', form);
    if (zone && input) {
      zone.addEventListener('click', function () { input.click(); });
      ['dragover', 'dragenter'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-drag'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) {
          e.preventDefault();
          zone.classList.remove('is-drag');
          if (ev === 'drop') { takeFiles(e.dataTransfer.files); }
        });
      });
      input.addEventListener('change', function () { takeFiles(input.files); });
    }

    function takeFiles(list) {
      Array.prototype.slice.call(list).forEach(function (f) {
        if (files.length >= 8) { REM.toast('Не более 8 файлов — остальные приложите к письму'); return; }
        if (f.size > 25 * 1048576) { REM.toast(f.name + ': больше 25 МБ — предпросмотр недоступен'); }
        files.push(f);
        addFileCard(f);
      });
      input.value = '';
    }

    var summary = $('.form-summary', form);

    function collectText() {
      var d = new FormData(form);
      var L = [];
      L.push('ОБРАЩЕНИЕ В ПТО · ООО «Ремэнергомаш»');
      L.push('От: ' + (d.get('name') || '—') + ' · тел. ' + (d.get('phone') || '—'));
      L.push('Тема: ' + (d.get('topic') || '—'));
      if (d.get('msg')) { L.push('Сообщение: ' + d.get('msg')); }
      if (files.length) {
        L.push('Файлы КД (' + files.length + '): ' + files.map(function (f) {
          return f.name + ' (' + fmtSize(f.size) + ')';
        }).join(', '));
      } else { L.push('Файлы КД: не приложены (предпросмотр локальный, файлы никуда не отправляются)'); }
      var tz = REM.TZ.list();
      if (tz.length) {
        L.push('');
        L.push('СОСТАВ ИЗ СБОРЩИКА ТЗ:');
        tz.forEach(function (it, i) { L.push('  ' + (i + 1) + '. ' + it.title); });
      }
      L.push('');
      L.push('Дата: ' + new Date().toLocaleDateString('ru-RU'));
      return L.join('\n');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = new FormData(form);
      if (!String(d.get('name') || '').trim() || !String(d.get('phone') || '').trim()) {
        REM.toast('Заполните имя и телефон — по ним вернёмся с вопросами по КД');
        return;
      }
      summary.textContent = collectText();
      summary.hidden = false;
      REM.toast('Черновик обращения готов — скачайте или распечатайте бланк ниже');
      summary.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    $('[data-form-download]', form).addEventListener('click', function () {
      REM.download('remenergomash-obrashenie.txt', collectText());
      REM.toast('Сопроводительный лист скачан');
    });
    $('[data-form-print]', form).addEventListener('click', function () {
      var sheet = REM.TZ.buildPrintSheet(REM.TZ.list());
      /* дополним бланк данными формы */
      var d = new FormData(form);
      var blk = document.createElement('div');
      blk.className = 'print-sheet__block';
      blk.innerHTML = '<h3>Обращение</h3><p><b>Заявитель:</b> ' + REM.escapeHtml(d.get('name') || '—') +
        ' · тел. ' + REM.escapeHtml(d.get('phone') || '—') + '</p>' +
        '<p><b>Тема:</b> ' + REM.escapeHtml(d.get('topic') || '—') + '</p>' +
        (d.get('msg') ? '<p><b>Сообщение:</b> ' + REM.escapeHtml(d.get('msg')) + '</p>' : '') +
        (files.length ? '<p><b>Файлы КД:</b> ' + REM.escapeHtml(files.map(function (f) { return f.name; }).join(', ')) + '</p>' : '');
      sheet.insertBefore(blk, sheet.querySelector('.print-sheet__sign'));
      document.querySelectorAll('.print-sheet').forEach(function (el) { el.remove(); });
      document.body.appendChild(sheet);
      window.print();
    });
    $('[data-form-tz]', form).addEventListener('click', function () {
      var d = new FormData(form);
      if (!String(d.get('name') || '').trim()) { REM.toast('Сначала укажите имя в форме'); return; }
      REM.TZ.add('appeal', 'Обращение в ПТО: ' + d.get('name'),
        'Тема: ' + (d.get('topic') || '—') + (d.get('msg') ? ' · ' + d.get('msg') : ''));
    });
  };

  /* ============================================================
     6 · ОКНО «ПЕРЕДАТЬ КД» (на всех страницах)
     ============================================================ */
  REM.tools.initKdModal = function () {
    var modal = $('#kdModal');
    if (!modal) { return; }

    /* форматы файлов — чипы с чекбоксами */
    var box = $('.kd-formats', modal);
    REM.KD_FORMATS.forEach(function (fmt) {
      var wrap = document.createElement('label');
      wrap.className = 'chip';
      wrap.innerHTML = '<input type="checkbox" value="' + fmt + '"><span class="chip__dot"></span>' + fmt;
      var cb = wrap.querySelector('input');
      cb.addEventListener('change', function () { wrap.classList.toggle('is-on', cb.checked); });
      box.appendChild(wrap);
    });

    modal.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = modal.querySelector('[name="kd-name"]').value.trim();
      var phone = modal.querySelector('[name="kd-phone"]').value.trim();
      if (!name || !phone) { REM.toast('Укажите имя и телефон для связи по документации'); return; }
      var fmts = $$('input:checked', box).map(function (c) { return c.value; });
      var note = 'Контакт: ' + name + ', ' + phone + '. Форматы: ' +
        (fmts.length ? fmts.join(', ') : 'уточню при связи') + '.';
      var msg = modal.querySelector('[name="kd-msg"]').value.trim();
      if (msg) { note += ' ' + msg; }
      REM.TZ.add('kd', 'Передача КД — ' + name, note);
      REM.closeModal(modal);
      modal.querySelector('form').reset();
      $$('.chip', box).forEach(function (c) { c.classList.remove('is-on'); });
      setTimeout(function () { REM.tzDrawer.open(); }, 350);
    });
  };

  /* ---------- запуск всех активных на странице модулей ---------- */
  REM.tools.initAll = function () {
    REM.tools.initMassCalc();
    REM.tools.initGostSheet();
    REM.tools.initConfigurator();
    REM.tools.initChecklist();
    REM.tools.initContactForm();
    REM.tools.initKdModal();
    REM.tools.initCatalogButtons();
    REM.tools.initSpecToggles();
  };

  /* раскрывающиеся спецификации операций каталога */
  REM.tools.initSpecToggles = function () {
    $$('.op-spec__btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var open = btn.closest('.op-spec').classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  };

  /* ============================================================
     7 · КНОПКИ «ДОБАВИТЬ В ТЗ» В КАТАЛОГАХ И ВКЛАДКАХ
     ============================================================ */
  REM.tools.initCatalogButtons = function () {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-add-op],[data-add-equip]') : null;
      if (!btn) { return; }
      var equip = btn.hasAttribute('data-add-equip');
      var id = btn.getAttribute(equip ? 'data-add-equip' : 'data-add-op');
      var title = REM.OPS[id] || id;
      REM.TZ.add(equip ? 'equip' : 'op', title,
        equip ? 'Класс оборудования из раздела «Оборудование ТВЧ и УЗ». Параметры — по опросному листу.'
              : 'Операция из каталога механообработки. Маршрут, материал и точность — по КД заказчика.');
    });
  };

})();
