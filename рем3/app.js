/**
 * ООО «РЕМЭНЕРГОМАШ» — app.js (Этап 1)
 * SPA-переключение через History API (seo-router.js), аккордеоны и ОТК — в seo-router.js,
 * 3D — в 3d-stage.js. Без зависимостей от CDN для базового контента.
 */
(function () {
  'use strict';

  const VALID_ROUTES = ['home', 'machining', 'equipment', 'production', 'contacts'];
  let currentRoute = 'home';
  let revealObserver = null;

  /* ==========================================================================
     ИНИЦИАЛИЗАЦИЯ ПРИ ЗАГРУЗКЕ DOM
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    initScrollReveal();
    initSpaNavigation();
    initEquipmentCatalog();
    initFormsAndFiles();
    initCopyRequisites();
  });

  /* ==========================================================================
     ПЕРЕКЛЮЧЕНИЕ СТРАНИЦ SPA (History API, без hash)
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
          window.RemRouter.navigate(targetRoute, true);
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
            window.RemRouter.navigate(targetRoute, true);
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

    window.addEventListener('resize', () => {
      updateNavIndicator();
    });

    // Запуск роутера из seo-router.js (читает pathname, устанавливает replaceState)
    window.RemRouter.start();
  }

  function navigateTo(route, updateHash = true, isInitial = false) {
    if (!VALID_ROUTES.includes(route)) return;
    currentRoute = route;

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

      if (route === 'home' && window.RemThree) {
        window.RemThree.handleResize();
      }

      // Показываем/скрываем 3D-сцену только на home
      if (window.RemThree) {
        window.RemThree.setVisible(route === 'home');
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
     КАСКАДНОЕ ПОЯВЛЕНИЕ (.reveal-item) И ЛИНИИ (.draw-line) ПРИ СКРОЛЛЕ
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
     ФИЛЬТРАЦИЯ КАТАЛОГА ОБОРУДОВАНИЯ И ПЕРЕНОС В ЗАЯВКУ ПТО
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

        window.RemRouter.navigate('contacts', true);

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
     ФОРМЫ ЗАЯВОК ПТО И ЧТЕНИЕ СПИСКА ФАЙЛОВ ЧЕРТЕЖЕЙ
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
          machiningStatus.className = 'form-status-box is-error is-visible';
          machiningStatus.textContent = 'Пожалуйста, укажите наименование предприятия (или ФИО) и контактный телефон для связи с инженером ПТО.';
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

        machiningStatus.className = 'form-status-box is-ok is-visible';
        machiningStatus.textContent =
          `Запрос зарегистрирован для ПТО ООО «Ремэнергомаш» (маршрут: ${opsText}; файл: ${attachedFileName}). ` +
          `Данные также перенесены в основной бланк ПТО. Инженер свяжется по тел. ${phoneVal}.`;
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
          ptoStatus.className = 'form-status-box is-error is-visible';
          ptoStatus.textContent = 'Пожалуйста, заполните обязательные поля бланка ПТО (отмечены звёздочкой *).';
          return;
        }

        const filesCount = fileInput && fileInput.files ? fileInput.files.length : 0;
        const filesNote = filesCount > 0 ? `Прикреплено файлов КД: ${filesCount} шт.` : 'Без вложенных файлов КД.';

        ptoStatus.className = 'form-status-box is-ok is-visible';
        ptoStatus.textContent =
          `Заявка принята в ведомость ПТО ООО «Ремэнергомаш» (${orgVal}, контакт: ${nameVal}, ${phoneVal}). ` +
          `Направление: «${directionVal}». ${filesNote} Адрес ПТО: г. Барнаул, ул. П. С. Кулагина, зд. 28, оф. 555, тел. +7 (3852) 52-90-20.`;
      });
    }
  }

  /* ==========================================================================
     КОПИРОВАНИЕ ПОЛНЫХ РЕКВИЗИТОВ ООО «РЕМЭНЕРГОМАШ» В БУФЕР ОБМЕНА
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
})();
