/* Интерфейс: навигация, reveal, чейн, конструктор, оборудование,
   формы ПТО + сопроводительный лист, лоадер Three.js и контролы сцены. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtSize(b) { if (b < 1024) return b + ' Б'; if (b < 1048576) return (b / 1024).toFixed(1).replace('.', ',') + ' КБ'; return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ'; }

  var state = { included: new Map(), routeSpec: null };
  var DIR_LABEL = { mech: 'Механообработка по чертежам заказчика', tvch: 'Оборудование ТВЧ', eterm: 'Электротермическое оборудование', uz: 'Ультразвуковое оборудование', hf: 'Высокочастотное оборудование', other: 'Другое' };
  var OP_NAMES = { turning: 'Токарная и фрезерная обработка', gear: 'Зуборезные и шлицевые операции', heat: 'Закалка ТВЧ и термообработка', grinding: 'Круглая и плоская шлифовка' };
  var OP_ORDER = ['turning', 'gear', 'heat', 'grinding'];
  var FILE_RULES = { ext: ['pdf', 'step', 'stp', 'dxf', 'dwg', 'cdw', 'zip'], maxFiles: 10, maxBytes: 50 * 1048576 };

  /* ---------- шапка / меню / якоря / spy ---------- */
  var topbar = $('#topbar'), burger = $('#burger'), nav = $('#primary-nav');
  function closeMenu() { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', function () {
    var open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open); burger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-scroll]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1), t = document.getElementById(id);
    if (!t) return;
    e.preventDefault(); closeMenu();
    t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#' + id);
  });
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (!x.isIntersecting) return;
        var id = x.target.getAttribute('data-section');
        $$('.nav-link').forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('data-spy') === id); });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    $$('[data-section]').forEach(function (s) { spy.observe(s); });
    var rev = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); rev.unobserve(x.target); } });
    }, { threshold: 0.1 });
    $$('[data-reveal]').forEach(function (el) { rev.observe(el); });
  } else { $$('[data-reveal]').forEach(function (el) { el.classList.add('in'); }); }
  $('#to-top').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); });

  /* ---------- прогресс чейна ---------- */
  var chain = $('#chain'), chainWrap = $('#chain-wrap');
  function chainProgress() {
    if (!chain || !chainWrap) return;
    var r = chainWrap.getBoundingClientRect(), vh = window.innerHeight;
    var p = Math.max(0, Math.min(1, (vh * 0.82 - r.top) / (r.height + vh * 0.25)));
    chain.style.setProperty('--p', p.toFixed(3));
    var nodes = $$('.chain-node', chain);
    nodes.forEach(function (n, i) { n.classList.toggle('is-passed', p >= i / (nodes.length - 1) - 0.02); });
  }
  var tick = false;
  window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; chainProgress(); }); } }, { passive: true });
  window.addEventListener('resize', chainProgress);
  chainProgress();

  /* ---------- конструктор маршрута ---------- */
  var rform = $('#route-form');
  function currentSpec() {
    return {
      material: $('#rb-material').value,
      series: $('#rb-series').value,
      ops: OP_ORDER.filter(function (k) { var c = $('input[name="ops"][value="' + k + '"]', rform); return c && c.checked; })
    };
  }
  function renderSpec() {
    var s = currentSpec(), box = $('#rb-result'), send = $('#rb-send');
    if (!s.ops.length) { box.innerHTML = '<p class="spec-empty">Отметьте хотя бы одну операцию — здесь появится последовательность для заявки.</p>'; send.disabled = true; return; }
    send.disabled = false;
    box.innerHTML = '<table><tbody>' +
      '<tr><th>Материал</th><td>' + (s.material ? esc(s.material) : 'Не выбран') + '</td></tr>' +
      '<tr><th>Операции</th><td><ol class="spec-ops">' + s.ops.map(function (k) { return '<li>' + OP_NAMES[k] + '</li>'; }).join('') + '</ol></td></tr>' +
      '<tr><th>Серийность</th><td>' + esc(s.series) + '</td></tr>' +
      '</tbody></table><p class="spec-note">Последовательность условная. Окончательный маршрут согласует ПТО по чертежу.</p>';
  }
  rform.addEventListener('change', renderSpec);
  rform.addEventListener('reset', function () { setTimeout(renderSpec, 0); });
  $('#rb-send').addEventListener('click', function () {
    state.routeSpec = currentSpec();
    openModal({ dir: 'mech' });
  });
  renderSpec();

  /* ---------- оборудование: включить в заявку ---------- */
  function syncInclude() {
    $$('.js-include').forEach(function (b) {
      var on = state.included.has(b.getAttribute('data-item'));
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? 'Убрать из заявки' : 'Включить в заявку';
    });
  }
  $$('.js-include').forEach(function (b) {
    b.addEventListener('click', function () {
      var id = b.getAttribute('data-item');
      if (state.included.has(id)) state.included.delete(id);
      else state.included.set(id, { title: b.getAttribute('data-title'), dir: b.getAttribute('data-direction') });
      syncInclude(); renderAllExtras();
    });
  });

  /* ---------- реквизиты ---------- */
  $('#copy-req').addEventListener('click', function () {
    var st = $('#copy-status'), text = $('#req-text').textContent.trim();
    function ok() { st.classList.remove('is-error'); st.textContent = 'Реквизиты скопированы.'; setTimeout(function () { st.textContent = ''; }, 4000); }
    function bad() { st.classList.add('is-error'); st.textContent = 'Не удалось скопировать автоматически — выделите текст вручную.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, bad); else bad();
  });

  /* ---------- формы ПТО ---------- */
  function renderExtrasHTML() {
    var rows = [];
    state.included.forEach(function (v, id) {
      rows.push('<li><span>' + esc(v.title) + '</span><button type="button" class="link-btn" data-remove-item="' + id + '">Убрать</button></li>');
    });
    if (state.routeSpec && state.routeSpec.ops.length) {
      rows.push('<li><span>Маршрут: ' + esc(state.routeSpec.ops.map(function (k) { return OP_NAMES[k]; }).join(', ')) + '</span><button type="button" class="link-btn" data-remove-spec="1">Убрать</button></li>');
    }
    if (!rows.length) return '';
    return '<div class="extras"><h4>Добавлено в заявку</h4><ul>' + rows.join('') + '</ul></div>';
  }
  var formInstances = [];
  function renderAllExtras() { formInstances.forEach(function (f) { f.refreshExtras(); }); }

  function buildForm(root, prefix, submitLabel, onClose) {
    var p = prefix;
    root.innerHTML =
      '<form id="' + p + '-form" novalidate>' +
      '<div id="' + p + '-extras"></div>' +
      '<label class="field"><span>Направление обращения</span><select id="' + p + '-direction">' +
      '<option value="">Выберите направление</option>' + Object.keys(DIR_LABEL).map(function (k) { return '<option value="' + k + '">' + DIR_LABEL[k] + '</option>'; }).join('') +
      '</select><p class="error" id="' + p + '-e-direction"></p></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>Контактное лицо *</span><input type="text" id="' + p + '-name" autocomplete="name"><p class="error" id="' + p + '-e-name"></p></label>' +
      '<label class="field"><span>Организация</span><input type="text" id="' + p + '-org" autocomplete="organization"></label>' +
      '</div>' +
      '<label class="field"><span>Телефон или почта *</span><input type="text" id="' + p + '-contact" autocomplete="tel"><p class="error" id="' + p + '-e-contact"></p></label>' +
      '<label class="field"><span>Описание задачи *</span><textarea id="' + p + '-task" rows="3" placeholder="Деталь или оборудование, материал по КД, количество, срок."></textarea><p class="error" id="' + p + '-e-task"></p></label>' +
      '<div class="dropzone" id="' + p + '-drop" role="button" tabindex="0">' +
      '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 14V3M6.5 7.5L11 3l4.5 4.5" fill="none" stroke="#1D5C96" stroke-width="1.5"/><path d="M3 15v3h16v-3" fill="none" stroke="#1D5C96" stroke-width="1.5"/></svg>' +
      '<div class="dz-t">Выберите файлы КД или перетащите сюда</div>' +
      '<div class="dz-s">PDF · STEP · STP · DXF · DWG · CDW · ZIP — до 10 файлов, каждый ≤ 50 МБ</div></div>' +
      '<input type="file" id="' + p + '-file" hidden multiple accept=".pdf,.step,.stp,.dxf,.dwg,.cdw,.zip">' +
      '<p class="error" id="' + p + '-e-files"></p><ul class="file-list" id="' + p + '-list"></ul>' +
      '<div class="warnbox"><span class="wi">!</span><div>Не прикрепляйте материалы с грифом секретности. Через сайт принимается только открытая часть КД.</div></div>' +
      '<label class="safecheck"><input type="checkbox" id="' + p + '-safe"><span>Подтверждаю: передаваемые материалы не содержат сведений с грифом секретности</span></label>' +
      '<p class="error" id="' + p + '-e-safe"></p>' +
      '<div class="f-foot"><div class="note">Файлы остаются на вашем устройстве.<br>Лист формируется локально.</div>' +
      '<button class="btn btn-primary" type="submit" id="' + p + '-submit">' + submitLabel + '</button></div>' +
      '<p class="status" id="' + p + '-status" role="status"></p>' +
      '</form>' +
      '<div class="success" id="' + p + '-success" hidden>' +
      '<div class="ok-ic"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M2.5 8.5L6 12L13.5 4" fill="none" stroke="#2E7D4F" stroke-width="1.8"/></svg></div>' +
      '<div class="req" id="' + p + '-req"></div><h4>Сопроводительный лист сформирован</h4>' +
      '<p>Лист сохранён на вашем устройстве. Передайте его вместе с файлами в ПТО способом, который согласуете по телефону. Файлы на сервер не отправлялись.</p>' +
      '<div class="sum" id="' + p + '-sum"></div>' +
      '<details class="sheet-preview"><summary>Показать содержимое листа</summary><pre id="' + p + '-sheet"></pre></details>' +
      '<div class="acts"><button class="btn btn-primary" type="button" id="' + p + '-dl">Скачать лист ещё раз</button>' +
      '<button class="btn btn-ghost" type="button" id="' + p + '-copy">Копировать текст</button>' +
      '<button class="btn btn-ghost" type="button" id="' + p + '-again">Новая заявка</button>' +
      (onClose ? '<button class="btn btn-ghost" type="button" id="' + p + '-done">Закрыть</button>' : '') +
      '</div><p class="status" id="' + p + '-status2"></p></div>';

    var form = $('#' + p + '-form', root), success = $('#' + p + '-success', root);
    var dir = $('#' + p + '-direction', root), name = $('#' + p + '-name', root), org = $('#' + p + '-org', root),
      contact = $('#' + p + '-contact', root), task = $('#' + p + '-task', root), safe = $('#' + p + '-safe', root);
    var drop = $('#' + p + '-drop', root), input = $('#' + p + '-file', root), list = $('#' + p + '-list', root);
    var files = [], seq = 0, lastSheet = '', lastNo = '';

    function setErr(field, msg) { var e = $('#' + p + '-e-' + field, root); if (e) e.textContent = msg || ''; var el = $('#' + p + '-' + field, root); if (el) { if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); } }
    function extOf(n) { var i = n.lastIndexOf('.'); return i > -1 ? n.slice(i + 1).toLowerCase() : ''; }
    function validateFile(f) {
      var e = extOf(f.name);
      if (FILE_RULES.ext.indexOf(e) < 0) return 'Формат не поддерживается.';
      if (f.size === 0) return 'Файл пустой.';
      if (f.size > FILE_RULES.maxBytes) return 'Файл больше 50 МБ.';
      return null;
    }
    function renderFiles() {
      list.innerHTML = files.map(function (f) {
        return '<li class="file-item' + (f.error ? ' is-bad' : '') + '" data-file="' + f.id + '">' +
          '<span class="file-name">' + esc(f.name) + '</span>' +
          '<span class="file-meta">' + (f.ext ? esc(f.ext.toUpperCase()) : '—') + ' · ' + fmtSize(f.size) + '</span>' +
          '<span class="file-state">' + esc(f.error || 'Проверка пройдена: формат и размер допустимы.') + '</span>' +
          '<button type="button" class="btn btn-ghost" data-remove-file="' + f.id + '">Удалить</button></li>';
      }).join('');
    }
    function addFiles(fl) {
      var msgs = [];
      Array.prototype.forEach.call(fl, function (f) {
        if (files.some(function (x) { return x.name === f.name && x.size === f.size; })) { msgs.push('«' + f.name + '» уже в списке.'); return; }
        var err = validateFile(f);
        if (!err && files.filter(function (x) { return !x.error; }).length >= FILE_RULES.maxFiles) { msgs.push('Лимит 10 файлов: «' + f.name + '» не добавлен.'); return; }
        files.push({ id: ++seq, name: f.name, ext: extOf(f.name), size: f.size, error: err });
      });
      $('#' + p + '-e-files', root).textContent = msgs.join(' ');
      renderFiles();
    }
    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    input.addEventListener('change', function () { addFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('is-over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-remove-file]'); if (!b) return;
      files = files.filter(function (f) { return f.id !== Number(b.getAttribute('data-remove-file')); });
      renderFiles();
    });
    root.addEventListener('click', function (e) {
      var it = e.target.closest('[data-remove-item]');
      if (it) { state.included.delete(it.getAttribute('data-remove-item')); syncInclude(); renderAllExtras(); return; }
      if (e.target.closest('[data-remove-spec]')) { state.routeSpec = null; renderAllExtras(); }
    });
    function refreshExtras() { $('#' + p + '-extras', root).innerHTML = renderExtrasHTML(); }
    refreshExtras();

    function contactValid(v) {
      v = v.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return true;
      return /^[+\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 10;
    }
    function buildSheet(no) {
      var d = new Date();
      var date = d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      var valid = files.filter(function (f) { return !f.error; });
      var L = ['СОПРОВОДИТЕЛЬНЫЙ ЛИСТ', 'Передача технической документации в ПТО ООО «Ремэнергомаш»', '', 'Номер: ' + no, 'Дата формирования: ' + date, '',
        'ОТПРАВИТЕЛЬ', 'Контактное лицо: ' + name.value.trim(), 'Организация: ' + (org.value.trim() || '—'), 'Телефон или почта: ' + contact.value.trim(), '',
        'НАПРАВЛЕНИЕ ОБРАЩЕНИЯ', DIR_LABEL[dir.value] || '—', '', 'ОПИСАНИЕ ЗАДАЧИ', task.value.trim(), ''];
      if (state.included.size) { L.push('ОБОРУДОВАНИЕ ИЗ КАТАЛОГА'); state.included.forEach(function (v) { L.push('- ' + v.title); }); L.push(''); }
      if (state.routeSpec && state.routeSpec.ops.length) {
        var s = state.routeSpec;
        L.push('ПРЕДВАРИТЕЛЬНАЯ СПЕЦИФИКАЦИЯ МАРШРУТА', 'Материал: ' + (s.material || 'не выбран'), 'Операции:');
        s.ops.forEach(function (k, i) { L.push('  ' + (i + 1) + '. ' + OP_NAMES[k]); });
        L.push('Серийность: ' + s.series, 'Список материалов — варианты формы, не подтверждение возможностей производства.', '');
      }
      L.push('ПРИЛАГАЕМЫЕ ФАЙЛЫ (' + valid.length + ')');
      if (valid.length) valid.forEach(function (f, i) { L.push((i + 1) + '. ' + f.name + ', ' + f.ext.toUpperCase() + ', ' + fmtSize(f.size)); });
      else L.push('Файлы не прикреплены.');
      L.push('', 'Примечание. Лист сформирован на сайте, на устройстве отправителя. Файлы на сервер не передавались: способ передачи согласуется с предприятием отдельно.', 'Сведения с грифом секретности не передавались.');
      return L.join('\r\n');
    }
    function download(filename, text) {
      var blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = [];
      function check(field, isBad, msg) { setErr(field, isBad ? msg : ''); if (isBad) bad.push(field); }
      check('direction', !dir.value, 'Выберите направление обращения.');
      check('name', name.value.trim().length < 2, 'Укажите контактное лицо.');
      check('contact', !contactValid(contact.value), 'Телефон не короче 10 цифр или почта вида name@example.ru.');
      check('task', !task.value.trim(), 'Опишите задачу.');
      check('safe', !safe.checked, 'Подтвердите отсутствие сведений с грифом секретности.');
      var hasBadFiles = files.some(function (f) { return f.error; });
      $('#' + p + '-e-files', root).textContent = hasBadFiles ? 'Удалите файлы с ошибками или замените их допустимыми.' : '';
      if (hasBadFiles) bad.push('files');
      var st = $('#' + p + '-status', root);
      if (bad.length) { st.classList.add('is-error'); st.textContent = 'Исправьте отмеченные поля.'; var f0 = $('#' + p + '-' + bad[0], root); if (f0) f0.focus(); return; }
      st.classList.remove('is-error'); st.textContent = '';
      var d = new Date();
      lastNo = 'ПТО-' + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + (100 + Math.floor(Math.random() * 900));
      lastSheet = buildSheet(lastNo);
      download('soprovoditelnyi-list-' + lastNo + '.txt', lastSheet);
      $('#' + p + '-req', root).textContent = lastNo;
      var valid = files.filter(function (f) { return !f.error; });
      $('#' + p + '-sum', root).innerHTML =
        '<div class="row"><span class="k">Направление</span><span class="v">' + esc(DIR_LABEL[dir.value]) + '</span></div>' +
        '<div class="row"><span class="k">Файлы</span><span class="v">' + (valid.length ? valid.length + ' шт.' : 'без файлов') + '</span></div>' +
        '<div class="row"><span class="k">Контакт</span><span class="v">' + esc(contact.value.trim()) + '</span></div>';
      $('#' + p + '-sheet', root).textContent = lastSheet;
      form.hidden = true; success.hidden = false;
      $('#' + p + '-dl', root).focus();
    });
    $('#' + p + '-dl', root).addEventListener('click', function () { if (lastSheet) download('soprovoditelnyi-list-' + lastNo + '.txt', lastSheet); });
    $('#' + p + '-copy', root).addEventListener('click', function () {
      var s2 = $('#' + p + '-status2', root);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastSheet).then(function () { s2.textContent = 'Текст листа скопирован.'; }, function () { s2.textContent = 'Скопируйте текст из блока выше вручную.'; });
      else s2.textContent = 'Скопируйте текст из блока выше вручную.';
    });
    $('#' + p + '-again', root).addEventListener('click', function () {
      files = []; renderFiles(); form.reset(); refreshExtras();
      ['direction', 'name', 'contact', 'task', 'safe', 'files'].forEach(function (f) { setErr(f, ''); });
      form.hidden = false; success.hidden = true; name.focus();
    });
    if (onClose) $('#' + p + '-done', root).addEventListener('click', onClose);
    ['direction', 'name', 'contact', 'task'].forEach(function (f) {
      var el = $('#' + p + '-' + f, root);
      el.addEventListener('input', function () { setErr(f, ''); });
      el.addEventListener('change', function () { setErr(f, ''); });
    });
    safe.addEventListener('change', function () { setErr('safe', ''); });

    return {
      refreshExtras: refreshExtras,
      preset: function (d) { if (d && DIR_LABEL[d]) dir.value = d; refreshExtras(); },
      focus: function () { dir.focus(); }
    };
  }

  /* ---------- модалка ---------- */
  var scrim = $('#kd-scrim'), modal = $('#kd-modal'), lastFocus = null;
  var modalForm = buildForm($('#modal-form-root'), 'm', 'Сформировать сопроводительный лист', closeModal);
  var inlineForm = buildForm($('#inline-form-root'), 'p', 'Сформировать сопроводительный лист', null);
  formInstances = [modalForm, inlineForm];
  function lock(on) {
    if (on) { var sw = window.innerWidth - document.documentElement.clientWidth; document.body.style.overflow = 'hidden'; document.body.style.paddingRight = sw + 'px'; topbar.style.paddingRight = sw + 'px'; }
    else { document.body.style.overflow = ''; document.body.style.paddingRight = ''; topbar.style.paddingRight = ''; }
  }
  function openModal(pr) {
    pr = pr || {};
    lastFocus = document.activeElement;
    modalForm.preset(pr.dir || '');
    scrim.classList.add('open'); scrim.setAttribute('aria-hidden', 'false'); lock(true);
    setTimeout(function () { modalForm.focus(); }, 60);
  }
  function closeModal() {
    scrim.classList.remove('open'); scrim.setAttribute('aria-hidden', 'true'); lock(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $$('[data-open-kd]').forEach(function (b) { b.addEventListener('click', function () { openModal({ dir: b.getAttribute('data-direction') || '' }); }); });
  $('#kd-close').addEventListener('click', closeModal);
  scrim.addEventListener('click', function (e) { if (e.target === scrim) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && scrim.classList.contains('open')) closeModal(); });
  scrim.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = $$('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', modal).filter(function (el) { return !el.disabled && el.getClientRects().length > 0; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- лоадер Three.js + контролы сцены ---------- */
  var viewer = $('#viewer'), sceneApi = null;
  function showFallback() {
    viewer.classList.add('is-disabled');
    $('#scene-fallback').hidden = false;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = res; s.onerror = function () { s.remove(); rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }
  function bootScene() {
    var container = $('#scene-container');
    var lite = (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700 ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
    sceneApi = window.RemScene.init(container, {
      lite: Boolean(lite),
      onFail: showFallback,
      onState: syncControls
    });
    if (!sceneApi) { showFallback(); return; }
    sceneApi.setLabels($$('.part-label').map(function (el) { return { part: el.getAttribute('data-part'), el: el }; }));
    syncControls({ mode: 'solid', explode: 0, grid: false, auto: true, preset: 'studio', intensity: 1, zoom: 1 });
  }
  function syncControls(s) {
    $('#ctl-solid').classList.toggle('is-on', s.mode === 'solid');
    $('#ctl-solid').setAttribute('aria-pressed', String(s.mode === 'solid'));
    $('#ctl-cad').classList.toggle('is-on', s.mode === 'cad');
    $('#ctl-cad').setAttribute('aria-pressed', String(s.mode === 'cad'));
    $('#ctl-explode').setAttribute('aria-pressed', String(s.explode > 0.02));
    $('#ctl-grid').setAttribute('aria-pressed', String(s.grid));
    $('#ctl-auto').setAttribute('aria-pressed', String(s.auto));
    $('#ctl-auto').classList.toggle('is-on', s.auto);
    $('#ctl-spread').value = Math.round(s.explode * 100);
    $('#ctl-light').value = Math.round(s.intensity * 100);
    $('#ctl-preset').value = s.preset;
  }
  $('#ctl-solid').addEventListener('click', function () { if (sceneApi) sceneApi.setMode('solid'); });
  $('#ctl-cad').addEventListener('click', function () { if (sceneApi) sceneApi.setMode('cad'); });
  $('#ctl-explode').addEventListener('click', function () { if (sceneApi) sceneApi.setExplode(Number($('#ctl-spread').value) > 2 ? 0 : 1); });
  $('#ctl-grid').addEventListener('click', function () { if (sceneApi) sceneApi.setGrid($('#ctl-grid').getAttribute('aria-pressed') !== 'true'); });
  $('#ctl-auto').addEventListener('click', function () { if (sceneApi) sceneApi.setAuto($('#ctl-auto').getAttribute('aria-pressed') !== 'true'); });
  $('#ctl-spread').addEventListener('input', function () { if (sceneApi) sceneApi.setExplode(Number(this.value) / 100); });
  $('#ctl-light').addEventListener('input', function () { if (sceneApi) sceneApi.setIntensity(Number(this.value) / 100); });
  $('#ctl-preset').addEventListener('change', function () { if (sceneApi) sceneApi.setPreset(this.value); });
  $('#ctl-zoom-in').addEventListener('click', function () { if (sceneApi) sceneApi.zoomBy(0.88); });
  $('#ctl-zoom-out').addEventListener('click', function () { if (sceneApi) sceneApi.zoomBy(1.14); });
  $('#ctl-reset').addEventListener('click', function () { if (sceneApi) sceneApi.reset(); });

  var SOURCES = [
    'js/vendor/three.min.js',
    'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
  ];
  (function next(i) {
    if (window.THREE) { bootScene(); return; }
    if (i >= SOURCES.length) { showFallback(); return; }
    loadScript(SOURCES[i]).then(function () { window.THREE ? bootScene() : next(i + 1); }, function () { next(i + 1); });
  })(0);
})();