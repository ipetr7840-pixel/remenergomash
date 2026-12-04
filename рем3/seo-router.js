/**
 * Этап 1: History API-роутинг, SEO-метаданные, аккордеоны, этапы ОТК.
 * Без зависимостей. Контент доступен при отключённых CDN.
 */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var ROUTES = {
    home: {
      path: '/',
      title: 'ООО «Ремэнергомаш» — механообработка по КД и оборудование ТВЧ/УЗ, Барнаул',
      description: 'Изготовление деталей, валов и сборочных узлов по чертежам заказчика. Производство оборудования ТВЧ, электротермического и ультразвукового. Барнаул.'
    },
    machining: {
      path: '/machining',
      title: 'Механообработка по КД — ООО «Ремэнергомаш»',
      description: 'Токарная и фрезерная обработка, зуборезные и шлицевые операции, шлифовка, термообработка и закалка ТВЧ по документации заказчика.'
    },
    equipment: {
      path: '/equipment',
      title: 'Оборудование ТВЧ и УЗ — ООО «Ремэнергомаш»',
      description: 'Направления оборудования: индукционный нагрев ТВЧ, электротермические комплексы, ультразвуковые ванны и генераторы. Характеристики — по документации предприятия.'
    },
    production: {
      path: '/production',
      title: 'Производство и ОТК — ООО «Ремэнергомаш»',
      description: 'Схема сопровождения заказа: анализ ТЗ, согласование маршрута, производство, итоговый контроль и сопроводительная документация.'
    },
    contacts: {
      path: '/contacts',
      title: 'Контакты и ПТО — ООО «Ремэнергомаш», Барнаул',
      description: 'Адреса офиса и производственной площадки, телефон, реквизиты. Локальная подготовка обращения в ПТО и сопроводительного листа документации.'
    }
  };

  var PATH_TO_ROUTE = {};
  Object.keys(ROUTES).forEach(function (key) {
    PATH_TO_ROUTE[ROUTES[key].path] = key;
  });

  function routeFromLocation() {
    var path = window.location.pathname.replace(/\/+$/, '') || '/';
    if (PATH_TO_ROUTE[path]) return PATH_TO_ROUTE[path];
    var hash = window.location.hash.replace('#', '').trim();
    return ROUTES[hash] ? hash : 'home';
  }

  function updateMeta(route) {
    document.title = ROUTES[route].title;
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', ROUTES[route].description);
  }

  /* ---- Публичный API, используется app.js и 3d-stage.js ---- */
  window.RemRouter = {
    routes: Object.keys(ROUTES),
    reducedMotion: REDUCED,

    navigate: function (route, push) {
      if (!ROUTES[route]) return;
      if (push) {
        window.history.pushState({ route: route }, '', ROUTES[route].path);
      }
      updateMeta(route);
      if (typeof window.remShowView === 'function') {
        window.remShowView(route);
      }
    },

    start: function () {
      var route = routeFromLocation();
      window.history.replaceState({ route: route }, '', ROUTES[route].path);
      updateMeta(route);
      if (typeof window.remShowView === 'function') {
        window.remShowView(route, true);
      }
    }
  };

  window.addEventListener('popstate', function () {
    var route = routeFromLocation();
    updateMeta(route);
    if (typeof window.remShowView === 'function') {
      window.remShowView(route);
    }
  });

  /* ---- Аккордеоны: делегирование, без JS-стилизации ---- */
  function syncAccordion(trigger) {
    var item = trigger.closest('.accordion-item');
    var open = item.classList.contains('is-open');
    trigger.setAttribute('aria-expanded', String(open));
    var state = trigger.querySelector('[data-accordion-state]');
    if (state) state.textContent = open ? 'Свернуть' : 'Подробнее';
  }

  function transferSpec(trigger) {
    var item = trigger.closest('.accordion-item');
    var titleEl = item ? item.querySelector('.h4-title') : null;
    var title = titleEl ? titleEl.textContent.trim() : '';
    var specs = document.getElementById('pto-specs');
    var direction = document.getElementById('pto-direction');
    var line = 'Требуемая операция: ' + title + '. Детали, материал, партия и допуски — по прилагаемой КД.';
    if (specs && specs.value.indexOf(line) === -1) {
      specs.value = specs.value.trim() ? specs.value.trim() + '\n' + line : line;
    }
    if (direction && direction.options.length) direction.selectedIndex = 0;
    window.RemRouter.navigate('contacts', true);
    window.setTimeout(function () { if (specs) specs.focus(); }, 150);
  }

  document.addEventListener('click', function (event) {
    var specBtn = event.target.closest('[data-spec-for]');
    if (specBtn) {
      var linked = document.getElementById(specBtn.getAttribute('data-spec-for'));
      if (linked) transferSpec(linked);
      return;
    }

    var trigger = event.target.closest('.accordion-trigger');
    if (trigger) {
      var item = trigger.closest('.accordion-item');
      item.classList.toggle('is-open');
      syncAccordion(trigger);
    }
  });

  /* ---- Блок ОТК: ручные этапы + автопереключение с остановкой ---- */
  function initOtkStages() {
    var matrix = document.getElementById('otk-matrix');
    var toggleBtn = document.getElementById('otk-toggle');
    if (!matrix) return;

    var stages = Array.prototype.slice.call(matrix.querySelectorAll('.otk-stage'));
    if (!stages.length) return;

    var activeIndex = 0;
    var timer = null;
    var playing = !REDUCED;
    var INTERVAL = 2800;

    function setActive(index) {
      activeIndex = (index + stages.length) % stages.length;
      stages.forEach(function (stage, i) {
        var on = i === activeIndex;
        stage.classList.toggle('is-active', on);
        stage.setAttribute('aria-pressed', String(on));
      });
    }

    function stop() {
      playing = false;
      if (timer) { window.clearInterval(timer); timer = null; }
      if (toggleBtn) {
        toggleBtn.textContent = 'Автопрокрутка';
        toggleBtn.setAttribute('aria-pressed', 'false');
      }
    }

    function play() {
      if (REDUCED) return;
      playing = true;
      if (timer) window.clearInterval(timer);
      timer = window.setInterval(function () {
        if (document.hidden) return;
        setActive(activeIndex + 1);
      }, INTERVAL);
      if (toggleBtn) {
        toggleBtn.textContent = 'Остановить';
        toggleBtn.setAttribute('aria-pressed', 'true');
      }
    }

    stages.forEach(function (stage, i) {
      stage.addEventListener('click', function () { stop(); setActive(i); });
      stage.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          stop();
          setActive(i);
        }
      });
    });

    var prev = document.getElementById('otk-prev');
    var next = document.getElementById('otk-next');
    if (prev) prev.addEventListener('click', function () { stop(); setActive(activeIndex - 1); });
    if (next) next.addEventListener('click', function () { stop(); setActive(activeIndex + 1); });
    if (toggleBtn) toggleBtn.addEventListener('click', function () { playing ? stop() : play(); });

    matrix.addEventListener('mouseenter', function () {
      if (timer) { window.clearInterval(timer); timer = null; }
    });
    matrix.addEventListener('mouseleave', function () { if (playing) play(); });

    // Автопрокрутка только когда раздел «Производство» открыт
    document.addEventListener('rem:route', function (e) {
      if (e.detail === 'production') {
        if (playing) play();
      } else if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    });

    setActive(0);
    if (REDUCED) stop(); else play();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOtkStages);
  } else {
    initOtkStages();
  }
})();
