/* ============================================================
   REMENERGOMASH · tz-builder — сквозной «Сборщик ТЗ».
   Позиции с пяти страниц копятся в localStorage и собираются
   в единый сопроводительный лист: копия, файл, печать А4.
   ============================================================ */
'use strict';

var REM = REM || {};

REM.TZ = (function () {
  var KEY = 'rem_tz_v1';

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function write(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); }
    catch (e) { REM.toast('Не удалось сохранить: хранилище браузера недоступно'); }
  }

  var listeners = [];
  function emit() {
    var items = read();
    listeners.forEach(function (fn) { fn(items); });
  }

  return {
    list: read,
    count: function () { return read().length; },
    add: function (kind, title, note) {
      var items = read();
      var dup = items.some(function (it) { return it.kind === kind && it.title === title; });
      if (dup) {
        REM.toast('«' + title + '» уже есть в Сборщике ТЗ');
        return false;
      }
      items.push({
        id: 'tz' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        kind: kind, title: title, note: note || '',
        ts: new Date().toISOString().slice(0, 10)
      });
      write(items);
      emit();
      REM.toast('Добавлено в Сборщик ТЗ: ' + title);
      return true;
    },
    remove: function (id) {
      write(read().filter(function (it) { return it.id !== id; }));
      emit();
    },
    clear: function () {
      write([]);
      emit();
      REM.toast('Сборщик ТЗ очищен');
    },
    onChange: function (fn) { listeners.push(fn); fn(read()); }
  };
})();

/* ============================================================
   Панель «Сборщик ТЗ»: рендер, кнопки, печать, скачивание
   ============================================================ */
