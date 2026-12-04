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
    items.push({ id: it.id, kind: it.kind || 'note', title: it.title || it.id, meta: it.meta || '', page: it.page || '' });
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
      if (!items.length) { box.innerHTML = '<p class="tz-empty">Пока пусто. Отмечайте операции, оборудование и заготовки на страницах каталога — они соберутся здесь.</p>'; return; }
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
  document.addEventListener('click', function (e) {
    var rm = e.target.closest('[data-tz-remove]');
    if (rm) { remove(rm.getAttribute('data-tz-remove')); return; }
    var cl = e.target.closest('[data-tz-clear]');
    if (cl) { clear(); return; }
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
  window.REM_TZ = { add: add, remove: remove, clear: clear, has: has, list: list, count: count, render: render };
  render();
})();