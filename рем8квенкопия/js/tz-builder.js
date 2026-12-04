/* Сквозной сборщик ТЗ в localStorage + печатный бланк-спецификация заказа. */
(function () {
  'use strict';
  var KEY = 'rem-tz-v1';
  var items = [];
  try { items = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { items = []; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function count() { return items.length; }
  function list() { return items.slice(); }
  function has(id) { return items.some(function (x) { return x.id === id; }); }
  function add(it) {
    if (!it || !it.id || has(it.id)) return false;
    items.push({ id: it.id, kind: it.kind || 'note', title: it.title || it.id, meta: it.meta || '', page: it.page || '', data: it.data || null });
    save(); emit(true); return true;
  }
  function remove(id) { items = items.filter(function (x) { return x.id !== id; }); save(); emit(false); }
  function clear() { items = []; save(); emit(false); }
  function emit(added) {
    render();
    document.dispatchEvent(new CustomEvent('remtz:change', { detail: { count: count(), added: added } }));
  }
  function kindLabel(k) { return k === 'op' ? 'Операция' : k === 'eq' ? 'Оборудование' : k === 'blank' ? 'Заготовка' : 'Отметка'; }
  function render() {
    var c = document.getElementById('tz-count');
    if (c) c.textContent = String(count());
    document.querySelectorAll('[data-tz-list]').forEach(function (box) {
      if (!items.length) { box.innerHTML = '<p class="tz-empty">Пока пусто. Отмечайте операции, оборудование и заготовки на страницах каталога — они соберутся здесь и в печатном бланке.</p>'; return; }
      box.innerHTML = '<ul class="tz-list">' + items.map(function (x) {
        return '<li><span>' + esc(x.title) + '<span class="tz-meta">' + kindLabel(x.kind) + (x.meta ? ' · ' + esc(x.meta) : '') + '</span></span>' +
          '<button type="button" class="link-btn" data-tz-remove="' + esc(x.id) + '">Убрать</button></li>';
      }).join('') + '</ul>';
    });
    document.querySelectorAll('[data-tz-add]').forEach(function (btn) {
      var on = has(btn.getAttribute('data-id'));
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'Убрать из ТЗ' : (btn.getAttribute('data-label') || 'Включить в ТЗ');
    });
  }

  /* ---------- печатный бланк ---------- */
  function fmtSize(b) { if (b < 1024) return b + ' Б'; if (b < 1048576) return (b / 1024).toFixed(1).replace('.', ',') + ' КБ'; return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ'; }
  function num(v, d) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: d }); }
  function company() {
    return (window.REM_DATA && window.REM_DATA.company) || {
      name: 'ООО «Ремэнергомаш»', inn: '2224164175', city: 'г. Барнаул, Алтайский край',
      office: 'г. Барнаул, ул. П. С. Кулагина, зд. 28, офис 555', plant: 'г. Барнаул, ул. П. С. Кулагина, 28/7А', phone: '+7 (3852) 52-90-20'
    };
  }
  function rowKV(k, v) { return '<tr><th>' + esc(k) + '</th><td>' + (v ? esc(v) : '—') + '</td></tr>'; }

  function printBlank(payload) {
    var root = document.getElementById('print-root');
    if (!root) return false;
    var p = payload || {};
    var C = company();
    var now = new Date();
    var date = now.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    var no = p.number || ('БЗ-' + String(now.getFullYear()).slice(2) + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0') + '-' + (100 + Math.floor(Math.random() * 900)));
    var tz = items;
    var blanks = tz.filter(function (x) { return x.kind === 'blank'; });
    var scope = tz.filter(function (x) { return x.kind !== 'blank'; });
    var files = (p.files || []).filter(function (f) { return !f.error; });

    var html = '<div class="ps">';
    html += '<div class="ps-head"><div class="ps-brand">РЕМЭНЕРГОМАШ<span>Механообработка по КД · оборудование ТВЧ, УЗ, электротермии</span></div>' +
      '<div class="ps-req">' + esc(C.name) + '<br>ИНН ' + esc(C.inn) + '<br>' + esc(C.city) + '<br>Офис и ПТО: ' + esc(C.office) + '<br>Производство: ' + esc(C.plant) + '<br>Тел. ' + esc(C.phone) + '</div>' +
      '<div class="ps-doc"><b>Бланк № ' + esc(no) + '</b>Дата: ' + esc(date) + '<br>Лист 1</div></div>';
    html += '<h1 class="ps-title">Спецификация заказа на изготовление и оборудование</h1>';
    html += '<p class="ps-sub">Документ сформирован на сайте заказчиком. Не является договором, счётом или подтверждением технологических возможностей.</p>';

    html += '<h2 class="ps-h">1. Заказчик и направление обращения</h2>';
    html += '<table class="ps-kv"><tbody>' +
      rowKV('Организация', p.org) + rowKV('Контактное лицо', p.person) + rowKV('Телефон или почта', p.contact) +
      rowKV('Направление обращения', p.direction) + '</tbody></table>';

    html += '<h2 class="ps-h">2. Состав заказа: операции, оборудование, отметки</h2>';
    if (scope.length) {
      html += '<table class="ps-t"><thead><tr><th>№</th><th>Тип</th><th>Наименование</th><th>Примечание</th></tr></thead><tbody>' +
        scope.map(function (x, i) {
          return '<tr><td class="n">' + (i + 1) + '</td><td>' + kindLabel(x.kind) + '</td><td>' + esc(x.title) + '</td><td>' + (x.meta ? esc(x.meta) : '—') + '</td></tr>';
        }).join('') + '</tbody></table>';
    } else { html += '<p class="ps-empty">Позиции не выбраны. Заполняется заказчиком при согласовании с ПТО.</p>'; }

    html += '<h2 class="ps-h">3. Расчёт массы заготовок</h2>';
    if (blanks.length) {
      html += '<table class="ps-t"><thead><tr><th>№</th><th>Заготовка</th><th>Материал</th><th>Масса, кг/шт.</th><th>Кол-во</th><th>Всего, кг</th></tr></thead><tbody>' +
        blanks.map(function (x, i) {
          var d = x.data || {};
          return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(d.dims || x.title) + '</td><td>' + esc(d.material || '—') + '</td>' +
            '<td class="num">' + (d.mass != null ? num(d.mass, 3) : '—') + '</td>' +
            '<td class="num">' + (d.qty != null ? d.qty : '—') + '</td>' +
            '<td class="num">' + (d.total != null ? num(d.total, 3) : '—') + '</td></tr>';
        }).join('') + '</tbody></table>';
      html += '<p class="ps-empty">Расчёт выполнен по справочным плотностям и габаритам заказчика. Фактическая масса зависит от материала поставки и припусков.</p>';
    } else { html += '<p class="ps-empty">Расчёт массы не приложен.</p>'; }

    html += '<h2 class="ps-h">4. Прилагаемая документация</h2>';
    if (files.length) {
      html += '<table class="ps-t"><thead><tr><th>№</th><th>Имя файла</th><th>Формат</th><th>Размер</th></tr></thead><tbody>' +
        files.map(function (f, i) {
          return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(f.name) + '</td><td class="num">' + esc((f.ext || '').toUpperCase()) + '</td><td class="num">' + fmtSize(f.size) + '</td></tr>';
        }).join('') + '</tbody></table>';
    } else { html += '<p class="ps-empty">Файлы не прикреплены. Перечень документации заполняется при передаче в ПТО.</p>'; }

    html += '<h2 class="ps-h">5. Описание задачи</h2>';
    html += '<div class="ps-task">' + (p.task ? esc(p.task) : '') + '</div>';

    html += '<div class="ps-sign"><div><div class="cap">Заказчик: должность, фамилия, инициалы</div><div class="ps-line"></div><div class="ps-hint">Подпись / дата</div><div class="ps-line"></div></div>' +
      '<div><div class="cap">Принято ПТО ООО «Ремэнергомаш»</div><div class="ps-line"></div><div class="ps-hint">Подпись / дата</div><div class="ps-line"></div></div></div>';

    html += '<div class="ps-foot">Файлы на сервер сайта не передавались: способ передачи документации согласуется с предприятием отдельно. ' +
      'Через сайт принимается только открытая часть КД; материалы с грифом секретности не запрашиваются и не принимаются. ' +
      'Реквизиты и сведения носят справочный характер и подлежат финальной проверке владельцем перед публикацией.</div>';
    html += '</div>';

    root.innerHTML = html;
    var ok = true;
    try { window.print(); } catch (e) { ok = false; }
    return ok;
  }

  document.addEventListener('click', function (e) {
    var rm = e.target.closest('[data-tz-remove]');
    if (rm) { remove(rm.getAttribute('data-tz-remove')); return; }
    var cl = e.target.closest('[data-tz-clear]');
    if (cl) { clear(); return; }
    var pr = e.target.closest('[data-tz-print]');
    if (pr) { printBlank({}); return; }
    var addBtn = e.target.closest('[data-tz-add]');
    if (addBtn) {
      var id = addBtn.getAttribute('data-id');
      if (has(id)) remove(id);
      else add({ id: id, kind: addBtn.getAttribute('data-kind'), title: addBtn.getAttribute('data-title'), meta: addBtn.getAttribute('data-meta') || '', page: document.body.getAttribute('data-page') || '' });
    }
  });
  document.addEventListener('remtz:change', function (e) {
    var chip = document.querySelector('.tz-chip');
    if (chip && e.detail.added) { chip.classList.remove('pulse'); void chip.offsetWidth; chip.classList.add('pulse'); }
  });
  window.REM_TZ = { add: add, remove: remove, clear: clear, has: has, list: list, count: count, render: render, printBlank: printBlank };
  render();
})();