(function () {

  var drawer = REM.$('.tz-drawer');
  var scrim = REM.$('.tz-scrim');
  var btn = REM.$('.tz-btn');
  var listEl = REM.$('.tz-drawer__list');
  var countEl = REM.$('.tz-btn__count');
  if (!drawer || !btn) { return; }

  var KIND_LABELS = {
    op: 'Операция',
    equip: 'Оборудование',
    kd: 'КД',
    appeal: 'Обращение'
  };

  /* ---------- текст сопроводительного листа ---------- */
  function buildText(items) {
    var c = REM.COMPANY;
    var lines = [];
    lines.push('СОПРОВОДИТЕЛЬНЫЙ ЛИСТ (ЧЕРНОВИК ЗАПРОСА)');
    lines.push('Предприятие: ' + c.name + ' · ' + c.city);
    lines.push('ИНН ' + c.inn + ' · ОГРН ' + c.ogrn + ' · тел. ' + c.phone);
    lines.push('Сформирован: ' + new Date().toLocaleDateString('ru-RU'));
    lines.push('');
    if (!items.length) {
      lines.push('Позиции не добавлены. Соберите ТЗ кнопками «Добавить в ТЗ» на страницах каталога и инструментов.');
    } else {
      lines.push('СОСТАВ ТЕХНИЧЕСКОГО ЗАДАНИЯ — ' + items.length + ' поз.');
      items.forEach(function (it, i) {
        lines.push(String(i + 1).padStart(2, '0') + '. [' + (KIND_LABELS[it.kind] || it.kind) + '] ' + it.title);
        if (it.note) { lines.push('     ' + it.note.replace(/\n/g, '\n     ')); }
      });
    }
    lines.push('');
    lines.push('Сведения справочные; точный состав работ и стоимость определяются после анализа КД.');
    return lines.join('\n');
  }

  /* ---------- печатный бланк А4 (динамический) ---------- */
  function buildPrintSheet(items) {
    var c = REM.COMPANY;
    var esc = REM.escapeHtml;
    var rows = items.map(function (it, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(it.title) + '</td><td>' +
        esc(KIND_LABELS[it.kind] || it.kind) + '</td><td>' + esc(it.note || '—') + '</td></tr>';
    }).join('');
    var empty = '<tr><td>—</td><td colspan="3">Позиции не добавлены</td></tr>';
    var sheet = document.createElement('section');
    sheet.className = 'print-sheet';
    sheet.innerHTML =
      '<div class="print-sheet__head">' +
        '<div class="print-sheet__logo">РЕМ<span>ЭНЕРГО</span>МАШ</div>' +
        '<div class="print-sheet__requisites">' + esc(c.name) + '<br>' +
          'ИНН ' + esc(c.inn) + ' · ОГРН ' + esc(c.ogrn) + ' · ОКВЭД ' + esc(c.okved) + '<br>' +
          esc(c.office.address) + ' · тел. ' + esc(c.phone) +
        '</div>' +
      '</div>' +
      '<h2>Сопроводительный лист к запросу</h2>' +
      '<p class="p-lbl">черновик технического задания · ' + new Date().toLocaleDateString('ru-RU') + '</p>' +
      '<table><thead><tr><th>№</th><th>Наименование</th><th>Раздел</th><th>Примечание</th></tr></thead>' +
      '<tbody>' + (items.length ? rows : empty) + '</tbody></table>' +
      '<div class="print-sheet__block"><h3>Контакт для обратной связи</h3>' +
        '<p><b>Заполняется заявителем:</b> Ф.И.О. / организация, телефон, удобное время связи.</p></div>' +
      '<div class="print-sheet__sign"><div><span>От завода (ПТО)</span></div><div><span>От заказчика</span></div></div>' +
      '<p class="print-sheet__note">Сведения справочные и уточняются при подготовке коммерческого предложения. Точный состав работ, сроки и стоимость определяются после анализа конструкторской документации.</p>';
    return sheet;
  }

  var printMount = null;
  function printSheet() {
    var items = REM.TZ.list();
    if (printMount) { printMount.remove(); }
    printMount = buildPrintSheet(items);
    document.body.appendChild(printMount);
    window.print();
  }

  /* ---------- рендер списка ---------- */
  function render(items) {
    countEl.textContent = items.length;
    btn.classList.toggle('has-items', items.length > 0);
    if (!listEl) { return; }
    listEl.innerHTML = '';
    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'tz-empty';
      empty.innerHTML = '<span class="lbl">Сборщик пуст</span>' +
        '<span>Добавляйте операции, оборудование и пункты проверки КД ' +
        'кнопками «Добавить в ТЗ» на страницах каталога.</span>';
      listEl.appendChild(empty);
      return;
    }
    items.forEach(function (it) {
      var el = document.createElement('article');
      el.className = 'tz-item';
      el.innerHTML =
        '<span class="tz-item__tag">' + REM.escapeHtml(KIND_LABELS[it.kind] || it.kind) + '</span>' +
        '<span class="tz-item__title">' + REM.escapeHtml(it.title) + '</span>' +
        (it.note ? '<span class="tz-item__note">' + REM.escapeHtml(it.note) + '</span>' : '') +
        '<button class="tz-item__del" type="button" aria-label="Убрать позицию">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>';
      el.querySelector('.tz-item__del').addEventListener('click', function () {
        REM.TZ.remove(it.id);
      });
      listEl.appendChild(el);
    });
  }
  REM.TZ.onChange(render);

  /* ---------- открытие/закрытие панели ---------- */
  function open() {
    drawer.classList.add('is-open');
    if (scrim) { scrim.classList.add('is-open'); }
    document.documentElement.style.overflow = 'hidden';
  }
  function close() {
    if (!drawer.classList.contains('is-open')) { return; }
    drawer.classList.remove('is-open');
    if (scrim) { scrim.classList.remove('is-open'); }
    document.documentElement.style.overflow = '';
  }
  btn.addEventListener('click', open);
  if (scrim) { scrim.addEventListener('click', close); }
  var closeBtn = REM.$('.tz-drawer__close', drawer);
  if (closeBtn) { closeBtn.addEventListener('click', close); }

  /* ---------- действия панели ---------- */
  REM.$$('.tz-drawer__foot [data-tz-action]').forEach(function (b) {
    b.addEventListener('click', function () {
      var items = REM.TZ.list();
      var act = b.getAttribute('data-tz-action');
      if (act === 'copy') {
        REM.copyText(buildText(items), 'Сопроводительный лист скопирован');
      } else if (act === 'download') {
        REM.download('remenergomash-list-zayavki.txt', buildText(items));
        REM.toast('Файл сопроводительного листа скачан');
      } else if (act === 'print') {
        printSheet();
      } else if (act === 'clear') {
        if (items.length) { REM.TZ.clear(); }
        else { REM.toast('Сборщик ТЗ уже пуст'); }
      }
    });
  });

  /* экспорт для страницы контактов (бланк из формы ПТО) */
  REM.TZ.buildText = buildText;
  REM.TZ.buildPrintSheet = buildPrintSheet;
  REM.tzDrawer = { open: open, close: close };
})();
