/* ============================================================
   REMENERGOMASH · app — общий каркас интерфейса:
   шапка, навигация, тосты, модальные окна, появление секций.
   Инициализацию страничных инструментов выполняет tools.js.
   ============================================================ */
'use strict';

var REM = REM || {};

(function () {

  /* ---------- малые утилиты ---------- */
  REM.$ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  REM.$$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  REM.toast = function (text) {
    var zone = REM.$('.toast-zone');
    if (!zone) { return; }
    var el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    zone.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { el.remove(); }, 320);
    }, 3400);
  };

  REM.copyText = function (text, doneMsg) {
    var done = function () { REM.toast(doneMsg || 'Скопировано в буфер обмена'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { REM.toast('Не удалось скопировать — выделите текст вручную'); }
      ta.remove();
    }
  };

  /* скачивание текстового файла */
  REM.download = function (filename, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  };

  REM.escapeHtml = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* ---------- шапка: бургер ---------- */
  var burger = REM.$('.burger');
  var mobileNav = REM.$('.mobile-nav');
  if (burger && mobileNav) {
    burger.addEventListener('click', function () {
      var open = mobileNav.classList.toggle('is-open');
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    REM.$$('a', mobileNav).forEach(function (a) {
      a.addEventListener('click', function () {
        mobileNav.classList.remove('is-open');
        burger.classList.remove('is-open');
      });
    });
  }

  /* подсветка активного раздела */
  (function () {
    var page = document.body.getAttribute('data-page');
    if (!page) { return; }
    REM.$$('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === page) { a.classList.add('is-active'); }
    });
  })();

  /* ---------- модальные окна (data-modal-open / data-modal-close) ---------- */
  REM.openModal = function (id) {
    var m = document.getElementById(id);
    if (!m) { return; }
    m.classList.add('is-open');
    document.documentElement.style.overflow = 'hidden';
    var f = m.querySelector('input,select,textarea,button:not(.modal__close)');
    if (f) { setTimeout(function () { f.focus(); }, 60); }
  };
  REM.closeModal = function (id) {
    var m = typeof id === 'string' ? document.getElementById(id) : id;
    if (!m) { return; }
    m.classList.remove('is-open');
    document.documentElement.style.overflow = '';
  };
  REM.$$('[data-modal-open]').forEach(function (btn) {
    btn.addEventListener('click', function () { REM.openModal(btn.getAttribute('data-modal-open')); });
  });
  REM.$$('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) {
      if (e.target === m.querySelector('.modal__backdrop')) { REM.closeModal(m); }
    });
  });
  REM.$$('[data-modal-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { REM.closeModal(btn.closest('.modal')); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') { return; }
    REM.$$('.modal.is-open').forEach(REM.closeModal);
    if (REM.tzDrawer && REM.tzDrawer.close) { REM.tzDrawer.close(); }
  });

  /* ---------- горизонтальные вкладки (data-tab → панель по id) ---------- */
  (function () {
    var btns = REM.$$('[data-tab]');
    if (!btns.length) { return; }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-tab');
        btns.forEach(function (x) {
          var on = x === b;
          x.classList.toggle('is-on', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        REM.$$('.tab-pane').forEach(function (p) {
          p.classList.toggle('is-on', p.id === id);
        });
      });
    });
  })();

  /* ---------- копирование в один клик (data-copy / data-copy-full) ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-copy],[data-copy-full]') : null;
    if (!btn) { return; }
    var text = btn.getAttribute('data-copy-full') || btn.getAttribute('data-copy');
    if (!text) { return; }
    REM.copyText(text, 'Реквизиты скопированы');
    if (btn.classList.contains('copy-btn')) {
      btn.classList.add('is-done');
      var old = btn.textContent;
      btn.textContent = 'Скопировано';
      setTimeout(function () { btn.textContent = old; btn.classList.remove('is-done'); }, 1800);
    }
  });

  /* ---------- появление секций при скролле ---------- */
  (function () {
    var els = REM.$$('.reveal');
    if (!els.length) { return; }
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.05 });
    els.forEach(function (el) { io.observe(el); });
  })();

  /* ---------- липкое меню-якоря: активный пункт ---------- */
  (function () {
    var nav = REM.$('.anchor-nav');
    if (!nav) { return; }
    var links = REM.$$('a', nav);
    var targets = links.map(function (a) {
      return document.getElementById(a.getAttribute('href').slice(1));
    }).filter(Boolean);
    if (!targets.length) { return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) { return; }
        links.forEach(function (a, i) {
          a.classList.toggle('is-active', targets[i] === en.target);
        });
      });
    }, { rootMargin: '-30% 0px -62% 0px' });
    targets.forEach(function (t) { io.observe(t); });
  })();

})();
