/**
 * ООО «РЕМЭНЕРГОМАШ» — КОРПОРАТИВНЫЙ ИНЖЕНЕРНЫЙ ПОРТАЛ (app.js)
 * Навигация SPA, каскадная анимация, реестр переделов, фильтр установок,
 * автоматизация бланка ПТО и бесшовный 3D-стенд узла с процедурной картой
 * металлических отражений (PMREMGenerator) и контурными гранями (EdgesGeometry)
 */

(function () {
  'use strict';

  /* ==========================================================================
     1. СОСТОЯНИЕ ПОРТАЛА И СЛОВАРЬ МАРШРУТОВ
     ========================================================================== */
  const VALID_ROUTES = ['home', 'machining', 'equipment', 'production', 'contacts'];
  let currentRoute = 'home';
  let revealObserver = null;
  let threeSceneController = null;

  /* ==========================================================================
     2. ИНИЦИАЛИЗАЦИЯ ПРИ ЗАГРУЗКЕ DOM
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    initScrollReveal();
    initSpaNavigation();
    initAccordions();
    initEquipmentCatalog();
    initFormsAndFiles();
    initCopyRequisites();
    initThreeJsStand();
  });

  /* ==========================================================================
     3. ПЕРЕКЛЮЧЕНИЕ СТРАНИЦ SPA, СКОЛЬЗЯЩИЙ ИНДИКАТОР И МОБИЛЬНОЕ МЕНЮ
     ========================================================================== */
  function initSpaNavigation() {
    const navList = document.getElementById('main-nav-list');
    const navIndicator = document.getElementById('nav-indicator');
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mobileDrawer = document.getElementById('mobile-drawer');

    if (navList && navIndicator) {
      navList.classList.add('has-js-indicator');
    }

    document.addEventListener('click', (event) => {
      const routeTrigger = event.target.closest('[data-route]');
      if (routeTrigger) {
        event.preventDefault();
        const targetRoute = routeTrigger.getAttribute('data-route');
        if (VALID_ROUTES.includes(targetRoute)) {
          navigateTo(targetRoute, true);
        }
      }

      const scrollTrigger = event.target.closest('[data-scroll-to]');
      if (scrollTrigger) {
        event.preventDefault();
        const targetId = scrollTrigger.getAttribute('data-scroll-to');
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        const focusedRow = document.activeElement;
        if (focusedRow && focusedRow.hasAttribute('data-route') && focusedRow.classList.contains('editorial-row')) {
          event.preventDefault();
          const targetRoute = focusedRow.getAttribute('data-route');
          if (VALID_ROUTES.includes(targetRoute)) {
            navigateTo(targetRoute, true);
          }
        }
      }
    });

    if (mobileBtn && mobileDrawer) {
      mobileBtn.addEventListener('click', () => {
        const isOpen = mobileDrawer.classList.toggle('is-open');
        mobileBtn.classList.toggle('is-active', isOpen);
        mobileBtn.setAttribute('aria-expanded', String(isOpen));
        mobileDrawer.setAttribute('aria-hidden', String(!isOpen));
      });
    }

    window.addEventListener('hashchange', () => {
      const hashRoute = window.location.hash.replace('#', '').trim();
      if (VALID_ROUTES.includes(hashRoute) && hashRoute !== currentRoute) {
        navigateTo(hashRoute, false);
      }
    });

    window.addEventListener('resize', () => {
      updateNavIndicator();
    });

    const initialHash = window.location.hash.replace('#', '').trim();
    const startRoute = VALID_ROUTES.includes(initialHash) ? initialHash : 'home';
    navigateTo(startRoute, false, true);
  }

  function navigateTo(route, updateHash = true, isInitial = false) {
    if (!VALID_ROUTES.includes(route)) return;
    currentRoute = route;

    if (updateHash) {
      history.pushState(null, '', `#${route}`);
    }

    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mobileDrawer = document.getElementById('mobile-drawer');
    if (mobileBtn && mobileDrawer && mobileDrawer.classList.contains('is-open')) {
      mobileDrawer.classList.remove('is-open');
      mobileBtn.classList.remove('is-active');
      mobileBtn.setAttribute('aria-expanded', 'false');
      mobileDrawer.setAttribute('aria-hidden', 'true');
    }

    document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
      const isMatch = link.getAttribute('data-route') === route;
      link.classList.toggle('is-active', isMatch);
      if (isMatch) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    document.querySelectorAll('.mobile-nav-link[data-route]').forEach((link) => {
      link.classList.toggle('is-active', link.getAttribute('data-route') === route);
    });

    updateNavIndicator();

    const allViews = document.querySelectorAll('.page-view');
    const targetView = document.getElementById(`view-${route}`);
    if (!targetView) return;

    allViews.forEach((view) => {
      if (view !== targetView) {
        view.classList.remove('is-visible', 'is-active');
      }
    });

    targetView.classList.add('is-active');

    if (!isInitial) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    void targetView.offsetWidth;
    requestAnimationFrame(() => {
      targetView.classList.add('is-visible');
      triggerSectionReveals(targetView);

      if (route === 'home' && threeSceneController) {
        threeSceneController.handleResize();
      }
    });
  }

  function updateNavIndicator() {
    const navList = document.getElementById('main-nav-list');
    const indicator = document.getElementById('nav-indicator');
    if (!navList || !indicator) return;

    const activeLink = navList.querySelector('.nav-link.is-active');
    if (!activeLink) {
      indicator.style.width = '0px';
      return;
    }

    const listRect = navList.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    const offsetLeft = linkRect.left - listRect.left;

    indicator.style.width = `${linkRect.width}px`;
    indicator.style.transform = `translateX(${offsetLeft}px)`;
  }

  /* ==========================================================================
     4. КАСКАДНОЕ ПОЯВЛЕНИЕ (.reveal-item) И ЛИНИИ (.draw-line) ПРИ СКРОЛЛЕ
     ========================================================================== */
  function initScrollReveal() {
    const autoRevealSelectors = [
      '.page-hero-strip__grid > div',
      '.offset-col-sticky',
      '.registry-block',
      '.inline-inquiry-panel',
      '.passport-block',
      '.doc-slot',
      '.otk-stage',
      '.location-card',
      '.pto-form-panel'
    ];

    document.querySelectorAll(autoRevealSelectors.join(', ')).forEach((el) => {
      if (!el.classList.contains('reveal-item')) {
        el.classList.add('reveal-item');
      }
    });

    document.querySelectorAll('.page-hero-strip .container').forEach((container) => {
      if (!container.querySelector('.draw-line')) {
        const line = document.createElement('div');
        line.className = 'draw-line';
        line.style.marginTop = '24px';
        container.appendChild(line);
      }
    });

    if ('IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-revealed');
              revealObserver.unobserve(entry.target);
            }
          });
        },
        {
          root: null,
          rootMargin: '0px 0px -40px 0px',
          threshold: 0.08
        }
      );

      document.querySelectorAll('.reveal-item, .draw-line').forEach((el) => {
        revealObserver.observe(el);
      });
    } else {
      document.querySelectorAll('.reveal-item, .draw-line').forEach((el) => {
        el.classList.add('is-revealed');
      });
    }
  }

  function triggerSectionReveals(sectionEl) {
    if (!sectionEl) return;
    const items = sectionEl.querySelectorAll('.reveal-item, .draw-line');

    items.forEach((item, index) => {
      const rect = item.getBoundingClientRect();
      const inViewport = rect.top < window.innerHeight * 0.95;

      if (inViewport) {
        setTimeout(() => {
          item.classList.add('is-revealed');
        }, Math.min(index * 55, 280));
      } else if (revealObserver) {
        revealObserver.observe(item);
      } else {
        item.classList.add('is-revealed');
      }
    });
  }

  /* ==========================================================================
     5. АККОРДЕОНЫ В РАЗДЕЛЕ «МЕТАЛЛООБРАБОТКА» (Подробнее ↔ Свернуть)
     ========================================================================== */
  function initAccordions() {
    const accordionItems = document.querySelectorAll('.accordion-item');
    if (!accordionItems.length) return;

    accordionItems.forEach((item) => {
      const trigger = item.querySelector('.accordion-trigger');
      const iconEl = item.querySelector('.accordion-icon');
      if (!trigger || !iconEl) return;

      trigger.style.gridTemplateColumns = '64px 1fr auto auto';
      iconEl.style.width = 'auto';
      iconEl.style.height = '28px';
      iconEl.style.padding = '0 12px';
      iconEl.style.fontSize = '0.75rem';
      iconEl.style.fontWeight = '500';
      iconEl.style.transform = 'none';
      iconEl.style.whiteSpace = 'nowrap';

      const syncAccordionState = (isOpen) => {
        item.classList.toggle('is-open', isOpen);
        trigger.setAttribute('aria-expanded', String(isOpen));
        iconEl.textContent = isOpen ? 'Свернуть' : 'Подробнее';
        iconEl.style.transform = 'none';
      };

      syncAccordionState(item.classList.contains('is-open'));

      trigger.addEventListener('click', () => {
        const willOpen = !item.classList.contains('is-open');
        syncAccordionState(willOpen);
      });
    });
  }

  /* ==========================================================================
     6. ФИЛЬТРАЦИЯ КАТАЛОГА ОБОРУДОВАНИЯ И ПЕРЕНОС В ЗАЯВКУ ПТО
     ========================================================================== */
  function initEquipmentCatalog() {
    const filterButtons = document.querySelectorAll('[data-eq-filter]');
    const passportBlocks = document.querySelectorAll('#equipment-passport-list .passport-block');

    if (filterButtons.length && passportBlocks.length) {
      filterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const category = btn.getAttribute('data-eq-filter');

          filterButtons.forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');

          passportBlocks.forEach((block) => {
            const blockCat = block.getAttribute('data-eq-category');
            const shouldShow = category === 'all' || blockCat === category;

            if (shouldShow) {
              block.style.display = '';
              block.classList.remove('is-revealed');
              void block.offsetWidth;
              block.classList.add('is-revealed');
            } else {
              block.style.display = 'none';
            }
          });
        });
      });
    }

    const selectButtons = document.querySelectorAll('[data-select-equipment]');
    selectButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const equipmentTitle = btn.getAttribute('data-select-equipment');
        const directionSelect = document.getElementById('pto-direction');
        const specsTextarea = document.getElementById('pto-specs');

        navigateTo('contacts', true);

        setTimeout(() => {
          if (directionSelect && equipmentTitle) {
            const matchingOption = Array.from(directionSelect.options).find(
              (opt) => opt.value === equipmentTitle
            );
            if (matchingOption) {
              directionSelect.value = equipmentTitle;
            }
          }

          if (specsTextarea && equipmentTitle) {
            const prefix = `Запрос ТКП на поставку оборудования: ${equipmentTitle}.\nТребуемые параметры / габариты деталей / условия эксплуатации: `;
            if (!specsTextarea.value.includes(equipmentTitle)) {
              specsTextarea.value = specsTextarea.value.trim()
                ? `${prefix}\n${specsTextarea.value}`
                : prefix;
            }
            specsTextarea.focus();
          }

          const formPanel = document.querySelector('.pto-form-panel');
          if (formPanel) {
            formPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 120);
      });
    });
  }

  /* ==========================================================================
     7. ФОРМЫ ЗАЯВОК ПТО И РЕАЛЬНОЕ ЧТЕНИЕ СПИСКА ФАЙЛОВ ЧЕРТЕЖЕЙ
     ========================================================================== */
  function initFormsAndFiles() {
    const dropzone = document.getElementById('pto-dropzone');
    const fileInput = document.getElementById('pto-file-input');
    const dropzoneTitle = document.getElementById('pto-dropzone-title');
    const dropzoneList = document.getElementById('pto-dropzone-list');

    function formatByteSize(bytes) {
      if (bytes < 1024) return `${bytes} Б`;
      const kb = bytes / 1024;
      if (kb < 1024) return `${kb.toFixed(1)} КБ`;
      return `${(kb / 1024).toFixed(2)} МБ`;
    }

    function updateSelectedFilesUI(files) {
      if (!dropzoneTitle || !dropzoneList) return;
      if (!files || !files.length) {
        dropzoneTitle.textContent = 'Перетащите файлы чертежей сюда или нажмите для выбора на компьютере';
        dropzoneList.textContent = 'Поддерживаемые форматы: .PDF, .STEP, .DXF, .DWG, .CDW';
        return;
      }

      const fileSummary = Array.from(files).map(
        (file) => `${file.name} (${formatByteSize(file.size)})`
      );
      dropzoneTitle.textContent = `Прикреплено файлов КД: ${files.length} шт.`;
      dropzoneList.textContent = fileSummary.join(' • ');
    }

    if (fileInput && dropzone) {
      fileInput.addEventListener('change', () => {
        updateSelectedFilesUI(fileInput.files);
      });

      ['dragenter', 'dragover'].forEach((evtName) => {
        dropzone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add('is-dragover');
        });
      });

      ['dragleave', 'drop'].forEach((evtName) => {
        dropzone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.remove('is-dragover');
        });
      });

      dropzone.addEventListener('drop', (e) => {
        const droppedFiles = e.dataTransfer ? e.dataTransfer.files : null;
        if (droppedFiles && droppedFiles.length) {
          try {
            fileInput.files = droppedFiles;
          } catch (_) {
            // Защита для браузеров с read-only свойством FileList
          }
          updateSelectedFilesUI(droppedFiles);
        }
      });
    }

    const machiningForm = document.getElementById('machining-calc-form');
    const machiningStatus = document.getElementById('machining-form-status');

    if (machiningForm && machiningStatus) {
      machiningForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const companyInput = document.getElementById('mach-company');
        const phoneInput = document.getElementById('mach-phone');
        const steelInput = document.getElementById('mach-steel');
        const machFileInput = document.getElementById('mach-file');

        const companyVal = companyInput ? companyInput.value.trim() : '';
        const phoneVal = phoneInput ? phoneInput.value.trim() : '';
        const steelVal = steelInput ? steelInput.value.trim() : '';

        if (companyInput) companyInput.classList.toggle('is-invalid', !companyVal);
        if (phoneInput) phoneInput.classList.toggle('is-invalid', !phoneVal);

        if (!companyVal || !phoneVal) {
          machiningStatus.style.borderColor = 'var(--status-error)';
          machiningStatus.style.backgroundColor = '#FDF2F2';
          machiningStatus.style.color = 'var(--status-error)';
          machiningStatus.textContent = 'Пожалуйста, укажите наименование предприятия (или ФИО) и контактный телефон для связи с инженером ПТО.';
          machiningStatus.classList.add('is-visible');
          return;
        }

        const checkedOps = Array.from(
          machiningForm.querySelectorAll('input[name="ops"]:checked')
        ).map((cb) => cb.value);

        const opsText = checkedOps.length ? checkedOps.join(', ') : 'По чертежу заказчика';
        const attachedFileName =
          machFileInput && machFileInput.files && machFileInput.files.length
            ? machFileInput.files[0].name
            : 'не прикреплён';

        const ptoOrg = document.getElementById('pto-org');
        const ptoPhone = document.getElementById('pto-phone');
        const ptoSpecs = document.getElementById('pto-specs');

        if (ptoOrg && !ptoOrg.value) ptoOrg.value = companyVal;
        if (ptoPhone && !ptoPhone.value) ptoPhone.value = phoneVal;
        if (ptoSpecs) {
          ptoSpecs.value = [
            `Технологический маршрут: ${opsText}`,
            `Материал и партия: ${steelVal || 'по спецификации КД'}`,
            `Файл чертежа: ${attachedFileName}`
          ].join('\n');
        }

        machiningStatus.style.borderColor = 'var(--status-ok)';
        machiningStatus.style.backgroundColor = '#EDF7F1';
        machiningStatus.style.color = 'var(--status-ok)';
        machiningStatus.textContent =
          `Запрос зарегистрирован для ПТО ООО «Ремэнергомаш» (маршрут: ${opsText}; файл: ${attachedFileName}). ` +
          `Данные также перенесены в основной бланк ПТО. Инженер свяжется по тел. ${phoneVal}.`;
        machiningStatus.classList.add('is-visible');
      });
    }

    const ptoForm = document.getElementById('pto-main-form');
    const ptoStatus = document.getElementById('pto-form-status');

    if (ptoForm && ptoStatus) {
      ptoForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const nameInput = document.getElementById('pto-name');
        const orgInput = document.getElementById('pto-org');
        const phoneInput = document.getElementById('pto-phone');
        const directionInput = document.getElementById('pto-direction');
        const specsInput = document.getElementById('pto-specs');

        const nameVal = nameInput ? nameInput.value.trim() : '';
        const orgVal = orgInput ? orgInput.value.trim() : '';
        const phoneVal = phoneInput ? phoneInput.value.trim() : '';
        const directionVal = directionInput ? directionInput.value : '';
        const specsVal = specsInput ? specsInput.value.trim() : '';

        if (nameInput) nameInput.classList.toggle('is-invalid', !nameVal);
        if (orgInput) orgInput.classList.toggle('is-invalid', !orgVal);
        if (phoneInput) phoneInput.classList.toggle('is-invalid', !phoneVal);
        if (specsInput) specsInput.classList.toggle('is-invalid', !specsVal);

        if (!nameVal || !orgVal || !phoneVal || !specsVal) {
          ptoStatus.style.borderColor = 'var(--status-error)';
          ptoStatus.style.backgroundColor = '#FDF2F2';
          ptoStatus.style.color = 'var(--status-error)';
          ptoStatus.textContent = 'Пожалуйста, заполните обязательные поля бланка ПТО (отмечены звёздочкой *).';
          ptoStatus.classList.add('is-visible');
          return;
        }

        const filesCount = fileInput && fileInput.files ? fileInput.files.length : 0;
        const filesNote = filesCount > 0 ? `Прикреплено файлов КД: ${filesCount} шт.` : 'Без вложенных файлов КД.';

        ptoStatus.style.borderColor = 'var(--status-ok)';
        ptoStatus.style.backgroundColor = '#EDF7F1';
        ptoStatus.style.color = 'var(--status-ok)';
        ptoStatus.textContent =
          `Заявка принята в ведомость ПТО ООО «Ремэнергомаш» (${orgVal}, контакт: ${nameVal}, ${phoneVal}). ` +
          `Направление: «${directionVal}». ${filesNote} Адрес ПТО: г. Барнаул, ул. П. С. Кулагина, зд. 28, оф. 555, тел. +7 (3852) 52-90-20.`;
        ptoStatus.classList.add('is-visible');
      });
    }
  }

  /* ==========================================================================
     8. КОПИРОВАНИЕ ПОЛНЫХ РЕКВИЗИТОВ ООО «РЕМЭНЕРГОМАШ» В БУФЕР ОБМЕНА
     ========================================================================== */
  function initCopyRequisites() {
    const copyBtn = document.getElementById('copy-requisites-btn');
    const copyTextSpan = document.getElementById('copy-requisites-text');
    if (!copyBtn || !copyTextSpan) return;

    const REQUISITES_TEXT = [
      'Общество с ограниченной ответственностью «Ремэнергомаш» (ООО «Ремэнергомаш»)',
      'Дата регистрации: 30.12.2013',
      'ИНН: 2224164175',
      'КПП: 222401001',
      'ОГРН: 1132224007574',
      'ОКПО: 21446711',
      'ОКВЭД: 28.29',
      'Директор: Костяной Алексей Владимирович',
      'Юридический адрес (офис и ПТО): 656012, Алтайский край, г. Барнаул, ул. П. С. Кулагина, зд. 28, офис 555',
      'Производственный цех: Алтайский край, г. Барнаул, ул. П. С. Кулагина, 28/7А',
      'Телефон: +7 (3852) 52-90-20'
    ].join('\n');

    copyBtn.addEventListener('click', async () => {
      let copied = false;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(REQUISITES_TEXT);
          copied = true;
        } catch (_) {
          copied = false;
        }
      }

      if (!copied) {
        const tempArea = document.createElement('textarea');
        tempArea.value = REQUISITES_TEXT;
        tempArea.style.position = 'fixed';
        tempArea.style.left = '-9999px';
        document.body.appendChild(tempArea);
        tempArea.select();
        try {
          document.execCommand('copy');
          copied = true;
        } catch (_) {
          copied = false;
        }
        document.body.removeChild(tempArea);
      }

      if (copied) {
        const originalLabel = copyTextSpan.textContent;
        copyTextSpan.textContent = 'Реквизиты скопированы ✓';
        copyBtn.style.borderColor = 'var(--status-ok)';
        copyBtn.style.color = 'var(--status-ok)';

        setTimeout(() => {
          copyTextSpan.textContent = originalLabel;
          copyBtn.style.borderColor = '';
          copyBtn.style.color = '';
        }, 2600);
      }
    });
  }

  /* ==========================================================================
     9. БЕСШОВНЫЙ 3D-СТЕНД НА THREE.JS (PMREMGenerator + Воронёная сталь + Грани)
     ========================================================================== */
  function initThreeJsStand() {
    const container = document.getElementById('three-canvas-container');
    if (!container) return;

    if (typeof window.THREE === 'undefined') {
      container.innerHTML = `
        <svg viewBox="0 0 700 400" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="120" y="165" width="460" height="70" fill="#FFFFFF" stroke="#121519" stroke-width="2"/>
          <rect x="250" y="100" width="140" height="200" fill="#EBF1F6" stroke="#164E87" stroke-width="2"/>
          <text x="195" y="205" fill="#121519" font-family="JetBrains Mono, monospace" font-size="13">ШПИНДЕЛЬНЫЙ УЗЕЛ ООО «РЕМЭНЕРГОМАШ»</text>
        </svg>
      `;
      return;
    }

    const THREE = window.THREE;

    // 1. Прозрачная сцена и WebGLRenderer без «коробки»
    const scene = new THREE.Scene();
    scene.background = null;

    const initialWidth = container.clientWidth || 720;
    const initialHeight = container.clientHeight || 410;

    const camera = new THREE.PerspectiveCamera(33, initialWidth / initialHeight, 0.1, 100);
    camera.position.set(5.3, 3.0, 6.6);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(initialWidth, initialHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
    }
    if (THREE.sRGBEncoding !== undefined) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Процедурная карта окружения через THREE.PMREMGenerator для стальных бликов
    if (typeof THREE.PMREMGenerator === 'function') {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      if (typeof pmremGenerator.compileCubemapShader === 'function') {
        pmremGenerator.compileCubemapShader();
      }

      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xD8E0E8);

      // Верхний широкий студийный софтбокс
      const topSoftbox = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.MeshBasicMaterial({ color: 0xFFFFFF, side: THREE.DoubleSide })
      );
      topSoftbox.position.set(0, 11, 0);
      topSoftbox.rotation.x = Math.PI / 2;
      envScene.add(topSoftbox);

      // Передний правый светлый рефлектор
      const keyReflector = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 14),
        new THREE.MeshBasicMaterial({ color: 0xF9FBFF, side: THREE.DoubleSide })
      );
      keyReflector.position.set(11, 4, 9);
      keyReflector.lookAt(0, 0, 0);
      envScene.add(keyReflector);

      // Левый контрастный тёмно-антрацитовый рефлектор (формирует глубокие металлические градиенты)
      const darkReflectorLeft = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 14),
        new THREE.MeshBasicMaterial({ color: 0x1A2027, side: THREE.DoubleSide })
      );
      darkReflectorLeft.position.set(-11, -1, 7);
      darkReflectorLeft.lookAt(0, 0, 0);
      envScene.add(darkReflectorLeft);

      // Нижний тёмный рефлектор станины
      const darkReflectorBottom = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.MeshBasicMaterial({ color: 0x222831, side: THREE.DoubleSide })
      );
      darkReflectorBottom.position.set(0, -10, 0);
      darkReflectorBottom.rotation.x = Math.PI / 2;
      envScene.add(darkReflectorBottom);

      // Контровой холодный рефлектор для чёткой фаски
      const rimReflector = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 12),
        new THREE.MeshBasicMaterial({ color: 0xE8F1FA, side: THREE.DoubleSide })
      );
      rimReflector.position.set(-6, 7, -11);
      rimReflector.lookAt(0, 0, 0);
      envScene.add(rimReflector);

      const envRenderTarget = pmremGenerator.fromScene(envScene, 0.03);
      scene.environment = envRenderTarget.texture;
      pmremGenerator.dispose();
    }

    // 3. Дополнительное студийное освещение
    const hemiLight = new THREE.HemisphereLight(0xFFFFFF, 0xC6D0DA, 0.9);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xFFFFFF, 0.85);
    keyLight.position.set(8, 12, 9);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xEEF4FA, 0.55);
    fillLight.position.set(-9, 5, 7);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xDCE8F5, 0.5);
    rimLight.position.set(0, -8, -10);
    scene.add(rimLight);

    // 4. Реалистичные материалы шлифованной и воронёной/закалённой стали
    const materials = {
      groundSteel: new THREE.MeshStandardMaterial({
        color: 0xE2E7EC,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      }),
      gearAlloySteel: new THREE.MeshStandardMaterial({
        color: 0xCED5DC,
        metalness: 0.86,
        roughness: 0.25,
        envMapIntensity: 1.2
      }),
      housingSteel: new THREE.MeshStandardMaterial({
        color: 0xB8C1CB,
        metalness: 0.82,
        roughness: 0.28,
        envMapIntensity: 1.15
      }),
      bluedHardenedSteel: new THREE.MeshStandardMaterial({
        color: 0x262B30,
        metalness: 0.85,
        roughness: 0.25,
        envMapIntensity: 1.2
      }),
      copperInductor: new THREE.MeshStandardMaterial({
        color: 0xB87348,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      }),
      fastenerDarkSteel: new THREE.MeshStandardMaterial({
        color: 0x262B30,
        metalness: 0.85,
        roughness: 0.25,
        envMapIntensity: 1.15
      })
    };

    const allMaterials = Object.values(materials);

    // Материал деликатных инженерных граней (THREE.EdgesGeometry)
    const edgeLineMaterial = new THREE.LineBasicMaterial({
      color: 0x121519,
      transparent: true,
      opacity: 0.18
    });

    const addCadEdges = (mesh, thresholdAngle = 24) => {
      const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
      const lineSegments = new THREE.LineSegments(edgesGeo, edgeLineMaterial);
      mesh.add(lineSegments);
      return mesh;
    };

    const rotateAlongX = (mesh) => {
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    };

    const assemblyRoot = new THREE.Group();
    scene.add(assemblyRoot);

    // ------------------------------------------------------------------------
    // УЗЕЛ А: Ступенчатый шлицевой вал с фасками и воронёными закалёнными зонами
    // ------------------------------------------------------------------------
    const shaftGroup = new THREE.Group();

    const shaftCenter = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.8, 48), materials.groundSteel))
    );
    shaftGroup.add(shaftCenter);

    const shaftCollar = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.26, 48), materials.groundSteel))
    );
    shaftCollar.position.x = -0.95;
    shaftGroup.add(shaftCollar);

    const shaftLeftSplineCore = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.85, 40), materials.groundSteel))
    );
    shaftLeftSplineCore.position.x = -1.95;
    shaftGroup.add(shaftLeftSplineCore);

    const chamferLeft = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.14, 40), materials.groundSteel))
    );
    chamferLeft.position.x = -2.94;
    shaftGroup.add(chamferLeft);

    // 12 прямобочных шлицев с чёткими контурными гранями
    const splineCount = 12;
    const splineGeo = new THREE.BoxGeometry(1.55, 0.085, 0.075);
    for (let i = 0; i < splineCount; i++) {
      const angle = (i / splineCount) * Math.PI * 2;
      const splineMesh = addCadEdges(new THREE.Mesh(splineGeo, materials.gearAlloySteel));
      splineMesh.position.set(
        -1.98,
        Math.cos(angle) * 0.55,
        Math.sin(angle) * 0.55
      );
      splineMesh.rotation.x = -angle;
      shaftGroup.add(splineMesh);
    }

    const shaftRightJournal = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.9, 48), materials.groundSteel))
    );
    shaftRightJournal.position.x = 1.85;
    shaftGroup.add(shaftRightJournal);

    // Тёмная воронёная/закалённая втулка ТВЧ на валу (0x262b30)
    const tvchBand = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.592, 0.592, 0.56, 48), materials.bluedHardenedSteel))
    );
    tvchBand.position.x = 1.45;
    shaftGroup.add(tvchBand);

    const chamferRight = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.49, 0.14, 40), materials.groundSteel))
    );
    chamferRight.position.x = 2.87;
    shaftGroup.add(chamferRight);

    const boreLeft = rotateAlongX(
      new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), materials.bluedHardenedSteel)
    );
    boreLeft.position.x = -3.01;
    shaftGroup.add(boreLeft);

    const boreRight = rotateAlongX(
      new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), materials.bluedHardenedSteel)
    );
    boreRight.position.x = 2.94;
    shaftGroup.add(boreRight);

    assemblyRoot.add(shaftGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Б: Цилиндрическое зубчатое колесо с реальными зубьями и гранями
    // ------------------------------------------------------------------------
    const gearGroup = new THREE.Group();

    const gearHub = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.92, 48), materials.gearAlloySteel))
    );
    gearGroup.add(gearHub);

    const gearWeb = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.42, 48), materials.housingSteel))
    );
    gearGroup.add(gearWeb);

    const gearRim = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.72, 56), materials.gearAlloySteel))
    );
    gearGroup.add(gearRim);

    const teethCount = 28;
    const toothGeo = new THREE.BoxGeometry(0.70, 0.22, 0.115);
    for (let i = 0; i < teethCount; i++) {
      const angle = (i / teethCount) * Math.PI * 2;
      const tooth = addCadEdges(new THREE.Mesh(toothGeo, materials.groundSteel));
      const radius = 1.68;
      tooth.position.set(
        0,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius
      );
      tooth.rotation.x = -angle;
      gearGroup.add(tooth);
    }

    const holeCount = 6;
    const reliefGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.46, 24);
    for (let i = 0; i < holeCount; i++) {
      const angle = (i / holeCount) * Math.PI * 2;
      const relief = addCadEdges(rotateAlongX(new THREE.Mesh(reliefGeo, materials.bluedHardenedSteel)));
      relief.position.set(0, Math.cos(angle) * 1.2, Math.sin(angle) * 1.2);
      gearGroup.add(relief);
    }

    assemblyRoot.add(gearGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ В: Корпусная обойма подшипникового узла с воронёным кольцом
    // ------------------------------------------------------------------------
    const sleeveGroup = new THREE.Group();

    const sleeveBody = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.95, 48), materials.housingSteel))
    );
    sleeveBody.position.x = -1.45;
    sleeveGroup.add(sleeveBody);

    const sleeveFlange = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.22, 48), materials.gearAlloySteel))
    );
    sleeveFlange.position.x = -1.08;
    sleeveGroup.add(sleeveFlange);

    const sleeveGroove = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.135, 1.135, 0.14, 48), materials.bluedHardenedSteel))
    );
    sleeveGroove.position.x = -1.55;
    sleeveGroup.add(sleeveGroove);

    assemblyRoot.add(sleeveGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Г: Двухвитковый медный водоохлаждаемый индуктор ТВЧ
    // ------------------------------------------------------------------------
    const inductorGroup = new THREE.Group();

    const coilGeometry = new THREE.TorusGeometry(0.88, 0.065, 20, 56);
    const coilTurn1 = new THREE.Mesh(coilGeometry, materials.copperInductor);
    coilTurn1.rotation.y = Math.PI / 2;
    coilTurn1.position.x = 1.32;
    inductorGroup.add(coilTurn1);

    const coilTurn2 = new THREE.Mesh(coilGeometry, materials.copperInductor);
    coilTurn2.rotation.y = Math.PI / 2;
    coilTurn2.position.x = 1.54;
    inductorGroup.add(coilTurn2);

    const busbarGeo = new THREE.BoxGeometry(0.28, 0.55, 0.09);
    const busbarTop = addCadEdges(new THREE.Mesh(busbarGeo, materials.copperInductor));
    busbarTop.position.set(1.43, 1.12, 0.12);
    inductorGroup.add(busbarTop);

    const busbarBottom = addCadEdges(new THREE.Mesh(busbarGeo, materials.copperInductor));
    busbarBottom.position.set(1.43, 1.12, -0.12);
    inductorGroup.add(busbarBottom);

    const isolatorBlock = addCadEdges(
      new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.42), materials.bluedHardenedSteel)
    );
    isolatorBlock.position.set(1.43, 1.38, 0);
    inductorGroup.add(isolatorBlock);

    assemblyRoot.add(inductorGroup);

    // ------------------------------------------------------------------------
    // УЗЕЛ Д: Прижимной фланец с кольцом шестигранных болтов
    // ------------------------------------------------------------------------
    const flangeGroup = new THREE.Group();

    const flangePlate = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.26, 48), materials.groundSteel))
    );
    flangePlate.position.x = 2.15;
    flangeGroup.add(flangePlate);

    const flangeBoss = addCadEdges(
      rotateAlongX(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.34, 48), materials.gearAlloySteel))
    );
    flangeBoss.position.x = 1.92;
    flangeGroup.add(flangeBoss);

    const boltCount = 8;
    const hexHeadGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.09, 6);
    const washerGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.025, 24);
    const shankGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.42, 16);

    for (let i = 0; i < boltCount; i++) {
      const angle = (i / boltCount) * Math.PI * 2;
      const boltRadius = 1.04;
      const yPos = Math.cos(angle) * boltRadius;
      const zPos = Math.sin(angle) * boltRadius;

      const boltUnit = new THREE.Group();

      const hexHead = addCadEdges(rotateAlongX(new THREE.Mesh(hexHeadGeo, materials.fastenerDarkSteel)));
      hexHead.position.x = 2.33;
      boltUnit.add(hexHead);

      const washer = rotateAlongX(new THREE.Mesh(washerGeo, materials.groundSteel));
      washer.position.x = 2.285;
      boltUnit.add(washer);

      const shank = rotateAlongX(new THREE.Mesh(shankGeo, materials.fastenerDarkSteel));
      shank.position.x = 2.08;
      boltUnit.add(shank);

      boltUnit.position.set(0, yPos, zPos);
      flangeGroup.add(boltUnit);
    }

    assemblyRoot.add(flangeGroup);

    const DEFAULT_ROT_X = 0.24;
    const DEFAULT_ROT_Y = -0.52;
    assemblyRoot.rotation.set(DEFAULT_ROT_X, DEFAULT_ROT_Y, 0);

    // 5. Интерактивное вращение с инерцией затухания (damping) и взрыв-схема (lerp)
    let isDragging = false;
    let prevPointerX = 0;
    let prevPointerY = 0;
    let targetRotX = DEFAULT_ROT_X;
    let targetRotY = DEFAULT_ROT_Y;
    let velocityX = 0;
    let velocityY = 0;
    let autoRotateEnabled = true;

    let currentExplodeFactor = 0;
    let targetExplodeFactor = 0;

    const explodeOffsets = {
      sleeve: -1.15,
      shaft: -0.25,
      gear: 0.0,
      inductor: 0.72,
      flange: 1.35
    };

    const domCanvas = renderer.domElement;

    const onPointerDown = (clientX, clientY) => {
      isDragging = true;
      autoRotateEnabled = false;
      prevPointerX = clientX;
      prevPointerY = clientY;
      velocityX = 0;
      velocityY = 0;
    };

    const onPointerMove = (clientX, clientY) => {
      if (!isDragging) return;
      const deltaX = clientX - prevPointerX;
      const deltaY = clientY - prevPointerY;
      prevPointerX = clientX;
      prevPointerY = clientY;

      velocityY = deltaX * 0.0065;
      velocityX = deltaY * 0.0055;

      targetRotY += velocityY;
      targetRotX = Math.max(-1.1, Math.min(1.1, targetRotX + velocityX));
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    domCanvas.addEventListener('mousedown', (e) => onPointerDown(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => onPointerMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', onPointerUp);

    domCanvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );

    domCanvas.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 1) {
          onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );

    window.addEventListener('touchend', onPointerUp);

    // 6. Переключение 4 русских режимов 3D-стенда
    const modeButtons = document.querySelectorAll('[data-3d-mode]');
    const hudModeLabel = document.getElementById('hud-mode-label');

    function setWireframeMode(enabled) {
      allMaterials.forEach((mat) => {
        mat.wireframe = enabled;
      });
      edgeLineMaterial.opacity = enabled ? 0.06 : 0.18;
    }

    function updateActiveModeBtn(activeMode) {
      modeButtons.forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-3d-mode') === activeMode);
      });
    }

    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-3d-mode');

        if (mode === 'solid') {
          setWireframeMode(false);
          updateActiveModeBtn('solid');
          if (hudModeLabel) {
            hudModeLabel.textContent =
              targetExplodeFactor > 0.5 ? 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ (ВЗРЫВ-СХЕМА)' : 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
          }
        } else if (mode === 'wireframe') {
          setWireframeMode(true);
          updateActiveModeBtn('wireframe');
          if (hudModeLabel) {
            hudModeLabel.textContent = 'РЕЖИМ: КАРКАСНЫЙ (WIREFRAME)';
          }
        } else if (mode === 'explode') {
          const willExplode = targetExplodeFactor < 0.5;
          targetExplodeFactor = willExplode ? 1 : 0;
          updateActiveModeBtn(willExplode ? 'explode' : 'solid');
          if (hudModeLabel) {
            hudModeLabel.textContent = willExplode ? 'РЕЖИМ: ВЗРЫВ-СХЕМА УЗЛА' : 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
          }
        } else if (mode === 'reset') {
          setWireframeMode(false);
          targetExplodeFactor = 0;
          targetRotX = DEFAULT_ROT_X;
          targetRotY = DEFAULT_ROT_Y;
          velocityX = 0;
          velocityY = 0;
          autoRotateEnabled = true;
          updateActiveModeBtn('solid');
          if (hudModeLabel) {
            hudModeLabel.textContent = 'РЕЖИМ: ТВЕРДОТЕЛЬНЫЙ';
          }
        }
      });
    });

    // 7. Адаптация под размер контейнера через ResizeObserver
    function handleResize() {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    }

    if ('ResizeObserver' in window) {
      const resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);

    threeSceneController = { handleResize };

    // 8. Цикл анимации
    const lerp = (start, end, alpha) => start + (end - start) * alpha;

    function animate() {
      requestAnimationFrame(animate);

      if (currentRoute !== 'home') return;

      if (!isDragging) {
        if (autoRotateEnabled) {
          targetRotY += 0.0022;
        } else {
          targetRotY += velocityY;
          targetRotX = Math.max(-1.1, Math.min(1.1, targetRotX + velocityX));
          velocityY *= 0.92;
          velocityX *= 0.92;
        }
      }

      assemblyRoot.rotation.y = lerp(assemblyRoot.rotation.y, targetRotY, 0.1);
      assemblyRoot.rotation.x = lerp(assemblyRoot.rotation.x, targetRotX, 0.1);

      currentExplodeFactor = lerp(currentExplodeFactor, targetExplodeFactor, 0.085);

      sleeveGroup.position.x = explodeOffsets.sleeve * currentExplodeFactor;
      shaftGroup.position.x = explodeOffsets.shaft * currentExplodeFactor;
      gearGroup.position.x = explodeOffsets.gear * currentExplodeFactor;
      inductorGroup.position.x = explodeOffsets.inductor * currentExplodeFactor;
      flangeGroup.position.x = explodeOffsets.flange * currentExplodeFactor;

      gearGroup.rotation.x += 0.0035;
      shaftGroup.rotation.x += 0.0035;

      renderer.render(scene, camera);
    }

    animate();
  }
})();