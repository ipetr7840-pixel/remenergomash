(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var D = window.REM_DATA;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtSize(b) { if (b < 1024) return b + ' Б'; if (b < 1048576) return (b / 1024).toFixed(1).replace('.', ',') + ' КБ'; return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ'; }

  var page = document.body.getAttribute('data-page');
  $$('.main-nav a').forEach(function (a) {
    var on = a.getAttribute('data-nav') === page;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  var burger = $('#burger'), nav = $('#main-nav');
  function closeMenu() { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', function () {
    var open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open); burger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  var copyBtn = $('#copy-req');
  if (copyBtn) copyBtn.addEventListener('click', function () {
    var st = $('#copy-status'), text = $('#req-text').textContent.trim();
    function ok() { st.classList.remove('is-error'); st.textContent = 'Реквизиты скопированы.'; setTimeout(function () { st.textContent = ''; }, 4000); }
    function bad() { st.classList.add('is-error'); st.textContent = 'Не удалось скопировать автоматически — выделите текст вручную.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, bad); else bad();
  });

  function buildForm(root, prefix, onClose) {
    var p = prefix;
    var accept = D.fileRules.extensions.map(function (e) { return '.' + e; }).join(',');
    root.innerHTML =
      '<form id="' + p + '-form" novalidate>' +
      '<label class="field"><span>Направление обращения</span><select id="' + p + '-direction"><option value="">Выберите направление</option>' + D.directions.map(function (d) { return '<option value="' + d.value + '">' + esc(d.label) + '</option>'; }).join('') + '</select><p class="error" id="' + p + '-e-direction"></p></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>Организация *</span><input type="text" id="' + p + '-org" autocomplete="organization"><p class="error" id="' + p + '-e-org"></p></label>' +
      '<label class="field"><span>Контактное лицо *</span><input type="text" id="' + p + '-person" autocomplete="name"><p class="error" id="' + p + '-e-person"></p></label>' +
      '</div>' +
      '<label class="field"><span>Телефон или почта *</span><input type="text" id="' + p + '-contact" autocomplete="tel"><p class="error" id="' + p + '-e-contact"></p></label>' +
      '<label class="field"><span>Описание задачи *</span><textarea id="' + p + '-task" rows="3" placeholder="Деталь или оборудование, материал по КД, количество, срок."></textarea><p class="error" id="' + p + '-e-task"></p></label>' +
      '<div class="dropzone" id="' + p + '-drop" role="button" tabindex="0">' +
      '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 14V3M6.5 7.5L11 3l4.5 4.5" fill="none" stroke="#1F5C99" stroke-width="1.5"/><path d="M3 15v3h16v-3" fill="none" stroke="#1F5C99" stroke-width="1.5"/></svg>' +
      '<div class="dz-t">Выберите файлы КД или перетащите сюда</div>' +
      '<div class="dz-s">PDF · STEP · STP · DXF · DWG · CDW · ZIP · STL · OBJ · SVG · PNG · JPG — до 10 файлов, каждый ≤ 50 МБ</div></div>' +
      '<input type="file" id="' + p + '-file" hidden multiple accept="' + accept + '">' +
      '<p class="error" id="' + p + '-e-files"></p><ul class="file-list" id="' + p + '-list"></ul>' +
      '<div id="' + p + '-preview"></div>' +
      '<div class="warnbox"><span class="wi">!</span><div>Не прикрепляйте материалы с грифом секретности. Через сайт принимается только открытая часть КД.</div></div>' +
      '<label class="safecheck"><input type="checkbox" id="' + p + '-safe"><span>Подтверждаю: передаваемые материалы не содержат сведений с грифом секретности</span></label>' +
      '<p class="error" id="' + p + '-e-safe"></p>' +
      '<div class="f-foot"><div class="note">Файлы остаются на вашем устройстве.<br>Лист и бланк формируются локально.</div>' +
      '<button class="btn btn-primary" type="submit">Сформировать сопроводительный лист</button></div>' +
      '<p class="status" id="' + p + '-status" role="status"></p></form>' +
      '<div class="success" id="' + p + '-success" hidden>' +
      '<div class="ok-ic"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M2.5 8.5L6 12L13.5 4" fill="none" stroke="#2E7D4F" stroke-width="1.8"/></svg></div>' +
      '<div class="req" id="' + p + '-req"></div><h4>Сопроводительный лист сформирован</h4>' +
      '<p>Лист сохранён на вашем устройстве. Передайте его вместе с файлами в ПТО способом, который согласуете по телефону. Файлы на сервер не отправлялись.</p>' +
      '<div class="sum" id="' + p + '-sum"></div>' +
      '<details class="sheet-preview"><summary>Показать содержимое листа</summary><pre id="' + p + '-sheet"></pre></details>' +
      '<div class="acts"><button class="btn btn-primary" type="button" id="' + p + '-dl">Скачать лист ещё раз</button>' +
      '<button class="btn btn-ghost" type="button" id="' + p + '-print">Сформировать печатный бланк (PDF / Печать)</button>' +
      '<button class="btn btn-ghost" type="button" id="' + p + '-copy">Копировать текст</button>' +
      '<button class="btn btn-ghost" type="button" id="' + p + '-again">Новая заявка</button>' +
      (onClose ? '<button class="btn btn-ghost" type="button" id="' + p + '-done">Закрыть</button>' : '') +
      '</div><p class="status" id="' + p + '-status2"></p></div>';

    var form = $('#' + p + '-form', root), success = $('#' + p + '-success', root);
    var dir = $('#' + p + '-direction', root), org = $('#' + p + '-org', root), person = $('#' + p + '-person', root),
      contact = $('#' + p + '-contact', root), task = $('#' + p + '-task', root), safe = $('#' + p + '-safe', root);
    var drop = $('#' + p + '-drop', root), input = $('#' + p + '-file', root), list = $('#' + p + '-list', root);
    var preview = window.REM_VIEWER ? window.REM_VIEWER.create($('#' + p + '-preview', root)) : { setFiles: function () {}, destroy: function () {} };
    var files = [], seq = 0, lastSheet = '', lastNo = '', lastPayload = null;

    function setErr(f, msg) { var e = $('#' + p + '-e-' + f, root); if (e) e.textContent = msg || ''; var el = $('#' + p + '-' + f, root); if (el) { if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); } }
    function extOf(n) { var i = n.lastIndexOf('.'); return i > -1 ? n.slice(i + 1).toLowerCase() : ''; }
    function validateFile(f) {
      var e = extOf(f.name);
      if (D.fileRules.extensions.indexOf(e) < 0) return 'Формат не поддерживается.';
      if (f.size === 0) return 'Файл пустой.';
      if (f.size > D.fileRules.maxBytes) return 'Файл больше 50 МБ.';
      return null;
    }
    function renderFiles() {
      list.innerHTML = files.map(function (f) {
        return '<li class="file-item' + (f.error ? ' is-bad' : '') + '"><span class="file-name">' + esc(f.name) + '</span>' +
          '<span class="file-meta">' + (f.ext ? esc(f.ext.toUpperCase()) : '—') + ' · ' + fmtSize(f.size) + '</span>' +
          '<span class="file-state">' + esc(f.error || 'Проверка пройдена: формат и размер допустимы.') + '</span>' +
          '<button type="button" class="btn btn-ghost" data-remove-file="' + f.id + '">Удалить</button></li>';
      }).join('');
      preview.setFiles(files);
    }
    function addFiles(fl) {
      var msgs = [];
      Array.prototype.forEach.call(fl, function (f) {
        if (files.some(function (x) { return x.name === f.name && x.size === f.size; })) { msgs.push('«' + f.name + '» уже в списке.'); return; }
        var err = validateFile(f);
        if (!err && files.filter(function (x) { return !x.error; }).length >= D.fileRules.maxFiles) { msgs.push('Лимит 10 файлов: «' + f.name + '» не добавлен.'); return; }
        files.push({ id: ++seq, file: f, name: f.name, ext: extOf(f.name), size: f.size, error: err });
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
    function contactValid(v) {
      v = v.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return true;
      return /^[+\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 10;
    }
    function dirLabel() { var d = D.directions.filter(function (x) { return x.value === dir.value; })[0]; return d ? d.label : ''; }
    function payload(no) {
      return {
        number: no, org: org.value.trim(), person: person.value.trim(), contact: contact.value.trim(),
        direction: dirLabel(), task: task.value.trim(),
        files: files.filter(function (f) { return !f.error; }).map(function (f) { return { name: f.name, ext: f.ext, size: f.size }; })
      };
    }
    function buildSheet(no) {
      var date = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      var valid = files.filter(function (f) { return !f.error; });
      var tz = window.REM_TZ.list();
      var L = ['СОПРОВОДИТЕЛЬНЫЙ ЛИСТ', 'Передача технической документации в ПТО ООО «Ремэнергомаш»', '', 'Номер: ' + no, 'Дата формирования: ' + date, '',
        'ОТПРАВИТЕЛЬ', 'Организация: ' + org.value.trim(), 'Контактное лицо: ' + person.value.trim(), 'Телефон или почта: ' + contact.value.trim(), '',
        'НАПРАВЛЕНИЕ ОБРАЩЕНИЯ', dirLabel(), '', 'ОПИСАНИЕ ЗАДАЧИ', task.value.trim(), ''];
      if (tz.length) {
        L.push('СФОРМИРОВАННОЕ ТЗ (' + tz.length + ')');
        tz.forEach(function (x, i) { L.push((i + 1) + '. [' + (x.kind === 'op' ? 'Операция' : x.kind === 'eq' ? 'Оборудование' : x.kind === 'blank' ? 'Заготовка' : 'Отметка') + '] ' + x.title + (x.meta ? ' — ' + x.meta : '')); });
        L.push('');
      }
      L.push('ПРИЛАГАЕМЫЕ ФАЙЛЫ (' + valid.length + ')');
      if (valid.length) valid.forEach(function (f, i) { L.push((i + 1) + '. ' + f.name + ', ' + f.ext.toUpperCase() + ', ' + fmtSize(f.size)); });
      else L.push('Файлы не прикреплены.');
      L.push('', 'Примечание. Лист сформирован на сайте, на устройстве отправителя. Файлы на сервер не передавались: способ передачи согласуется с предприятием отдельно.', 'Сведения с грифом секретности не передавались.');
      return L.join('\r\n');
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = [];
      function check(f, isBad, msg) { setErr(f, isBad ? msg : ''); if (isBad) bad.push(f); }
      check('direction', !dir.value, 'Выберите направление обращения.');
      check('org', !org.value.trim(), 'Укажите название организации.');
      check('person', !person.value.trim(), 'Укажите контактное лицо.');
      check('contact', !contactValid(contact.value), 'Телефон не короче 10 цифр или почта вида name@example.ru.');
      check('task', !task.value.trim(), 'Опишите задачу.');
      check('safe', !safe.checked, 'Подтвердите отсутствие сведений с грифом секретности.');
      var hasBad = files.some(function (f) { return f.error; });
      $('#' + p + '-e-files', root).textContent = hasBad ? 'Удалите файлы с ошибками или замените их допустимыми.' : '';
      if (hasBad) bad.push('files');
      var st = $('#' + p + '-status', root);
      if (bad.length) { st.classList.add('is-error'); st.textContent = 'Исправьте отмеченные поля.'; var f0 = $('#' + p + '-' + bad[0], root); if (f0) f0.focus(); return; }
      st.classList.remove('is-error'); st.textContent = '';
      var d = new Date();
      lastNo = 'ПТО-' + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + (100 + Math.floor(Math.random() * 900));
      lastSheet = buildSheet(lastNo);
      lastPayload = payload(lastNo);
      window.REM_TOOLS.download('soprovoditelnyi-list-' + lastNo + '.txt', lastSheet);
      $('#' + p + '-req', root).textContent = lastNo;
      var valid = files.filter(function (f) { return !f.error; });
      $('#' + p + '-sum', root).innerHTML =
        '<div class="row"><span class="k">Направление</span><span class="v">' + esc(dirLabel()) + '</span></div>' +
        '<div class="row"><span class="k">Пункты ТЗ</span><span class="v">' + window.REM_TZ.count() + '</span></div>' +
        '<div class="row"><span class="k">Файлы</span><span class="v">' + (valid.length ? valid.length + ' шт.' : 'без файлов') + '</span></div>' +
        '<div class="row"><span class="k">Контакт</span><span class="v">' + esc(contact.value.trim()) + '</span></div>';
      $('#' + p + '-sheet', root).textContent = lastSheet;
      form.hidden = true; success.hidden = false;
      $('#' + p + '-dl', root).focus();
    });
    $('#' + p + '-dl', root).addEventListener('click', function () { if (lastSheet) window.REM_TOOLS.download('soprovoditelnyi-list-' + lastNo + '.txt', lastSheet); });
    $('#' + p + '-print', root).addEventListener('click', function () {
      var s2 = $('#' + p + '-status2', root);
      var ok = window.REM_TZ.printBlank(lastPayload || payload(lastNo));
      s2.classList.toggle('is-error', !ok);
      s2.textContent = ok ? 'Открыто системное окно печати. Выберите «Сохранить как PDF», чтобы получить бланк А4.' : 'Печать недоступна в этой среде. Скачайте текстовый лист и распечатайте его.';
    });
    $('#' + p + '-copy', root).addEventListener('click', function () {
      var s2 = $('#' + p + '-status2', root);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastSheet).then(function () { s2.classList.remove('is-error'); s2.textContent = 'Текст листа скопирован.'; }, function () { s2.textContent = 'Скопируйте текст из блока выше вручную.'; });
      else s2.textContent = 'Скопируйте текст из блока выше вручную.';
    });
    $('#' + p + '-again', root).addEventListener('click', function () {
      files = []; renderFiles(); form.reset();
      ['direction', 'org', 'person', 'contact', 'task', 'safe', 'files'].forEach(function (f) { setErr(f, ''); });
      $('#' + p + '-status2', root).textContent = '';
      form.hidden = false; success.hidden = true; org.focus();
    });
    if (onClose) $('#' + p + '-done', root).addEventListener('click', onClose);
    ['direction', 'org', 'person', 'contact', 'task'].forEach(function (f) {
      var el = $('#' + p + '-' + f, root);
      el.addEventListener('input', function () { setErr(f, ''); });
      el.addEventListener('change', function () { setErr(f, ''); });
    });
    safe.addEventListener('change', function () { setErr('safe', ''); });
    return { preset: function (d) { if (d) dir.value = d; }, suspend: function () { preview.setFiles([]); } };
  }

  var scrim = $('#kd-scrim'), modal = $('.modal', scrim), lastFocus = null;
  var modalForm = buildForm($('#modal-form-root'), 'm', closeModal);
  var inlineRoot = $('#inline-form-root');
  if (inlineRoot) buildForm(inlineRoot, 'p', null);
  function lock(on) {
    if (on) { var sw = window.innerWidth - document.documentElement.clientWidth; document.body.style.overflow = 'hidden'; document.body.style.paddingRight = sw + 'px'; }
    else { document.body.style.overflow = ''; document.body.style.paddingRight = ''; }
  }
  function openModal() {
    lastFocus = document.activeElement;
    window.REM_TZ.render();
    scrim.hidden = false; lock(true);
    setTimeout(function () { $('#m-direction').focus(); }, 40);
  }
  function closeModal() {
    scrim.hidden = true; lock(false);
    modalForm.suspend();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $$('[data-open-modal]').forEach(function (b) { b.addEventListener('click', openModal); });
  $('#kd-close').addEventListener('click', closeModal);
  scrim.addEventListener('click', function (e) { if (e.target === scrim) closeModal(); });
  document.addEventListener('rem:open-kd', openModal);
  document.addEventListener('keydown', function (e) {
    if (scrim.hidden) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key !== 'Tab') return;
    var f = $$('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', modal).filter(function (el) { return !el.disabled && el.getClientRects().length > 0; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- 3D: загрузка Three.js и контролы стенда ---------- */
  var viewer = $('#viewer'), sceneApi = null;
  function showFallback() { if (viewer) viewer.classList.add('is-disabled'); var fb = $('#scene-fallback'); if (fb) fb.hidden = false; }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = res; s.onerror = function () { s.remove(); rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }
  function syncControls(s) {
    var sol = $('#ctl-solid');
    if (!sol) return;
    sol.classList.toggle('is-on', s.mode === 'solid'); sol.setAttribute('aria-pressed', String(s.mode === 'solid'));
    var cad = $('#ctl-cad');
    cad.classList.toggle('is-on', s.mode === 'cad'); cad.setAttribute('aria-pressed', String(s.mode === 'cad'));
    ['explode', 'grid', 'auto'].forEach(function (k) {
      var b = $('#ctl-' + k); if (!b) return;
      var on = k === 'explode' ? s.explode > 0.02 : Boolean(s[k]);
      b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on);
    });
    var cyc = $('#ctl-cycle');
    if (cyc) { cyc.setAttribute('aria-pressed', String(Boolean(s.cycle))); cyc.classList.toggle('is-on', Boolean(s.cycle)); }
    $('#ctl-spread').value = Math.round(s.explode * 100);
    $('#ctl-light').value = Math.round(s.intensity * 100);
    $('#ctl-preset').value = s.preset;
  }
  function bootScene() {
    var container = $('#scene-container');
    if (!container) return;
    var lite = (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
    sceneApi = window.RemScene.init(container, { lite: Boolean(lite), onFail: showFallback, onState: syncControls });
    if (!sceneApi) { showFallback(); return; }
    sceneApi.setLabels($$('.part-label').map(function (el) { return { part: el.getAttribute('data-part'), el: el }; }));
    $('#ctl-solid').addEventListener('click', function () { sceneApi.setMode('solid'); });
    $('#ctl-cad').addEventListener('click', function () { sceneApi.setMode('cad'); });
    $('#ctl-explode').addEventListener('click', function () { sceneApi.setExplode(Number($('#ctl-spread').value) > 2 ? 0 : 1); });
    $('#ctl-grid').addEventListener('click', function () { sceneApi.setGrid($('#ctl-grid').getAttribute('aria-pressed') !== 'true'); });
    $('#ctl-auto').addEventListener('click', function () { sceneApi.setAuto($('#ctl-auto').getAttribute('aria-pressed') !== 'true'); });
    var cyc = $('#ctl-cycle');
    if (cyc) cyc.addEventListener('click', function () { sceneApi.setCycle(cyc.getAttribute('aria-pressed') !== 'true'); });
    $('#ctl-spread').addEventListener('input', function () { sceneApi.setExplode(Number(this.value) / 100); });
    $('#ctl-light').addEventListener('input', function () { sceneApi.setIntensity(Number(this.value) / 100); });
    $('#ctl-preset').addEventListener('change', function () { sceneApi.setPreset(this.value); });
    $('#ctl-zoom-in').addEventListener('click', function () { sceneApi.zoomBy(0.88); });
    $('#ctl-zoom-out').addEventListener('click', function () { sceneApi.zoomBy(1.14); });
    $('#ctl-reset').addEventListener('click', function () { sceneApi.reset(); });
  }
  if (viewer) {
    var SOURCES = ['js/vendor/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'];
    (function next(i) {
      if (window.THREE) { bootScene(); return; }
      if (i >= SOURCES.length) { showFallback(); return; }
      loadScript(SOURCES[i]).then(function () { window.THREE ? bootScene() : next(i + 1); }, function () { next(i + 1); });
    })(0);
  }
})();