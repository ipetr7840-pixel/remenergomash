(function () {
  'use strict';
  var D = window.REM_DATA;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function fmt(n, d) { return n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 }); }
  function download(filename, text) {
    var blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  window.REM_TOOLS = { download: download };

  function initSearch() {
    var scrim = $('#search-scrim'), input = $('#search-input'), results = $('#search-results'), openBtn = $('#search-open');
    if (!scrim || !input || !results) return;
    var sel = 0, current = [];
    function open() { scrim.hidden = false; input.value = ''; render(''); setTimeout(function () { input.focus(); }, 30); }
    function close() { scrim.hidden = true; if (openBtn) openBtn.focus(); }
    function render(q) {
      q = q.trim().toLowerCase();
      current = D.search.filter(function (it) {
        if (!q) return true;
        return (it.title + ' ' + it.keywords + ' ' + it.type).toLowerCase().indexOf(q) > -1;
      }).slice(0, 12);
      sel = 0;
      if (!current.length) { results.innerHTML = '<li class="search-empty">Ничего не найдено. Попробуйте «шлифовка», «ТВЧ», «масса», «резьба», «Ra», «чек-лист».</li>'; return; }
      results.innerHTML = current.map(function (it, i) {
        return '<li class="' + (i === sel ? 'is-sel' : '') + '" data-i="' + i + '"><a href="' + it.href + '"><span>' + esc(it.title) + '</span><span class="sr-type">' + esc(it.type) + '</span></a></li>';
      }).join('');
    }
    function go(it) {
      if (!it) return;
      if (it.href === '#open-kd') { close(); document.dispatchEvent(new CustomEvent('rem:open-kd')); return; }
      location.href = it.href;
    }
    if (openBtn) openBtn.addEventListener('click', open);
    input.addEventListener('input', function () { render(input.value); });
    scrim.addEventListener('click', function (e) { if (e.target === scrim) close(); });
    results.addEventListener('click', function (e) {
      var li = e.target.closest('li[data-i]');
      if (li && current[Number(li.getAttribute('data-i'))] && current[Number(li.getAttribute('data-i'))].href === '#open-kd') { e.preventDefault(); go(current[Number(li.getAttribute('data-i'))]); }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л')) { e.preventDefault(); scrim.hidden ? open() : close(); return; }
      if (scrim.hidden) return;
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!current.length) return;
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + current.length) % current.length;
        $$('#search-results li').forEach(function (li, i) { li.classList.toggle('is-sel', i === sel); });
        var el = $('#search-results li.is-sel'); if (el) el.scrollIntoView({ block: 'nearest' });
      }
      if (e.key === 'Enter') { e.preventDefault(); go(current[sel]); }
    });
  }

  function initOpsCatalog() {
    var cards = $$('.op-card');
    if (!cards.length) return;
    var chips = $$('[data-filter]'), countEl = $('#ops-count');
    function applyFilter(f) {
      var shown = 0;
      cards.forEach(function (c) { var on = f === 'all' || c.getAttribute('data-cat') === f; c.hidden = !on; if (on) shown++; });
      chips.forEach(function (ch) { var on = ch.getAttribute('data-filter') === f; ch.classList.toggle('is-on', on); ch.setAttribute('aria-pressed', String(on)); });
      if (countEl) countEl.textContent = 'Операций: ' + shown + ' из ' + cards.length;
    }
    chips.forEach(function (ch) { ch.addEventListener('click', function () { applyFilter(ch.getAttribute('data-filter')); }); });
    applyFilter('all');
    cards.forEach(function (card) {
      var trigger = $('.acc-trigger', card), panel = $('.acc-panel', card), label = $('.acc-label', trigger);
      function setOpen(open) {
        panel.classList.toggle('is-open', open);
        trigger.setAttribute('aria-expanded', String(open));
        label.textContent = open ? 'Свернуть' : 'Спецификация';
      }
      trigger.addEventListener('click', function () { setOpen(trigger.getAttribute('aria-expanded') !== 'true'); });
      card._setOpen = setOpen;
    });
    var links = $$('[data-op-link]');
    function mark(id) { links.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('data-op-link') === id); }); }
    function targetOf(id) { return document.getElementById(id === 'calculator' || id === 'gost' ? id : 'op-' + id); }
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('data-op-link'), target = targetOf(id);
        if (!target) return;
        e.preventDefault();
        if (target.classList.contains('op-card')) { if (target.hidden) applyFilter('all'); if (target._setOpen) target._setOpen(true); }
        mark(id);
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + target.id);
      });
    });
    if ('IntersectionObserver' in window) {
      var spy = new IntersectionObserver(function (en) {
        en.forEach(function (x) { if (x.isIntersecting) mark(x.target.classList.contains('op-card') ? x.target.getAttribute('data-op') : x.target.id); });
      }, { rootMargin: '-30% 0px -60% 0px' });
      cards.forEach(function (c) { spy.observe(c); });
      ['calculator', 'gost'].forEach(function (id) { var el = document.getElementById(id); if (el) spy.observe(el); });
    }
    if (location.hash) {
      var t = document.getElementById(location.hash.slice(1));
      if (t && t.classList.contains('op-card') && t._setOpen) { t._setOpen(true); setTimeout(function () { t.scrollIntoView(); }, 60); }
    }
  }

  function initCalc() {
    var form = $('#calc-form');
    if (!form) return;
    var shape = 'round';
    var alloySel = $('#c-alloy');
    alloySel.innerHTML = D.alloys.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + ' · ' + fmt(a.density, 2) + ' г/см³</option>'; }).join('');
    var shapeBtns = $$('[data-shape]');
    function setShape(s) {
      shape = s;
      shapeBtns.forEach(function (b) { var on = b.getAttribute('data-shape') === s; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      $$('[data-shape-fields]').forEach(function (f) { f.hidden = f.getAttribute('data-shape-fields') !== s; });
      compute();
    }
    shapeBtns.forEach(function (b) { b.addEventListener('click', function () { setShape(b.getAttribute('data-shape')); }); });
    function val(id) { return num($(id).value); }
    function compute() {
      var err = $('#calc-error'), out = $('#calc-result'), addBtn = $('#calc-add');
      var alloy = D.alloys.filter(function (a) { return a.id === alloySel.value; })[0] || D.alloys[0];
      var qty = Math.max(1, Math.round(val('#c-qty') || 1));
      var vmm = NaN, desc = '';
      err.textContent = '';
      if (shape === 'round') { var d = val('#c-round-d'), l = val('#c-round-l'); if (d > 0 && l > 0) { vmm = Math.PI / 4 * d * d * l; desc = 'Круг Ø' + fmt(d, 1) + '×' + fmt(l, 1) + ' мм'; } }
      if (shape === 'tube') {
        var Dd = val('#c-tube-D'), t = val('#c-tube-t'), l2 = val('#c-tube-l');
        if (Dd > 0 && t > 0 && l2 > 0 && t < Dd / 2) { var di = Dd - 2 * t; vmm = Math.PI / 4 * (Dd * Dd - di * di) * l2; desc = 'Труба Ø' + fmt(Dd, 1) + '×' + fmt(t, 1) + '×' + fmt(l2, 1) + ' мм'; }
        else if (t >= Dd / 2 && Dd > 0) err.textContent = 'Стенка должна быть меньше половины наружного диаметра.';
      }
      if (shape === 'hex') { var s = val('#c-hex-s'), l3 = val('#c-hex-l'); if (s > 0 && l3 > 0) { vmm = (Math.sqrt(3) / 2) * s * s * l3; desc = 'Шестигранник S' + fmt(s, 1) + '×' + fmt(l3, 1) + ' мм'; } }
      if (shape === 'plate') { var a = val('#c-plate-a'), b = val('#c-plate-b'), h = val('#c-plate-h'); if (a > 0 && b > 0 && h > 0) { vmm = a * b * h; desc = 'Плита ' + fmt(a, 1) + '×' + fmt(b, 1) + '×' + fmt(h, 1) + ' мм'; } }
      if (isNaN(vmm)) {
        if (!err.textContent) err.textContent = 'Введите положительные размеры в миллиметрах.';
        out.innerHTML = '<p class="tz-empty">Заполните размеры — масса появится здесь.</p>';
        addBtn.disabled = true; return null;
      }
      var vcm = vmm / 1000, mass = vcm * alloy.density / 1000, total = mass * qty;
      out.innerHTML =
        '<div class="cr-row"><span class="cr-k">Заготовка</span><span class="cr-v">' + esc(desc) + '</span></div>' +
        '<div class="cr-row"><span class="cr-k">Материал</span><span class="cr-v">' + esc(alloy.name) + '</span></div>' +
        '<div class="cr-row"><span class="cr-k">Объём</span><span class="cr-v">' + fmt(vcm, 1) + ' см³</span></div>' +
        '<div class="cr-row"><span class="cr-k">Масса, 1 шт.</span><span class="cr-v cr-big">' + fmt(mass, 3) + ' кг</span></div>' +
        '<div class="cr-row"><span class="cr-k">Всего, ' + qty + ' шт.</span><span class="cr-v">' + fmt(total, 3) + ' кг</span></div>';
      addBtn.disabled = false;
      return { desc: desc, alloy: alloy.name, mass: mass, total: total, qty: qty };
    }
    form.addEventListener('input', compute);
    form.addEventListener('change', compute);
    $('#calc-reset').addEventListener('click', function () {
      form.reset(); setShape('round');
      $('#c-round-d').value = 40; $('#c-round-l').value = 200; $('#c-qty').value = 1;
      compute();
    });
    $('#calc-add').addEventListener('click', function () {
      var r = compute(); if (!r) return;
      window.REM_TZ.add({
        id: 'blank-' + Date.now(), kind: 'blank', title: r.desc,
        meta: r.alloy + ' · ' + fmt(r.mass, 3) + ' кг/шт · ' + r.qty + ' шт · ' + fmt(r.total, 3) + ' кг',
        page: 'machining',
        data: { dims: r.desc, material: r.alloy, mass: r.mass, qty: r.qty, total: r.total }
      });
    });
    setShape('round');
  }

  function initConfigurator() {
    var form = $('#cfg-form');
    if (!form) return;
    var step = 1;
    var dirSel = $('#cfg-direction'), famSel = $('#cfg-family'), procSel = $('#cfg-process'), matSel = $('#cfg-material');
    matSel.innerHTML = '<option value="">Не выбран</option>' + D.alloys.map(function (a) { return '<option>' + esc(a.name) + '</option>'; }).join('') + '<option>Другой, по КД</option>';
    function fillDir() {
      var d = D.equipment[dirSel.value];
      famSel.innerHTML = d.families.map(function (f) { return '<option>' + esc(f) + '</option>'; }).join('');
      procSel.innerHTML = d.processes.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('');
      $('#cfg-req-label').textContent = d.reqLabel;
    }
    dirSel.addEventListener('change', fillDir);
    fillDir();
    function buildSheet() {
      var d = D.equipment[dirSel.value];
      return ['ОПРОСНЫЙ ЛИСТ · ' + d.name.toUpperCase(), 'Серия / исполнение: ' + famSel.value, 'Технологическая задача: ' + procSel.value,
        'Материал детали: ' + (matSel.value || 'не выбран'), 'Серийность: ' + $('#cfg-series').value,
        'Габарит детали / рабочей зоны: ' + ($('#cfg-size').value.trim() || 'не указан'),
        d.reqLabel + ': ' + ($('#cfg-req').value.trim() || 'по КД / ТЗ'),
        'Описание задачи: ' + ($('#cfg-task').value.trim() || '—'), '',
        'Параметры согласуются с ПТО. Лист сформирован на сайте, файлы не отправлялись.'].join('\r\n');
    }
    function showStep(n) {
      step = n;
      $$('.cfg-step').forEach(function (s) { s.hidden = Number(s.getAttribute('data-step')) !== n; });
      $$('[data-cfg-dot]').forEach(function (d) { d.classList.toggle('is-on', Number(d.getAttribute('data-cfg-dot')) <= n); });
      $('#cfg-step-label').textContent = 'Шаг ' + n + ' из 3';
      $('#cfg-back').disabled = n === 1;
      $('#cfg-next').hidden = n === 3;
      if (n === 3) $('#cfg-prev').textContent = buildSheet();
    }
    $('#cfg-next').addEventListener('click', function () {
      if (step === 2 && !$('#cfg-task').value.trim()) { $('#cfg-error').textContent = 'Опишите задачу — это нужно для опросного листа.'; $('#cfg-task').focus(); return; }
      $('#cfg-error').textContent = '';
      showStep(Math.min(3, step + 1));
    });
    $('#cfg-back').addEventListener('click', function () { showStep(Math.max(1, step - 1)); });
    $('#cfg-download').addEventListener('click', function () { download('oprosnyi-list-' + dirSel.value + '.txt', buildSheet()); });
    $('#cfg-add').addEventListener('click', function () {
      window.REM_TZ.add({ id: 'cfg-' + dirSel.value + '-' + Date.now(), kind: 'eq', title: 'Опросный лист: ' + famSel.value, meta: procSel.value + ' · ' + (matSel.value || 'материал не выбран'), page: 'equipment' });
    });
    $$('[data-cfg-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        dirSel.value = b.getAttribute('data-cfg-preset'); fillDir();
        var fam = b.getAttribute('data-family');
        if (fam) famSel.value = fam;
        showStep(1);
        $('#configurator').scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#configurator');
      });
    });
    showStep(1);
  }

  function initChecklist() {
    var form = $('#chk-form');
    if (!form) return;
    var KEY = 'rem-checklist-v1', saved = [];
    try { saved = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) {}
    var boxes = $$('input[name="chk"]', form);
    boxes.forEach(function (b) { b.checked = saved.indexOf(b.value) > -1; });
    function update() {
      var done = boxes.filter(function (b) { return b.checked; });
      try { localStorage.setItem(KEY, JSON.stringify(done.map(function (b) { return b.value; }))); } catch (e) {}
      $('#chk-count').textContent = done.length + ' / ' + boxes.length;
      $('#chk-bar').style.width = (done.length / boxes.length * 100) + '%';
      $('#chk-status').textContent = done.length === boxes.length ? 'Комплект готов к отправке в ПТО.' : 'Не хватает пунктов: ' + (boxes.length - done.length) + '. Отметьте подготовленное.';
      $('#chk-add').disabled = done.length === 0;
    }
    form.addEventListener('change', update);
    $('#chk-reset').addEventListener('click', function () { boxes.forEach(function (b) { b.checked = false; }); update(); });
    $('#chk-add').addEventListener('click', function () {
      var done = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      window.REM_TZ.remove('checklist');
      window.REM_TZ.add({ id: 'checklist', kind: 'note', title: 'Чек-лист готовности КД: ' + done.length + ' из ' + boxes.length, meta: done.join('; '), page: 'quality' });
    });
    update();
  }

  function initEqTabs() {
    var tabs = $$('[data-eq-tab]');
    if (!tabs.length) return;
    function select(tab) {
      tabs.forEach(function (t) { var on = t === tab; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      $$('[data-eq-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-eq-panel') !== tab.getAttribute('data-eq-tab'); });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); select(next); next.focus(); }
      });
    });
  }

  /* ---------- шпаргалка ГОСТ ---------- */
  function initGost() {
    var table = $('#gost-table');
    if (!table) return;
    var tab = 'threads', q = '';
    var tabs = $$('[data-gost-tab]'), input = $('#gost-q'), countEl = $('#gost-count'), noteEl = $('#gost-note');
    function norm(s) { return String(s).toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' ').trim(); }
    function pitch(v) { return String(v).replace('.', ','); }
    function match(hay) { return !q || norm(hay).indexOf(q) > -1; }
    function render() {
      var rows = '', head = '', shown = 0, total = 0;
      if (tab === 'threads') {
        head = '<thead><tr><th>Резьба</th><th>Крупный шаг, мм</th><th>Мелкие шаги, мм</th><th>Сверло под крупный шаг, мм</th><th>Сверло под мелкий шаг (макс.), мм</th></tr></thead>';
        D.threads.forEach(function (t) {
          total++;
          var hay = 'м' + t.d + ' m' + t.d + ' резьба метрическая ' + pitch(t.coarse) + ' ' + t.fine.map(pitch).join(' ') + ' ' + pitch(t.drill) + ' ' + pitch(t.drillFine) + ' сверло';
          if (!match(hay)) return;
          shown++;
          rows += '<tr><th scope="row">М' + t.d + '</th><td class="num">' + pitch(t.coarse) + '</td><td class="num">' + t.fine.map(pitch).join(' · ') + '</td><td class="num">' + pitch(t.drill) + '</td><td class="num">' + pitch(t.drillFine) + '</td></tr>';
        });
        noteEl.textContent = 'Шаги — по ГОСТ 8724-2002. Диаметр сверла под резьбу приведён справочно как номинальный диаметр минус шаг (для вязких материалов уточняется по техпроцессу). Обозначение резьбы на чертеже — по ГОСТ 2.311-68.';
      } else {
        head = '<thead><tr><th>Ra, мкм</th><th>Типовая обработка</th><th>Типовое применение</th></tr></thead>';
        D.roughness.forEach(function (r) {
          total++;
          var hay = 'ra ' + pitch(r.ra) + ' шероховатость ' + r.method + ' ' + r.use;
          if (!match(hay)) return;
          shown++;
          rows += '<tr><th scope="row">Ra ' + pitch(r.ra) + '</th><td>' + esc(r.method) + '</td><td class="note">' + esc(r.use) + '</td></tr>';
        });
        noteEl.textContent = 'Ряд параметров Ra — по ГОСТ 2789-73; обозначение шероховатости на чертеже — по ГОСТ 2.309-73. Применение приведено как ориентир: требование назначает конструктор в КД.';
      }
      table.innerHTML = head + '<tbody>' + (rows || '<tr><td colspan="5" class="gost-empty">По запросу ничего не найдено. Измените формулировку или очистите поле поиска.</td></tr>') + '</tbody>';
      countEl.textContent = 'Показано строк: ' + shown + ' из ' + total;
    }
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        tab = b.getAttribute('data-gost-tab');
        tabs.forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
        render();
      });
    });
    input.addEventListener('input', function () { q = norm(input.value); render(); });
    render();
  }

  initSearch();
  initOpsCatalog();
  initCalc();
  initConfigurator();
  initChecklist();
  initEqTabs();
  initGost();
})();