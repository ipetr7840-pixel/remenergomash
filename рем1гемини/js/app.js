(function (global) {
  'use strict';
  const REM = (global.REM = global.REM || {});

  // Toast helper
  REM.toast = function (message) {
    let wrap = document.getElementById('toast-container');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'toast-container';
      wrap.className = 'toast-container';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 200ms';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  };

  // Inject global overlays (KD Modal, TZ Drawer, Ctrl+K Palette, Print Sheet Root)
  function injectGlobalOverlays() {
    const c = REM.COMPANY;
    const html = `
      <!-- Global KD Submission Modal -->
      <div class="modal-backdrop" id="kd-modal" role="dialog" aria-modal="true" aria-labelledby="kd-modal-title">
        <div class="modal-box">
          <div class="modal-header">
            <div>
              <div class="mono text-amber" style="font-size:0.72rem">ПТО // ${c.name}</div>
              <h3 id="kd-modal-title">Передать КД и запросить расчёт</h3>
            </div>
            <button type="button" class="modal-close" data-close-modal aria-label="Закрыть">X</button>
          </div>
          <div class="modal-body">
            <form id="global-kd-form" style="display:flex;flex-direction:column;gap:14px">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                <div class="field-group">
                  <label class="field-label" for="mkd-org">Организация</label>
                  <input class="input" id="mkd-org" required placeholder="Наименование предприятия">
                </div>
                <div class="field-group">
                  <label class="field-label" for="mkd-person">Контактное лицо</label>
                  <input class="input" id="mkd-person" required placeholder="ФИО, должность">
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                <div class="field-group">
                  <label class="field-label" for="mkd-phone">Телефон / Email</label>
                  <input class="input" id="mkd-phone" required placeholder="+7 (___) ___-__-__ / mail@company.ru">
                </div>
                <div class="field-group">
                  <label class="field-label" for="mkd-dir">Направление</label>
                  <select class="select" id="mkd-dir">
                    <option>Механообработка деталей и узлов по КД</option>
                    <option>Закалка ТВЧ и шлифование</option>
                    <option>Оборудование ТВЧ / УЗ / электротермия</option>
                    <option>Комплексный промышленный заказ</option>
                  </select>
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="mkd-files">Файлы КД (STEP, DXF, DWG, PDF, STL)</label>
                <input class="input" type="file" id="mkd-files" multiple accept=".step,.stp,.dxf,.dwg,.pdf,.stl,.obj,.svg,.zip,.rar">
              </div>
              <div class="field-group">
                <label class="field-label" for="mkd-comment">Примечания (материал, партийность, сроки)</label>
                <textarea class="textarea" id="mkd-comment" placeholder="Укажите партийность (единичное / серийное), наличие 3D-модели и требования к приёмке ОТК..."></textarea>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border-subtle)">
                <span class="mono text-muted" style="font-size:0.72rem">ПТО: ${c.phone} | г. Барнаул</span>
                <div style="display:flex;gap:8px">
                  <button type="button" class="btn btn--secondary btn--sm" id="mkd-print-btn">Печать бланка А4</button>
                  <button type="submit" class="btn btn--primary btn--sm">Сформировать заявку</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      <!-- Persistent TZ Specification Drawer -->
      <div class="tz-drawer__backdrop" id="tz-backdrop"></div>
      <aside class="tz-drawer" id="tz-drawer" aria-label="Сборщик ТЗ">
        <div class="modal-header">
          <div>
            <div class="mono text-amber" style="font-size:0.72rem">LOCALSTORAGE // БЛАНК ТЗ</div>
            <h3>Собранные позиции заявки</h3>
          </div>
          <button type="button" class="modal-close" id="tz-close" aria-label="Закрыть">X</button>
        </div>
        <div class="tz-drawer__body" id="tz-drawer-list"></div>
        <div class="tz-drawer__footer">
          <button type="button" class="btn btn--primary btn--sm" id="tz-print-btn">Печать А4 (PDF)</button>
          <a href="contacts.html#rfq-section" class="btn btn--secondary btn--sm">К форме ПТО</a>
          <button type="button" class="btn btn--ghost btn--sm" id="tz-clear-btn">Очистить</button>
        </div>
      </aside>

      <!-- Ctrl+K Command Palette -->
      <div class="palette-backdrop" id="cmd-palette" role="dialog" aria-modal="true" aria-label="Быстрый поиск по разделам">
        <div class="palette-box">
          <div class="palette-input-wrap">
            <span class="mono text-amber" style="margin-right:10px;font-size:0.8rem">&gt;_</span>
            <input type="text" class="palette-input" id="cmd-input" placeholder="Поиск: ЧПУ, закалка ТВЧ, калькулятор массы, ГОСТ резьбы, контакты...">
            <span class="kbd-badge">ESC</span>
          </div>
          <div class="palette-results" id="cmd-results"></div>
        </div>
      </div>

      <!-- Dedicated Print Container -->
      <div id="print-sheet-root" aria-hidden="true"></div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
  }

  REM.renderTZDrawer = function () {
    const list = document.getElementById('tz-drawer-list');
    if (!list) return;
    const items = REM.TZ.load();
    if (!items.length) {
      list.innerHTML = `
        <div class="panel" style="padding:18px">
          <div class="mono text-muted" style="font-size:0.78rem;margin-bottom:8px">Бланк ТЗ пока пуст</div>
          <p style="font-size:0.85rem">Добавляйте операции механообработки, расчёты массы заготовки, опросные листы оборудования или результаты проверки КД — всё сохранится автоматически и подготовится к печати А4.</p>
        </div>
      `;
      return;
    }

    list.innerHTML = items.map((it) => `
      <div class="tz-item">
        <div class="tz-item__top">
          <div>
            <span class="tag tag--blue" style="margin-bottom:4px">${REM.escapeHtml(it.category)}</span>
            <div style="font-weight:600;font-size:0.9rem;color:var(--text-primary)">${REM.escapeHtml(it.title)}</div>
          </div>
          <button type="button" class="btn btn--ghost btn--xs" data-tz-del="${it.id}" aria-label="Удалить">DEL</button>
        </div>
        <div style="font-size:0.8rem;color:var(--text-secondary)">${REM.escapeHtml(it.details)}</div>
      </div>
    `).join('');

    list.querySelectorAll('[data-tz-del]').forEach((btn) => {
      btn.addEventListener('click', () => REM.TZ.remove(btn.getAttribute('data-tz-del')));
    });
  };

  function bindGlobalChrome() {
    // Mobile nav toggle
    const menuBtn = document.getElementById('mobile-menu-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    if (menuBtn && mobileNav) {
      menuBtn.addEventListener('click', () => {
        const open = mobileNav.classList.toggle('is-open');
        menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    // KD Modal
    const modal = document.getElementById('kd-modal');
    document.querySelectorAll('[data-open-kd-modal]').forEach((btn) => {
      btn.addEventListener('click', () => modal.classList.add('is-open'));
    });
    modal.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => modal.classList.remove('is-open'));
    });
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('is-open'); });

    const kdForm = document.getElementById('global-kd-form');
    kdForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const org = document.getElementById('mkd-org').value.trim();
      const dir = document.getElementById('mkd-dir').value;
      const files = document.getElementById('mkd-files').files;
      const fileNames = Array.from(files).map((f) => f.name).join(', ');
      REM.TZ.add({
        category: 'Заявка ПТО',
        title: `${dir} (${org})`,
        details: (document.getElementById('mkd-comment').value.trim() || 'По КД заказчика') +
          (fileNames ? ` | Файлы: ${fileNames}` : '')
      });
      modal.classList.remove('is-open');
      kdForm.reset();
      REM.toast('Заявка сохранена в бланк ТЗ. Вы можете распечатать её в PDF или связаться с ПТО.');
    });

    document.getElementById('mkd-print-btn').addEventListener('click', () => {
      REM.printRFQSheet({
        org: document.getElementById('mkd-org').value.trim(),
        person: document.getElementById('mkd-person').value.trim(),
        contact: document.getElementById('mkd-phone').value.trim(),
        comment: document.getElementById('mkd-comment').value.trim()
      });
    });

    // TZ Drawer
    const drawer = document.getElementById('tz-drawer');
    const drawerBg = document.getElementById('tz-backdrop');
    const openDrawer = () => { drawer.classList.add('is-open'); drawerBg.classList.add('is-open'); REM.renderTZDrawer(); };
    const closeDrawer = () => { drawer.classList.remove('is-open'); drawerBg.classList.remove('is-open'); };

    document.querySelectorAll('[data-open-tz]').forEach((b) => b.addEventListener('click', openDrawer));
    document.getElementById('tz-close').addEventListener('click', closeDrawer);
    drawerBg.addEventListener('click', closeDrawer);
    document.getElementById('tz-clear-btn').addEventListener('click', () => REM.TZ.clear());
    document.getElementById('tz-print-btn').addEventListener('click', () => { closeDrawer(); REM.printRFQSheet(); });

    // Any "Add to TZ" declarative buttons across pages
    document.querySelectorAll('[data-add-tz-title]').forEach((btn) => {
      btn.addEventListener('click', () => {
        REM.TZ.add({
          category: btn.getAttribute('data-add-tz-cat') || 'Механообработка',
          title: btn.getAttribute('data-add-tz-title'),
          details: btn.getAttribute('data-add-tz-details') || 'По КД заказчика'
        });
      });
    });
  }

  // ====================================================================
  // Page 1: index.html — 3D Stand Controller
  // ====================================================================
  function initHero3DStand() {
    const viewport = document.getElementById('rem-3d-viewport');
    if (!viewport) return;

    if (typeof THREE === 'undefined' || !REM.SceneEngine) {
      viewport.innerHTML = '<div class="scene-fallback">Для отображения интерактивного 3D-стенда требуется доступ к библиотеке Three.js r128. Проверьте подключение к сети.</div>';
      return;
    }

    const codeEl = document.getElementById('scene-hud-code');
    const titleEl = document.getElementById('scene-hud-title');
    const teleEl = document.getElementById('scene-telemetry-readout');
    const hoverEl = document.getElementById('scene-hover-label');
    const inspEl = document.getElementById('scene-inspector');
    const inspCode = document.getElementById('insp-code');
    const inspName = document.getElementById('insp-name');
    const inspDesc = document.getElementById('insp-desc');
    const inspMat = document.getElementById('insp-mat');
    const inspLink = document.getElementById('insp-link');
    const inspAddTz = document.getElementById('insp-add-tz');

    let selectedInfo = null;

    const engine = new REM.SceneEngine(viewport, {
      onAssemblyChange: function (meta) {
        if (codeEl) codeEl.textContent = meta.code;
        if (titleEl) titleEl.textContent = meta.title;
      },
      onTelemetry: function (sph) {
        if (!teleEl) return;
        const az = Math.round(((sph.theta * 180 / Math.PI) % 360 + 360) % 360);
        const el = Math.round(90 - sph.phi * 180 / Math.PI);
        teleEl.textContent = `AZ ${String(az).padStart(3, '0')}° // EL ${el >= 0 ? '+' : ''}${el}° // R ${sph.radius.toFixed(1)}`;
      },
      onPartHover: function (info, cx, cy) {
        if (!hoverEl) return;
        if (!info) {
          hoverEl.style.display = 'none';
          return;
        }
        const rect = viewport.getBoundingClientRect();
        hoverEl.textContent = `${info.code} — ${info.name}`;
        hoverEl.style.display = 'block';
        hoverEl.style.left = Math.min(rect.width - 210, Math.max(12, cx - rect.left + 14)) + 'px';
        hoverEl.style.top = Math.max(12, cy - rect.top - 30) + 'px';
      },
      onPartSelect: function (info) {
        selectedInfo = info;
        if (!info) {
          inspEl.classList.remove('is-open');
          return;
        }
        inspCode.textContent = info.code;
        inspName.textContent = info.name;
        inspDesc.textContent = info.process;
        inspMat.textContent = info.material;
        inspLink.href = info.link;
        inspLink.textContent = info.linkLabel + ' →';
        inspEl.classList.add('is-open');
      }
    });

    // Assembly switcher tabs
    document.querySelectorAll('[data-assembly-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-assembly-id]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        engine.loadAssembly(btn.getAttribute('data-assembly-id'));
      });
    });

    // Display mode switcher
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        engine.setMode(btn.getAttribute('data-mode'));
      });
    });

    // Auto-rotate & Reset camera
    const autoBtn = document.getElementById('scene-autorotate-btn');
    if (autoBtn) {
      autoBtn.addEventListener('click', () => {
        const next = !autoBtn.classList.contains('is-active');
        autoBtn.classList.toggle('is-active', next);
        engine.setAutoRotate(next);
      });
    }

    const resetBtn = document.getElementById('scene-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => engine.resetCamera());
    }

    const closeInsp = document.getElementById('insp-close');
    if (closeInsp) {
      closeInsp.addEventListener('click', () => engine.clearSelection());
    }

    if (inspAddTz) {
      inspAddTz.addEventListener('click', () => {
        if (!selectedInfo) return;
        REM.TZ.add({
          category: '3D-узел (аналог)',
          title: `${selectedInfo.code} — ${selectedInfo.name}`,
          details: selectedInfo.process
        });
      });
    }
  }

  // ====================================================================
  // Page 2: machining.html — Expandable operation specs
  // ====================================================================
  function initMachiningPage() {
    document.querySelectorAll('[data-toggle-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.op-card');
        if (!card) return;
        const expanded = card.classList.toggle('is-expanded');
        btn.textContent = expanded ? 'Свернуть спецификацию' : 'Техническая спецификация';
      });
    });
  }

  // ====================================================================
  // Page 3: equipment.html — Category Tabs
  // ====================================================================
  function initEquipmentPage() {
    const tabs = document.querySelectorAll('[data-equip-tab]');
    const panels = document.querySelectorAll('[data-equip-panel]');
    if (!tabs.length) return;
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const key = tab.getAttribute('data-equip-tab');
        tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        panels.forEach((p) => p.classList.toggle('is-active', p.getAttribute('data-equip-panel') === key));
      });
    });
  }

  // ====================================================================
  // Page 4: quality.html — GOST Tables Renderer
  // ====================================================================
  function initQualityPage() {
    const thBody = document.getElementById('gost-threads-body');
    if (thBody) {
      thBody.innerHTML = REM.GOST_THREADS.map((r) => `
        <tr>
          <td class="mono text-amber" style="font-weight:600">${r.thread}</td>
          <td class="mono">${r.pitchCoarse} мм</td>
          <td class="mono">${r.pitchFine} мм</td>
          <td class="mono text-blue">Ø ${r.drillCoarse} мм</td>
          <td class="text-secondary">${r.note}</td>
        </tr>
      `).join('');
    }
    const raBody = document.getElementById('gost-ra-body');
    if (raBody) {
      raBody.innerHTML = REM.GOST_ROUGHNESS.map((r) => `
        <tr>
          <td class="mono text-amber" style="font-weight:600">${r.ra}</td>
          <td class="mono text-blue">${r.rz}</td>
          <td>${r.method}</td>
          <td class="text-secondary">${r.usage}</td>
        </tr>
      `).join('');
    }
  }

  // ====================================================================
  // Page 5: contacts.html — Schematic Map, CAD File Viewer & RFQ Form
  // ====================================================================
  function initContactsPage() {
    // Interactive site schematic focus
    const mapBtns = document.querySelectorAll('[data-map-focus]');
    const mapCaption = document.getElementById('map-focus-caption');
    const pinOffice = document.getElementById('svg-pin-office');
    const pinPlant = document.getElementById('svg-pin-plant');

    mapBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-map-focus');
        mapBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        if (target === 'office') {
          if (pinOffice) pinOffice.setAttribute('opacity', '1');
          if (pinPlant) pinPlant.setAttribute('opacity', '0.45');
          if (mapCaption) mapCaption.textContent = 'Офис и ПТО: ул. П. С. Кулагина, зд. 28, офис 555 — приём КД, договорная работа, выдача расчётов.';
        } else if (target === 'plant') {
          if (pinOffice) pinOffice.setAttribute('opacity', '0.45');
          if (pinPlant) pinPlant.setAttribute('opacity', '1');
          if (mapCaption) mapCaption.textContent = 'Производственная площадка: ул. П. С. Кулагина, 28/7А — мехобработка, участок ТВЧ, ОТК, отгрузка.';
        } else {
          if (pinOffice) pinOffice.setAttribute('opacity', '1');
          if (pinPlant) pinPlant.setAttribute('opacity', '1');
          if (mapCaption) mapCaption.textContent = 'Обе площадки расположены в промышленном узле ул. П. С. Кулагина (г. Барнаул) в пешей доступности друг от друга.';
        }
      });
    });

    // Local CAD/Document Previewer
    const dropzone = document.getElementById('cad-dropzone');
    const fileInput = document.getElementById('cad-file-input');
    const stageEl = document.getElementById('cad-viewer-stage');
    const metaEl = document.getElementById('cad-viewer-meta');
    const filesListEl = document.getElementById('attached-files-list');

    if (dropzone && stageEl && REM.LocalFileViewer) {
      const viewer = new REM.LocalFileViewer(stageEl, metaEl);
      const attachedFiles = [];

      function renderAttached() {
        if (!filesListEl) return;
        if (!attachedFiles.length) {
          filesListEl.innerHTML = '';
          return;
        }
        filesListEl.innerHTML = attachedFiles.map((f, idx) => `
          <div class="attached-file-chip">
            <span>${REM.escapeHtml(f.name)} <span class="text-muted">(${(f.size / 1024).toFixed(1)} КБ)</span></span>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn--ghost btn--xs" data-view-idx="${idx}">Просмотр</button>
              <button type="button" class="btn btn--ghost btn--xs" data-rm-idx="${idx}">X</button>
            </div>
          </div>
        `).join('');

        filesListEl.querySelectorAll('[data-view-idx]').forEach((b) => {
          b.addEventListener('click', () => viewer.previewFile(attachedFiles[parseInt(b.getAttribute('data-view-idx'), 10)]));
        });
        filesListEl.querySelectorAll('[data-rm-idx]').forEach((b) => {
          b.addEventListener('click', () => {
            attachedFiles.splice(parseInt(b.getAttribute('data-rm-idx'), 10), 1);
            renderAttached();
          });
        });
      }

      function handleFiles(fileList) {
        if (!fileList || !fileList.length) return;
        Array.from(fileList).forEach((f) => attachedFiles.push(f));
        renderAttached();
        viewer.previewFile(attachedFiles[attachedFiles.length - 1]);
      }

      dropzone.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => handleFiles(fileInput.files));

      dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        handleFiles(e.dataTransfer.files);
      });

      const demoStlBtn = document.getElementById('demo-stl-btn');
      if (demoStlBtn) {
        demoStlBtn.addEventListener('click', () => handleFiles([viewer.createDemoSTLFile()]));
      }
      const demoDxfBtn = document.getElementById('demo-dxf-btn');
      if (demoDxfBtn) {
        demoDxfBtn.addEventListener('click', () => handleFiles([viewer.createDemoDXFFile()]));
      }

      // Contacts RFQ form submit & print
      const form = document.getElementById('contacts-rfq-form');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const org = document.getElementById('cf-org').value.trim();
          const person = document.getElementById('cf-person').value.trim();
          const contact = document.getElementById('cf-contact').value.trim();
          const batch = document.getElementById('cf-batch').value;
          const comment = document.getElementById('cf-comment').value.trim();
          const names = attachedFiles.map((f) => f.name).join(', ');

          REM.TZ.add({
            category: 'Заявка в ПТО',
            title: `${org} (${batch})`,
            details: `${comment || 'Изготовление по КД заказчика'}${names ? ' | Файлы: ' + names : ''}`
          });

          REM.printRFQSheet({
            org: org,
            person: person,
            contact: contact,
            batch: batch,
            comment: `${comment}${names ? '\nПриложенные файлы КД: ' + names : ''}`
          });
        });

        const printOnly = document.getElementById('cf-print-btn');
        if (printOnly) {
          printOnly.addEventListener('click', () => {
            REM.printRFQSheet({
              org: document.getElementById('cf-org').value.trim(),
              person: document.getElementById('cf-person').value.trim(),
              contact: document.getElementById('cf-contact').value.trim(),
              batch: document.getElementById('cf-batch').value,
              comment: document.getElementById('cf-comment').value.trim()
            });
          });
        }
      }
    }

    // Sync TZ preview strip on contacts page
    REM.syncContactsTZPreview = function () {
      const box = document.getElementById('contacts-tz-summary');
      if (!box) return;
      const items = REM.TZ.load();
      if (!items.length) {
        box.innerHTML = '<span class="mono text-muted" style="font-size:0.78rem">В бланке ТЗ пока нет сохранённых позиций — вы можете заполнить форму вручную или добавить расчёты из разделов «Механообработка» / «Оборудование».</span>';
      } else {
        box.innerHTML = `<div class="mono text-amber" style="font-size:0.76rem;margin-bottom:6px">ПРИКРЕПЛЕНО ИЗ СБОРЩИКА ТЗ (${items.length}):</div>` +
          items.map((it) => `<div style="font-size:0.82rem;color:var(--text-secondary)">• <strong>${REM.escapeHtml(it.title)}</strong> — ${REM.escapeHtml(it.details)}</div>`).join('');
      }
    };
    REM.syncContactsTZPreview();
  }

  // Boot
  document.addEventListener('DOMContentLoaded', function () {
    injectGlobalOverlays();
    bindGlobalChrome();
    REM.initCommandPalette();
    REM.initCopyButtons();
    REM.TZ.notify();

    initHero3DStand();
    initMachiningPage();
    REM.initMassCalculator();
    initEquipmentPage();
    REM.initEquipmentConfigurator();
    initQualityPage();
    REM.initQualityChecklist();
    initContactsPage();
  });
})(window);