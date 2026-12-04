/**
 * ООО «Ремэнергомаш» — логика сайта.
 * Разделы: 1 маршруты и History API, 2 шапка, 3 анимации, 4 3D-сцена,
 * 5 аккордеоны и конструктор маршрута, 6 каталог оборудования,
 * 7 процесс сопровождения заказа, 8 форма ПТО, файлы и сопроводительный лист.
 * Сайт статический: файлы никуда не отправляются, в localStorage ничего не пишется.
 */
(function () {
  'use strict';

  /* ======================================================================
     0. ОБЩЕЕ
     ====================================================================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const FILE_RULES = {
    extensions: ['pdf', 'step', 'stp', 'dxf', 'dwg', 'cdw'],
    maxFiles: 10,
    maxBytes: 50 * 1024 * 1024
  };

  const state = {
    route: null,
    included: new Map(), // id -> название оборудования, добавленного в заявку
    routeSpec: null,     // предварительная спецификация из конструктора
    checklist: null,     // снимок чек-листа самопроверки документации
    files: [],
    fileSeq: 0
  };

  /* ======================================================================
     1. МАРШРУТЫ И HISTORY API
     ====================================================================== */
  const ROUTES = {
    '/': {
      id: 'home',
      title: 'Ремэнергомаш — механическая обработка металлов и промышленное оборудование, Барнаул',
      description: 'ООО «Ремэнергомаш», Барнаул: механическая обработка металлов, изготовление деталей, валов и узлов по чертежам заказчика, оборудование ТВЧ, ультразвуковое и электротермическое.'
    },
    '/machining': {
      id: 'machining',
      title: 'Механообработка по чертежам заказчика — Ремэнергомаш, Барнаул',
      description: 'Токарная и фрезерная обработка, зуборезные и шлицевые операции, шлифование, закалка ТВЧ и термообработка. Изготовление деталей, валов и узлов по чертежам заказчика.'
    },
    '/equipment': {
      id: 'equipment',
      title: 'Оборудование ТВЧ, ультразвуковое и электротермическое — Ремэнергомаш',
      description: 'Установки индукционного нагрева ТВЧ, электротермические комплексы, ультразвуковые ванны кавитационной очистки и ультразвуковые генераторы.'
    },
    '/production': {
      id: 'production',
      title: 'Производство и ОТК — Ремэнергомаш, Барнаул',
      description: 'Как строится работа с заказом: получение технического задания, согласование маршрута, производство и контроль, подготовка документации.'
    },
    '/contacts': {
      id: 'contacts',
      title: 'Контакты и ПТО — Ремэнергомаш, Барнаул',
      description: 'Телефон, адреса и реквизиты ООО «Ремэнергомаш». Форма обращения в ПТО и подготовка сопроводительного листа к чертежам.'
    }
  };
  const PATH_BY_ID = Object.keys(ROUTES).reduce((acc, p) => { acc[ROUTES[p].id] = p; return acc; }, {});

  function normalizePath(pathname) {
    let p = pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '');
    return p === '' ? '/' : p;
  }

  function setMeta(route) {
    document.title = route.title;
    const set = (sel, val) => { const el = $(sel); if (el) el.setAttribute('content', val); };
    set('meta[name="description"]', route.description);
    set('meta[property="og:title"]', route.title);
    set('meta[property="og:description"]', route.description);
  }

  function showRoute(path, options) {
    const opts = options || {};
    const known = Object.prototype.hasOwnProperty.call(ROUTES, path);
    const finalPath = known ? path : '/';
    const route = ROUTES[finalPath];
    const changed = state.route !== route.id;

    if (changed) {
      $$('.view').forEach((view) => {
        const active = view.getAttribute('data-route') === route.id;
        view.hidden = !active;
        view.classList.remove('is-entering');
      });
      const view = $('#view-' + route.id);
      state.route = route.id;
      onRouteChange(route.id, view);
    }
    setMeta(route);
    updateNav();

    if (!known) history.replaceState({}, '', '/');
    return { finalPath, changed };
  }

  function navigate(url, opts) {
    const options = opts || {};
    const target = new URL(url, location.origin);
    const path = normalizePath(target.pathname);
    const known = Object.prototype.hasOwnProperty.call(ROUTES, path);
    const finalPath = known ? path : '/';
    const full = finalPath + (known ? target.hash : '');
    const current = normalizePath(location.pathname) + location.hash;
    if (!options.replace && full !== current) history.pushState({}, '', full);
    else if (options.replace) history.replaceState({}, '', full);

    const result = showRoute(finalPath);
    const hash = known ? target.hash : '';
    if (hash && $(hash)) {
      requestAnimationFrame(() => scrollToElement($(hash)));
    } else if (result.changed || options.forceTop) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    if (result.changed) focusMain();
  }

  function focusMain() {
    const main = $('#main');
    if (main) main.focus({ preventScroll: true });
  }

  function scrollToElement(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function initRouter() {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const cta = e.target.closest('[data-cta="drawing"]');
      if (cta && openDrawingDialog()) { e.preventDefault(); return; }
      const link = e.target.closest('a[data-link]');
      if (link) {
        e.preventDefault();
        navigate(link.getAttribute('href'));
        return;
      }
      const anchor = e.target.closest('a[data-anchor], .ops-nav a');
      if (anchor) {
        const hash = anchor.getAttribute('href');
        const target = hash && hash.charAt(0) === '#' ? $(hash) : null;
        if (target) {
          e.preventDefault();
          history.replaceState({}, '', normalizePath(location.pathname) + hash);
          scrollToElement(target);
        }
      }
    });
    window.addEventListener('popstate', () => {
      const path = normalizePath(location.pathname);
      const result = showRoute(path);
      if (result.changed) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (location.hash && $(location.hash)) requestAnimationFrame(() => scrollToElement($(location.hash)));
    });
  }

  /* ======================================================================
     2. ШАПКА И НАВИГАЦИЯ
     ====================================================================== */
  function updateNav() {
    const nav = $('#primary-nav');
    const indicator = $('#nav-indicator');
    let activeLink = null;
    $$('a[data-route]', nav).forEach((a) => {
      const active = a.getAttribute('data-route') === state.route;
      if (active) { a.setAttribute('aria-current', 'page'); activeLink = a; } else { a.removeAttribute('aria-current'); }
    });
    if (indicator && activeLink && activeLink.offsetWidth) {
      indicator.style.width = activeLink.offsetWidth + 'px';
      indicator.style.transform = 'translateX(' + activeLink.offsetLeft + 'px)';
    }
    closeMenu();
  }

  function closeMenu() {
    const nav = $('#primary-nav');
    const toggle = $('#menu-toggle');
    if (!nav || !toggle) return;
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  function initMenu() {
    const nav = $('#primary-nav');
    const toggle = $('#menu-toggle');
    toggle.addEventListener('click', () => {
      const open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { closeMenu(); toggle.focus(); }
    });
    window.addEventListener('resize', () => { updateNav(); });
  }

  /* ======================================================================
     3. АНИМАЦИИ (GSAP с запасным CSS-вариантом, содержимое видно всегда)
     ====================================================================== */
  const hasGsap = () => typeof window.gsap !== 'undefined';
  const revealedViews = new Set();

  function animateViewEnter(view) {
    if (reducedMotion) return;
    const items = $$('.band-main > *, .page-band .lead, .seg', view);
    if (hasGsap() && items.length) {
      document.documentElement.classList.add('gsap-on');
      window.gsap.fromTo(items, { y: 28, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.06, clearProps: 'transform,opacity'
      });
      setTimeout(() => window.gsap.set(items, { clearProps: 'opacity,transform' }), 2000);
    } else {
      view.classList.add('is-entering');
      setTimeout(() => view.classList.remove('is-entering'), 600);
    }
  }

  function setupScrollReveal(view) {
    if (reducedMotion || revealedViews.has(view.id) || !('IntersectionObserver' in window)) return;
    revealedViews.add(view.id);
    const targets = $$('[data-reveal]', view).filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.9);
    if (!targets.length) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
        setTimeout(() => entry.target.classList.remove('reveal-pending', 'is-in'), 800);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    targets.forEach((el) => { el.classList.add('reveal-pending'); observer.observe(el); });
    // Страховка: ничего не должно остаться скрытым
    setTimeout(() => {
      $$('.reveal-pending', view).forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
      });
    }, 3000);
  }

  function drawSchemeLines(panel) {
    if (reducedMotion || !hasGsap() || !panel) return;
    const lines = $$('.ln-bus, .ln-water, .ln-heat', panel).filter((el) => typeof el.getTotalLength === 'function');
    lines.forEach((el) => {
      let len = 0;
      try { len = el.getTotalLength(); } catch (err) { return; }
      if (!len) return;
      window.gsap.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, {
        strokeDashoffset: 0, duration: 0.9, ease: 'power2.out',
        onComplete: () => window.gsap.set(el, { clearProps: 'strokeDasharray,strokeDashoffset' })
      });
    });
  }

  /* ======================================================================
     4. 3D-СЦЕНА (создаётся один раз)
     ====================================================================== */
  let scene = null;

  function initScene() {
    const container = $('#scene-container');
    if (!container) return;
    if (!window.RemScene) {
      container.innerHTML = '<div class="scene-fallback"><p>Интерактивная модель недоступна: не загрузился скрипт сцены.</p></div>';
      return;
    }
    const lite = window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 700 ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    scene = window.RemScene.init(container, { lite: Boolean(lite), onSelect: handlePartSelect });
    if (scene && scene.setLabels) {
      scene.setLabels($$('.part-label').map((el) => ({ part: el.getAttribute('data-part'), el })));
    }
  }

  /* ======================================================================
     4b. ПРОКРУТКА ГЛАВНОЙ: история узла, цепочка операций, индекс направлений.
     Прогресс считает ScrollTrigger (если загрузился) или собственный обработчик scroll.
     ====================================================================== */
  const smoothstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const mobileQuery = window.matchMedia('(max-width: 991px)');
  const linePct = () => (mobileQuery.matches ? 78 : 50); // линия чтения: по центру видимой области текста

  function applyStory(p) {
    if (state.route !== 'home') return;
    const progress = clamp01(p);
    const explode = smoothstep(0.08, 0.24, progress) - smoothstep(0.76, 0.92, progress);
    const cad = progress >= 0.5 && progress < 0.78;
    if (scene && scene.setStory) scene.setStory({ explode, cad, yaw: progress * 0.9 });
    const idx = Math.min(3, Math.floor(progress * 4));
    $$('#story-steps .story-step').forEach((el, i) => el.classList.toggle('is-active', i === idx));
  }

  function applyChain(p) {
    if (state.route !== 'home' || reducedMotion) return;
    const chain = $('#chain');
    const items = $$('li', chain);
    const progress = clamp01(p);
    chain.style.setProperty('--p', progress.toFixed(3));
    chain.classList.add('has-progress');
    items.forEach((li, i) => li.classList.toggle('is-passed', progress >= i / (items.length - 1) - 0.001));
  }

  const ownWatchers = [];
  let scrollTicking = false;
  function runOwnWatchers() {
    scrollTicking = false;
    if (state.route !== 'home') return;
    const vh = window.innerHeight;
    ownWatchers.forEach((w) => w.cb(w.calc(w.el.getBoundingClientRect(), vh)));
  }
  function scheduleWatchers() {
    if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(runOwnWatchers); }
  }

  function initHomeScroll() {
    const story = $('#story');
    const chain = $('#chain');
    if (!story || !chain) return;
    let usingScrollTrigger = false;
    if (hasGsap() && window.ScrollTrigger) {
      try {
        window.gsap.registerPlugin(window.ScrollTrigger);
        window.ScrollTrigger.create({
          trigger: story, start: () => 'top ' + linePct() + '%', end: () => 'bottom ' + linePct() + '%',
          invalidateOnRefresh: true, onUpdate: (self) => applyStory(self.progress), onRefresh: (self) => applyStory(self.progress)
        });
        window.ScrollTrigger.create({
          trigger: chain, start: 'top 85%', end: 'top 40%',
          onUpdate: (self) => applyChain(self.progress), onRefresh: (self) => applyChain(self.progress)
        });
        usingScrollTrigger = true;
      } catch (err) { usingScrollTrigger = false; }
    }
    if (!usingScrollTrigger) {
      ownWatchers.push({ el: story, calc: (r, vh) => (vh * linePct() / 100 - r.top) / r.height, cb: applyStory });
      ownWatchers.push({ el: chain, calc: (r, vh) => (vh * 0.85 - r.top) / (vh * 0.45), cb: applyChain });
      window.addEventListener('scroll', scheduleWatchers, { passive: true });
    }
    window.addEventListener('resize', () => {
      if (usingScrollTrigger) window.ScrollTrigger.refresh(); else scheduleWatchers();
    });
    mobileQuery.addEventListener('change', () => { if (usingScrollTrigger) window.ScrollTrigger.refresh(); else scheduleWatchers(); });
    state.scrollDriver = usingScrollTrigger ? 'scrolltrigger' : 'own';
  }

  function syncHomeScroll() {
    if (window.ScrollTrigger && state.scrollDriver === 'scrolltrigger') window.ScrollTrigger.refresh();
    else scheduleWatchers();
  }



  /* ======================================================================
     4d. КАРТОЧКА ВЫБРАННОЙ ДЕТАЛИ (клик по детали в 3D или по строке легенды)
     Тексты описывают операции, которые предприятие заявляет по чертежам заказчика, без станков и цифр.
     ====================================================================== */
  const PARTS = {
    sleeve: {
      no: 'Деталь 1 из 5', title: 'Обойма',
      text: 'Корпусная деталь подшипникового узла. Изготавливается по чертежу заказчика токарной и фрезерной обработкой, посадочные поверхности при необходимости шлифуются.',
      link: '/machining#op-parts', label: 'Перейти: Механообработка'
    },
    shaft: {
      no: 'Деталь 2 из 5', title: 'Вал шлицевой',
      text: 'Вал со шлицевым участком. Токарная обработка и шлицевые операции по чертежу заказчика, при необходимости закалка ТВЧ и шлифование.',
      link: '/machining#op-gear', label: 'Перейти: Механообработка'
    },
    gear: {
      no: 'Деталь 3 из 5', title: 'Зубчатое колесо',
      text: 'Зубчатый венец формируется зуборезными операциями по параметрам чертежа заказчика. Нужная термообработка определяется чертежом.',
      link: '/machining#op-gear', label: 'Перейти: Механообработка'
    },
    inductor: {
      no: 'Деталь 4 из 5', title: 'Индуктор ТВЧ',
      text: 'Индуктор нагревает деталь токами высокой частоты: на этом основана поверхностная закалка ТВЧ. Предприятие выполняет закалку ТВЧ и производит оборудование ТВЧ.',
      link: '/equipment', label: 'Перейти: Оборудование ТВЧ и УЗ'
    },
    flange: {
      no: 'Деталь 5 из 5', title: 'Прижимной фланец',
      text: 'Прижимная деталь типа тела вращения. Изготавливается токарной и фрезерной обработкой по чертежу заказчика.',
      link: '/machining#op-turning', label: 'Перейти: Механообработка'
    }
  };

  function handlePartSelect(key) {
    const card = $('#part-card');
    if (!card) return;
    const info = key ? PARTS[key] : null;
    if (!info) { card.hidden = true; return; }
    $('#part-card-no').textContent = info.no;
    $('#part-card-title').textContent = info.title;
    $('#part-card-text').textContent = info.text;
    const link = $('#part-card-link');
    link.setAttribute('href', info.link);
    link.textContent = info.label;
    card.hidden = false;
  }

  function pickPart(key) {
    if (scene && scene.selectPart) scene.selectPart(key); else handlePartSelect(key);
  }

  function closePartCard() {
    if (scene && scene.selectPart) scene.selectPart(null);
    handlePartSelect(null);
  }

  function initPartCard() {
    $('#part-card-close').addEventListener('click', closePartCard);
    $$('[data-part-pick]').forEach((btn) => btn.addEventListener('click', () => pickPart(btn.getAttribute('data-part-pick'))));
    document.addEventListener('keydown', (e) => {
      const dlg = $('#drawing-dialog');
      if (e.key === 'Escape' && !$('#part-card').hidden && !(dlg && dlg.open)) closePartCard();
    });
  }

  /* ======================================================================
     4c. ОКНО «ПЕРЕДАТЬ ЧЕРТЁЖ» (нативный <dialog>: фокус, Esc и возврат фокуса работают сами)
     ====================================================================== */
  function openDrawingDialog() {
    const dlg = $('#drawing-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') return false; // без поддержки: обычный переход по ссылке
    if (dlg.open) return true;
    closeMenu();
    dlg.showModal();
    document.documentElement.classList.add('has-dialog');
    return true;
  }

  function initDialog() {
    const dlg = $('#drawing-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const close = () => { if (dlg.open) dlg.close(); };
    $('#dlg-close').addEventListener('click', close);
    $('#dlg-cancel').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => document.documentElement.classList.remove('has-dialog'));
    $('[data-dialog-go]', dlg).addEventListener('click', close);
  }

  /* ======================================================================
     5. АККОРДЕОНЫ МЕХАНООБРАБОТКИ И КОНСТРУКТОР МАРШРУТА
     ====================================================================== */
  const OP_NAMES = {
    turning: 'Токарная и фрезерная обработка',
    gear: 'Зуборезные и шлицевые операции',
    heat: 'Закалка ТВЧ и термообработка',
    grinding: 'Круглая и плоская шлифовка'
  };
  const OP_ORDER = ['turning', 'gear', 'heat', 'grinding'];

  function setAccordion(op, open) {
    const article = $('.op[data-op="' + op + '"]');
    if (!article) return;
    const trigger = $('.acc-trigger', article);
    const panel = $('.acc-panel', article);
    panel.classList.toggle('is-open', open);
    if (open) panel.removeAttribute('inert'); else panel.setAttribute('inert', '');
    trigger.setAttribute('aria-expanded', String(open));
    $('.acc-label', trigger).textContent = open ? 'Свернуть' : 'Подробнее';
  }

  function initAccordions() {
    $$('.op').forEach((article) => {
      const op = article.getAttribute('data-op');
      $('.acc-trigger', article).addEventListener('click', (e) => {
        setAccordion(op, e.currentTarget.getAttribute('aria-expanded') !== 'true');
      });
      $('.js-collapse', article).addEventListener('click', () => {
        setAccordion(op, false);
        const trigger = $('.acc-trigger', article);
        trigger.focus({ preventScroll: true });
        scrollToElement(article);
      });
      $('.js-spec', article).addEventListener('click', () => {
        const box = $('#route-form input[name="ops"][value="' + op + '"]');
        if (box) { box.checked = true; renderSpec(); }
        scrollToElement($('#route-builder'));
        const material = $('#rb-material');
        setTimeout(() => material.focus({ preventScroll: true }), 400);
      });
    });
  }

  function initOpsSpy() {
    if (!('IntersectionObserver' in window)) return;
    const links = $$('.ops-nav a');
    const mark = (key) => links.forEach((a) => a.classList.toggle('is-current', a.getAttribute('data-op') === key));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) mark(entry.target.getAttribute('data-op') || 'builder');
      });
    }, { rootMargin: '-25% 0px -60% 0px' });
    $$('.op').forEach((el) => observer.observe(el));
    const builder = $('#route-builder');
    builder.setAttribute('data-op', 'builder');
    observer.observe(builder);
    const calc = $('#mass-calc');
    if (calc) { calc.setAttribute('data-op', 'calc'); observer.observe(calc); }
    mark('turning');
  }

  function currentSpec() {
    const form = $('#route-form');
    const ops = OP_ORDER.filter((k) => $('input[name="ops"][value="' + k + '"]', form).checked);
    return {
      material: $('#rb-material').value,
      ops,
      type: $('#rb-type').value,
      series: $('#rb-series').value
    };
  }

  function renderSpec() {
    const spec = currentSpec();
    const box = $('#rb-result');
    const send = $('#rb-send');
    if (!spec.ops.length) {
      box.innerHTML = '<p class="spec-empty">Отметьте хотя бы одну операцию. Здесь появится последовательность операций для заявки.</p>';
      send.disabled = true;
      return;
    }
    send.disabled = false;
    const list = spec.ops.map((k) => '<li>' + OP_NAMES[k] + '</li>').join('');
    box.innerHTML =
      '<table class="spec-table"><tbody>' +
      '<tr><th scope="row">Материал</th><td>' + (spec.material ? escapeHtml(spec.material) : 'Не выбран') + '</td></tr>' +
      '<tr><th scope="row">Операции</th><td><ol class="spec-ops">' + list + '</ol></td></tr>' +
      '<tr><th scope="row">Тип обработки</th><td>' + escapeHtml(spec.type) + '</td></tr>' +
      '<tr><th scope="row">Серийность</th><td>' + escapeHtml(spec.series) + '</td></tr>' +
      '</tbody></table>' +
      '<p class="spec-note">Последовательность условная. Окончательный маршрут согласуется с ПТО по чертежу.</p>';
  }

  function initBuilder() {
    const form = $('#route-form');
    form.addEventListener('change', renderSpec);
    form.addEventListener('reset', () => setTimeout(renderSpec, 0));
    $('#rb-send').addEventListener('click', () => {
      state.routeSpec = currentSpec();
      const dir = $('#f-direction');
      if (!dir.value) dir.value = 'Механообработка по чертежам заказчика';
      renderExtras();
      navigate('/contacts');
    });
    renderSpec();
  }


  /* ======================================================================
     5b. КАЛЬКУЛЯТОР ТЕОРЕТИЧЕСКОЙ МАССЫ ЗАГОТОВКИ
     Справочные плотности, масса по геометрии профиля без припусков и допусков на прокат.
     ====================================================================== */
  const DENSITY = { steel: 7.85, stainless: 7.9, brass: 8.5, titanium: 4.5, aluminium: 2.7 }; // г/см³
  const MATERIAL_NAMES = { steel: 'конструкционная сталь', stainless: 'нержавеющая сталь', brass: 'латунь', titanium: 'титан', aluminium: 'алюминий' };
  const PROFILES = {
    round: { name: 'круг (вал)', dims: ['d', 'l'] },
    tube: { name: 'труба', dims: ['d', 't', 'l'] },
    hex: { name: 'шестигранник', dims: ['s', 'l'] },
    plate: { name: 'плита, лист', dims: ['a', 'b', 'h'] }
  };
  let calcLine = null;

  const ruNumber = (n, digits) => n.toFixed(digits).replace('.', ',');
  const ruDim = (n) => String(Number(n.toFixed(2))).replace('.', ',');
  const ruMass = (kg) => (kg >= 100 ? ruNumber(kg, 1) : kg >= 1 ? ruNumber(kg, 2) : ruNumber(kg, 3));

  function parsePositive(text) {
    const v = String(text).trim().replace(',', '.');
    if (v === '') return { empty: true };
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? { value: n } : { invalid: true };
  }

  function calcMass(profile, v) {
    // объём в мм³
    if (profile === 'round') return (Math.PI / 4) * v.d * v.d * v.l;
    if (profile === 'tube') return Math.PI * v.t * (v.d - v.t) * v.l;
    if (profile === 'hex') return (Math.sqrt(3) / 2) * v.s * v.s * v.l;
    return v.a * v.b * v.h;
  }

  function describeBlank(profile, v) {
    if (profile === 'round') return 'круг (вал) Ø' + ruDim(v.d) + ' × ' + ruDim(v.l) + ' мм';
    if (profile === 'tube') return 'труба Ø' + ruDim(v.d) + ' × ' + ruDim(v.t) + ' мм, длина ' + ruDim(v.l) + ' мм';
    if (profile === 'hex') return 'шестигранник S' + ruDim(v.s) + ', длина ' + ruDim(v.l) + ' мм';
    return 'плита ' + ruDim(v.a) + ' × ' + ruDim(v.b) + ' × ' + ruDim(v.h) + ' мм';
  }

  function renderCalc() {
    const profile = $('#calc-profile').value;
    const material = $('#calc-material').value;
    const needed = PROFILES[profile].dims;
    $$('#calc-form [data-dim]').forEach((el) => { el.hidden = needed.indexOf(el.getAttribute('data-dim')) === -1; });

    const result = $('#calc-result');
    const send = $('#calc-send');
    const errorBox = $('#calc-error');
    const values = {};
    let missing = false;
    let error = '';
    needed.forEach((k) => {
      const parsed = parsePositive($('#calc-' + k).value);
      if (parsed.empty) missing = true;
      else if (parsed.invalid) error = 'Введите положительное число, например 50 или 12,5.';
      else values[k] = parsed.value;
    });
    const qtyRaw = $('#calc-qty').value.trim();
    const qty = Number(qtyRaw);
    if (qtyRaw === '' || !Number.isInteger(qty) || qty < 1 || qty > 100000) error = error || 'Количество — целое число от 1 до 100 000.';
    if (!error && !missing && profile === 'tube' && values.t >= values.d / 2) error = 'Толщина стенки должна быть меньше половины диаметра.';

    errorBox.textContent = error;
    calcLine = null;
    send.disabled = true;
    if (error || missing) {
      result.innerHTML = '<p class="calc-empty">' + (error ? 'Исправьте значения, чтобы увидеть массу.' : 'Введите размеры, чтобы увидеть массу.') + '</p>';
      return;
    }
    const volumeMm3 = calcMass(profile, values);
    const density = DENSITY[material];
    const massKg = volumeMm3 * density / 1e6;
    const total = massKg * qty;
    let html = '<p class="calc-mass">' + ruMass(massKg) + ' кг</p><dl class="calc-lines">' +
      '<div><dt>Заготовка</dt><dd>' + escapeHtml(describeBlank(profile, values)) + '</dd></div>' +
      '<div><dt>Материал</dt><dd>' + MATERIAL_NAMES[material] + '</dd></div>' +
      '<div><dt>Плотность (справочная)</dt><dd>' + ruNumber(density, 2) + ' г/см³</dd></div>' +
      '<div><dt>Объём</dt><dd>' + ruNumber(volumeMm3 / 1000, 1) + ' см³</dd></div>';
    if (qty > 1) html += '<div><dt>Количество</dt><dd>' + qty + ' шт</dd></div><div><dt>Общая масса</dt><dd>' + ruMass(total) + ' кг</dd></div>';
    result.innerHTML = html + '</dl>';
    calcLine = 'Заготовка: ' + describeBlank(profile, values) + ', ' + MATERIAL_NAMES[material] + ', ' + qty + ' шт; теоретическая масса одной заготовки ' +
      ruMass(massKg) + ' кг' + (qty > 1 ? ', общая ' + ruMass(total) + ' кг' : '') + ' (справочная плотность ' + ruNumber(density, 2) + ' г/см³, без припусков).';
    send.disabled = false;
  }

  function initCalc() {
    const form = $('#calc-form');
    form.addEventListener('input', () => { $('#calc-status').textContent = ''; renderCalc(); });
    form.addEventListener('change', renderCalc);
    form.addEventListener('reset', () => setTimeout(() => { $('#calc-status').textContent = ''; renderCalc(); }, 0));
    $('#calc-send').addEventListener('click', () => {
      if (!calcLine) return;
      const task = $('#f-task');
      if (task.value.indexOf(calcLine) === -1) task.value = task.value.trim() ? task.value.replace(/\s+$/, '') + '\n' + calcLine : calcLine;
      setFieldError(task, '');
      const status = $('#calc-status');
      status.classList.remove('is-error');
      status.innerHTML = 'Строка добавлена в описание задачи формы ПТО. <button type="button" class="link-btn calc-status-link" id="calc-open">Открыть форму</button>';
      $('#calc-open').addEventListener('click', () => {
        navigate('/contacts');
        setTimeout(() => task.focus({ preventScroll: true }), 50);
      });
    });
    renderCalc();
  }

  /* ======================================================================
     6. КАТАЛОГ ОБОРУДОВАНИЯ
     ====================================================================== */
  const DIRECTION_BY_PREFIX = {
    tvch: 'Оборудование ТВЧ',
    eterm: 'Электротермическое оборудование',
    uz: 'Ультразвуковое оборудование',
    hf: 'Высокочастотное оборудование'
  };

  function selectCategory(tab, focus) {
    const tabs = $$('#eq-tabs [role="tab"]');
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    $$('.eq-panel').forEach((p) => { p.hidden = p.id !== tab.getAttribute('aria-controls'); });
    if (focus) tab.focus();
    drawSchemeLines($('#' + tab.getAttribute('aria-controls')));
  }

  function syncIncludeButtons() {
    $$('.js-include').forEach((btn) => {
      const on = state.included.has(btn.getAttribute('data-item'));
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'Убрать из заявки' : 'Включить в заявку ПТО';
    });
  }

  function initEquipment() {
    const tabs = $$('#eq-tabs [role="tab"]');
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectCategory(tab, false));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); selectCategory(next, true); }
      });
    });
    $$('.js-include').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-item');
        if (state.included.has(id)) {
          state.included.delete(id);
        } else {
          state.included.set(id, btn.getAttribute('data-title'));
          const dir = $('#f-direction');
          const label = DIRECTION_BY_PREFIX[id.split('-')[0]];
          if (!dir.value && label) dir.value = label;
        }
        syncIncludeButtons();
        renderExtras();
      });
    });
  }

  /* ======================================================================
     7. ПРОЦЕСС СОПРОВОЖДЕНИЯ ЗАКАЗА (4 этапа, автопоказ с остановкой)
     ====================================================================== */
  const STEP_MS = 2800;
  let stepIndex = 0;
  let stepTimer = null;
  let stepPaused = reducedMotion;

  function showStep(i) {
    stepIndex = i;
    $$('#otk-steps .step-btn').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-step')) === i)));
    $$('#otk-details .step-detail').forEach((d) => { d.hidden = Number(d.getAttribute('data-step')) !== i; });
    const bar = $('#otk-bar');
    bar.style.transition = 'none';
    bar.style.width = '0';
    if (!stepPaused && !reducedMotion) {
      void bar.offsetWidth;
      bar.style.transition = 'width ' + STEP_MS + 'ms linear';
      bar.style.width = '100%';
    } else {
      bar.style.width = ((i + 1) / 4 * 100) + '%';
    }
  }

  function stopStepTimer() {
    if (stepTimer) { clearInterval(stepTimer); stepTimer = null; }
  }

  function startStepTimer() {
    stopStepTimer();
    if (stepPaused || reducedMotion || state.route !== 'production' || document.hidden) return;
    showStep(stepIndex);
    stepTimer = setInterval(() => showStep((stepIndex + 1) % 4), STEP_MS);
  }

  function updateToggleLabel() {
    $('#otk-toggle').textContent = stepPaused ? 'Запустить показ' : 'Остановить показ';
  }

  function initProcess() {
    $$('#otk-steps .step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        stepPaused = true;
        stopStepTimer();
        updateToggleLabel();
        showStep(Number(btn.getAttribute('data-step')));
      });
    });
    $('#otk-toggle').addEventListener('click', () => {
      stepPaused = !stepPaused;
      updateToggleLabel();
      if (stepPaused) { stopStepTimer(); showStep(stepIndex); } else { startStepTimer(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopStepTimer(); else startStepTimer();
    });
    updateToggleLabel();
    showStep(0);
  }


  /* ======================================================================
     7b. ЧЕК-ЛИСТ САМОПРОВЕРКИ ДОКУМЕНТАЦИИ (состояние хранится только в памяти страницы)
     ====================================================================== */
  function checklistItems() {
    return $$('#kd-list .kd-item').map((label) => {
      const title = $('strong', label).textContent.trim();
      const detail = $('span', label).textContent.replace(title, '').trim();
      return { title, detail, done: $('input', label).checked };
    });
  }

  function updateChecklist() {
    const items = checklistItems();
    const done = items.filter((i) => i.done).length;
    const total = items.length;
    $('#kd-count').textContent = 'Готово ' + done + ' из ' + total;
    const bar = $('#kd-bar');
    bar.setAttribute('aria-valuenow', String(done));
    bar.style.setProperty('--p', (done / total).toFixed(3));
    $('#kd-hint').textContent = done === 0 ? 'Отметьте пункты, которые уже подготовлены.'
      : done === total ? 'Все пункты отмечены. Документацию можно передавать в ПТО.'
      : 'Осталось отметить: ' + (total - done) + '.';
    $('#kd-send').disabled = done === 0;
  }

  function initChecklist() {
    $$('#kd-list input').forEach((box) => box.addEventListener('change', updateChecklist));
    $('#kd-reset').addEventListener('click', () => { $$('#kd-list input').forEach((b) => { b.checked = false; }); updateChecklist(); });
    $('#kd-send').addEventListener('click', () => {
      const items = checklistItems();
      state.checklist = { items, done: items.filter((i) => i.done).length, total: items.length };
      renderExtras();
      navigate('/contacts');
    });
    updateChecklist();
  }

  /* ======================================================================
     8. КОНТАКТЫ, ФОРМА ПТО, ФАЙЛЫ, СОПРОВОДИТЕЛЬНЫЙ ЛИСТ
     ====================================================================== */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' Б';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace('.', ',') + ' КБ';
    return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' МБ';
  }

  function initCopyRequisites() {
    const btn = $('#copy-req');
    const status = $('#copy-status');
    btn.addEventListener('click', async () => {
      const text = $('#req-text').textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        status.classList.remove('is-error');
        status.textContent = 'Реквизиты скопированы.';
      } catch (err) {
        status.classList.add('is-error');
        status.textContent = 'Не удалось скопировать автоматически. Выделите реквизиты на странице и скопируйте вручную.';
      }
      setTimeout(() => { status.textContent = ''; }, 4000);
    });
  }

  /* --- добавленное в заявку (оборудование, спецификация) --- */
  function renderExtras() {
    const box = $('#attached-extras');
    const rows = [];
    state.included.forEach((title, id) => {
      rows.push('<li><span>' + escapeHtml(title) + '</span><button type="button" class="link-btn" data-remove-item="' + id + '" aria-label="Убрать из заявки: ' + escapeHtml(title) + '">Убрать</button></li>');
    });
    if (state.routeSpec) {
      const names = state.routeSpec.ops.map((k) => OP_NAMES[k]).join(', ');
      rows.push('<li><span>Спецификация маршрута: ' + escapeHtml(names) + '</span><button type="button" class="link-btn" data-remove-spec="1" aria-label="Убрать спецификацию маршрута из заявки">Убрать</button></li>');
    }
    if (state.checklist) {
      rows.push('<li><span>Самопроверка документации: готово ' + state.checklist.done + ' из ' + state.checklist.total + '</span><button type="button" class="link-btn" data-remove-check="1" aria-label="Убрать самопроверку документации из заявки">Убрать</button></li>');
    }
    if (!rows.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<h3>Добавлено в заявку</h3><ul>' + rows.join('') + '</ul>';
  }

  /* --- файлы --- */
  function extOf(name) {
    const i = name.lastIndexOf('.');
    return i > -1 ? name.slice(i + 1).toLowerCase() : '';
  }

  function validateFile(file) {
    const ext = extOf(file.name);
    if (!FILE_RULES.extensions.includes(ext)) return 'Формат не поддерживается. Допустимы PDF, STEP, STP, DXF, DWG, CDW.';
    if (file.size === 0) return 'Файл пустой.';
    if (file.size > FILE_RULES.maxBytes) return 'Файл больше 50 МБ.';
    return null;
  }

  function addFiles(fileList) {
    const messages = [];
    Array.from(fileList).forEach((file) => {
      if (state.files.some((f) => f.name === file.name && f.size === file.size)) {
        messages.push('Файл «' + file.name + '» уже в списке.');
        return;
      }
      const error = validateFile(file);
      if (!error && state.files.filter((f) => !f.error).length >= FILE_RULES.maxFiles) {
        messages.push('Достигнут лимит в ' + FILE_RULES.maxFiles + ' файлов. Файл «' + file.name + '» не добавлен.');
        return;
      }
      state.files.push({ id: ++state.fileSeq, file, name: file.name, ext: extOf(file.name), size: file.size, error });
    });
    $('#e-files').textContent = messages.join(' ');
    renderFiles();
  }

  function renderFiles() {
    const list = $('#file-list');
    list.innerHTML = state.files.map((f) => {
      const stateText = f.error ? f.error : 'Проверка пройдена: формат и размер допустимы.';
      return '<li class="file-item' + (f.error ? ' is-bad' : '') + '" data-file="' + f.id + '">' +
        '<span class="file-name">' + escapeHtml(f.name) + '</span>' +
        '<span class="file-meta">Формат: ' + (f.ext ? escapeHtml(f.ext.toUpperCase()) : 'не определён') + ', размер: ' + formatSize(f.size) + '</span>' +
        '<span class="file-state">' + escapeHtml(stateText) + '</span>' +
        '<button type="button" class="btn btn-secondary" data-remove-file="' + f.id + '" aria-label="Удалить файл ' + escapeHtml(f.name) + '">Удалить</button>' +
        '</li>';
    }).join('');
    const valid = state.files.filter((f) => !f.error);
    $('#manifest').hidden = valid.length === 0;
    $('#manifest-body').innerHTML = valid.map((f, i) =>
      '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(f.name) + '</td><td>' + escapeHtml(f.ext.toUpperCase()) + '</td><td>' + formatSize(f.size) + '</td></tr>'
    ).join('');
  }

  function initFiles() {
    const input = $('#file-input');
    const zone = $('#dropzone');
    input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove('is-over'); }));
    zone.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
    $('#file-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-file]');
      if (!btn) return;
      const id = Number(btn.getAttribute('data-remove-file'));
      state.files = state.files.filter((f) => f.id !== id);
      $('#e-files').textContent = '';
      renderFiles();
      input.focus();
    });
    $('#attached-extras').addEventListener('click', (e) => {
      const item = e.target.closest('[data-remove-item]');
      if (item) { state.included.delete(item.getAttribute('data-remove-item')); syncIncludeButtons(); renderExtras(); return; }
      if (e.target.closest('[data-remove-spec]')) { state.routeSpec = null; renderExtras(); return; }
      if (e.target.closest('[data-remove-check]')) { state.checklist = null; renderExtras(); }
    });
  }

  /* --- проверка полей --- */
  function isContactValid(value) {
    const v = value.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return true;
    return /^[+\d\s()\-]+$/.test(v) && v.replace(/\D/g, '').length >= 10;
  }

  function setFieldError(field, message) {
    const err = $('#e-' + field.getAttribute('name'));
    if (err) err.textContent = message || '';
    if (message) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
  }

  function validateForm() {
    const f = {
      direction: $('#f-direction'), org: $('#f-org'), person: $('#f-person'), contact: $('#f-contact'), task: $('#f-task')
    };
    const errors = [];
    const check = (field, bad, msg) => { setFieldError(field, bad ? msg : ''); if (bad) errors.push(field); };
    check(f.direction, !f.direction.value, 'Выберите направление обращения.');
    check(f.org, !f.org.value.trim(), 'Укажите название организации.');
    check(f.person, !f.person.value.trim(), 'Укажите контактное лицо.');
    if (!f.contact.value.trim()) check(f.contact, true, 'Укажите телефон или электронную почту.');
    else check(f.contact, !isContactValid(f.contact.value), 'Проверьте формат: телефон не короче 10 цифр или адрес вида name@example.ru.');
    check(f.task, !f.task.value.trim(), 'Опишите задачу.');
    const badFiles = state.files.some((x) => x.error);
    if (badFiles) {
      $('#e-files').textContent = 'Удалите файлы с ошибками или замените их допустимыми.';
      errors.push($('#file-input'));
    }
    return { errors, f };
  }

  /* --- сопроводительный лист --- */
  function buildSheet(f) {
    const now = new Date();
    const date = now.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const valid = state.files.filter((x) => !x.error);
    const L = [];
    L.push('СОПРОВОДИТЕЛЬНЫЙ ЛИСТ');
    L.push('Передача технической документации в ПТО ООО «Ремэнергомаш»');
    L.push('');
    L.push('Дата формирования: ' + date);
    L.push('');
    L.push('ОТПРАВИТЕЛЬ');
    L.push('Организация: ' + f.org.value.trim());
    L.push('Контактное лицо: ' + f.person.value.trim());
    L.push('Телефон или почта: ' + f.contact.value.trim());
    L.push('');
    L.push('НАПРАВЛЕНИЕ ОБРАЩЕНИЯ');
    L.push(f.direction.value);
    L.push('');
    L.push('ОПИСАНИЕ ЗАДАЧИ');
    L.push(f.task.value.trim());
    L.push('');
    if (state.included.size) {
      L.push('ОБОРУДОВАНИЕ ИЗ КАТАЛОГА');
      state.included.forEach((title) => L.push('- ' + title));
      L.push('');
    }
    if (state.routeSpec) {
      const s = state.routeSpec;
      L.push('ПРЕДВАРИТЕЛЬНАЯ СПЕЦИФИКАЦИЯ МАРШРУТА');
      L.push('Материал: ' + (s.material || 'не выбран'));
      L.push('Операции:');
      s.ops.forEach((k, i) => L.push('  ' + (i + 1) + '. ' + OP_NAMES[k]));
      L.push('Тип обработки: ' + s.type);
      L.push('Серийность: ' + s.series);
      L.push('Материал выбран из демонстрационного списка формы и не подтверждает возможности производства.');
      L.push('');
    }
    if (state.checklist) {
      L.push('САМОПРОВЕРКА ДОКУМЕНТАЦИИ ЗАКАЗЧИКОМ (готово ' + state.checklist.done + ' из ' + state.checklist.total + ')');
      state.checklist.items.forEach((i) => L.push((i.done ? '[x] ' : '[ ] ') + i.title + '. ' + i.detail));
      L.push('Самопроверку выполнил заказчик, она не является проверкой документации предприятием.');
      L.push('');
    }
    L.push('ПРИЛАГАЕМЫЕ ФАЙЛЫ (' + valid.length + ')');
    if (valid.length) valid.forEach((x, i) => L.push((i + 1) + '. ' + x.name + ', ' + x.ext.toUpperCase() + ', ' + formatSize(x.size)));
    else L.push('Файлы не прикреплены.');
    L.push('');
    L.push('Примечание. Лист сформирован на сайте, на устройстве отправителя. Файлы на сервер не передавались: способ передачи согласуется с предприятием отдельно.');
    return L.join('\r\n');
  }

  function downloadText(filename, text) {
    const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function initForm() {
    const form = $('#pto-form');
    const status = $('#form-status');
    ['f-direction', 'f-org', 'f-person', 'f-contact', 'f-task'].forEach((id) => {
      const el = $('#' + id);
      el.addEventListener('input', () => setFieldError(el, ''));
      el.addEventListener('change', () => setFieldError(el, ''));
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      status.classList.remove('is-error');
      status.textContent = '';
      const { errors, f } = validateForm();
      if (errors.length) {
        status.classList.add('is-error');
        status.textContent = 'Исправьте отмеченные поля.';
        errors[0].focus();
        return;
      }
      const text = buildSheet(f);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadText('soprovoditelnyi-list-' + stamp + '.txt', text);
      $('#sheet-text').textContent = text;
      $('#sheet-preview').hidden = false;
      status.textContent = 'Сопроводительный лист сформирован и сохранён на вашем устройстве. Файлы никуда не отправлялись: передайте их предприятию отдельно.';
    });
  }

  /* ======================================================================
     9. СОБЫТИЯ СМЕНЫ РАЗДЕЛА И ЗАПУСК
     ====================================================================== */
  function onRouteChange(id, view) {
    if (!view) return;
    animateViewEnter(view);
    setupScrollReveal(view);
    if (id !== 'home') closePartCard();
    if (id === 'production') startStepTimer(); else stopStepTimer();
    if (id === 'equipment') {
      const selected = $('#eq-tabs [aria-selected="true"]');
      if (selected) drawSchemeLines($('#' + selected.getAttribute('aria-controls')));
    }
    if (id === 'home') {
      if (scene && scene.handleResize) requestAnimationFrame(scene.handleResize);
      requestAnimationFrame(syncHomeScroll);
    }
  }

  function init() {
    initMenu();
    initRouter();
    initAccordions();
    initOpsSpy();
    initBuilder();
    initCalc();
    initEquipment();
    initProcess();
    initChecklist();
    initCopyRequisites();
    initFiles();
    initForm();
    initScene();
    initHomeScroll();
    initDialog();
    initPartCard();

    const path = normalizePath(location.pathname);
    const known = Object.prototype.hasOwnProperty.call(ROUTES, path);
    showRoute(path);
    if (location.hash && known && $(location.hash)) {
      requestAnimationFrame(() => scrollToElement($(location.hash)));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
