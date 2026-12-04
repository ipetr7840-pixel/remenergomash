(function (global) {
  'use strict';
  const REM = (global.REM = global.REM || {});
  const STORAGE_KEY = 'remenergomash_tz_draft_v1';

  // ====================================================================
  // 1. Persistent TZ / RFQ Specification Store (localStorage)
  // ====================================================================
  const TZ = {
    load: function () {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    },
    save: function (items) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch (e) {}
      this.notify();
    },
    add: function (item) {
      const items = this.load();
      items.push({
        id: 'tz-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        category: item.category || 'Позиция',
        title: item.title,
        details: item.details || '',
        createdAt: new Date().toLocaleDateString('ru-RU')
      });
      this.save(items);
      if (REM.toast) REM.toast(`Добавлено в бланк ТЗ: ${item.title}`);
    },
    remove: function (id) {
      const items = this.load().filter((x) => x.id !== id);
      this.save(items);
    },
    clear: function () {
      this.save([]);
      if (REM.toast) REM.toast('Бланк ТЗ очищен');
    },
    notify: function () {
      const items = this.load();
      document.querySelectorAll('[data-tz-count]').forEach((el) => {
        el.textContent = items.length;
        el.setAttribute('data-count', String(items.length));
      });
      if (typeof REM.renderTZDrawer === 'function') {
        REM.renderTZDrawer();
      }
      if (typeof REM.syncContactsTZPreview === 'function') {
        REM.syncContactsTZPreview();
      }
    }
  };
  REM.TZ = TZ;

  // ====================================================================
  // 2. Printable A4 RFQ / TZ Specification Generator
  // ====================================================================
  REM.printRFQSheet = function (extraMeta) {
    const items = TZ.load();
    const c = REM.COMPANY;
    const meta = extraMeta || {};
    const root = document.getElementById('print-sheet-root');
    if (!root) return;

    const today = new Date().toLocaleDateString('ru-RU');
    const rowsHtml = items.length
      ? items.map((it, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(it.category)}</strong></td>
            <td>${escapeHtml(it.title)}</td>
            <td>${escapeHtml(it.details || 'По КД заказчика')}</td>
          </tr>`).join('')
      : '<tr><td colspan="4">Позиции не добавлены — заполнить вручную по приложенному комплекту КД.</td></tr>';

    root.innerHTML = `
      <div class="rfq-sheet">
        <div class="rfq-sheet__header">
          <div>
            <div class="rfq-sheet__title">ЗАЯВКА / ПРЕДВАРИТЕЛЬНОЕ ТЗ НА ИЗГОТОВЛЕНИЕ</div>
            <div>Получатель: <strong>${c.name}</strong> (${c.city})</div>
            <div>Офис/ПТО: ${c.officeAddress} | Производство: ${c.plantAddress}</div>
          </div>
          <div class="rfq-sheet__meta">
            <div>Дата: ${today}</div>
            <div>ИНН ${c.inn} / ОГРН ${c.ogrn}</div>
            <div>Тел.: ${c.phone}</div>
          </div>
        </div>

        <div class="rfq-sheet__block">
          <div class="rfq-sheet__block-title">1. Сведения о заказчике</div>
          <table class="rfq-sheet__table">
            <tr>
              <th style="width:28%">Организация</th>
              <td>${escapeHtml(meta.org || '_____________________________________________')}</td>
            </tr>
            <tr>
              <th>Контактное лицо</th>
              <td>${escapeHtml(meta.person || '_____________________________________________')}</td>
            </tr>
            <tr>
              <th>Телефон / Email</th>
              <td>${escapeHtml(meta.contact || '_____________________________________________')}</td>
            </tr>
            <tr>
              <th>Характер заказа</th>
              <td>${escapeHtml(meta.batch || 'По КД заказчика (единичное / серийное производство)')}</td>
            </tr>
          </table>
        </div>

        <div class="rfq-sheet__block">
          <div class="rfq-sheet__block-title">2. Перечень операций, расчётов и требований</div>
          <table class="rfq-sheet__table">
            <thead>
              <tr>
                <th style="width:6%">№</th>
                <th style="width:20%">Категория</th>
                <th style="width:30%">Наименование</th>
                <th>Технические параметры / примечание</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        ${meta.comment ? `
        <div class="rfq-sheet__block">
          <div class="rfq-sheet__block-title">3. Дополнительные комментарии и приложенные файлы КД</div>
          <div>${escapeHtml(meta.comment)}</div>
        </div>` : ''}

        <div class="rfq-sheet__sign">
          <div>Представитель заказчика: <span class="rfq-sheet__sign-line"></span></div>
          <div>Согласование ПТО ООО «Ремэнергомаш»: <span class="rfq-sheet__sign-line"></span></div>
        </div>

        <div class="rfq-sheet__foot">
          ${c.disclaimer}
        </div>
      </div>
    `;

    document.body.classList.add('printing-rfq');
    window.print();
    setTimeout(() => document.body.classList.remove('printing-rfq'), 500);
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  REM.escapeHtml = escapeHtml;

  // ====================================================================
  // 3. Theoretical Blank Mass Calculator (machining.html)
  // ====================================================================
  REM.initMassCalculator = function () {
    const form = document.getElementById('mass-calc-form');
    if (!form) return;

    const alloySel = document.getElementById('calc-alloy');
    REM.ALLOYS.forEach((a) => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `${a.name} (${a.density.toFixed(2)} г/см³)`;
      alloySel.appendChild(opt);
    });

    let activeShape = 'round';
    const shapeBtns = form.querySelectorAll('[data-shape]');
    const fieldsWrap = document.getElementById('calc-dim-fields');
    const bpBox = document.getElementById('calc-blueprint');

    const SHAPES = {
      round: {
        label: 'Круг / Пруток',
        fields: [
          { id: 'd', label: 'Диаметр D, мм', val: 80, min: 1 },
          { id: 'l', label: 'Длина L, мм', val: 450, min: 1 }
        ],
        svg: `<svg viewBox="0 0 260 120" width="240" height="110" aria-hidden="true">
          <circle cx="62" cy="60" r="34" fill="none" stroke="#F3F4F6" stroke-width="1.5"/>
          <line x1="20" y1="60" x2="104" y2="60" stroke="#38BDF8" stroke-dasharray="6 3" stroke-width="1"/>
          <line x1="62" y1="18" x2="62" y2="102" stroke="#38BDF8" stroke-dasharray="6 3" stroke-width="1"/>
          <text x="68" y="24" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">Ø D</text>
          <rect x="132" y="26" width="104" height="68" fill="rgba(56,189,248,0.06)" stroke="#F3F4F6" stroke-width="1.5"/>
          <line x1="124" y1="60" x2="244" y2="60" stroke="#38BDF8" stroke-dasharray="8 3 2 3" stroke-width="1"/>
          <line x1="132" y1="106" x2="236" y2="106" stroke="#F59E0B" stroke-width="1"/>
          <text x="178" y="117" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">L</text>
        </svg>`
      },
      pipe: {
        label: 'Труба / Втулка',
        fields: [
          { id: 'd', label: 'Наружный диаметр D, мм', val: 110, min: 2 },
          { id: 's', label: 'Толщина стенки s, мм', val: 14, min: 0.5 },
          { id: 'l', label: 'Длина L, мм', val: 320, min: 1 }
        ],
        svg: `<svg viewBox="0 0 260 120" width="240" height="110" aria-hidden="true">
          <circle cx="64" cy="60" r="36" fill="rgba(56,189,248,0.08)" stroke="#F3F4F6" stroke-width="1.5"/>
          <circle cx="64" cy="60" r="22" fill="#0E1116" stroke="#38BDF8" stroke-width="1.3"/>
          <text x="68" y="20" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">Ø D / s</text>
          <rect x="132" y="24" width="102" height="72" fill="none" stroke="#F3F4F6" stroke-width="1.5"/>
          <line x1="132" y1="38" x2="234" y2="38" stroke="#38BDF8" stroke-dasharray="4 3" stroke-width="1.1"/>
          <line x1="132" y1="82" x2="234" y2="82" stroke="#38BDF8" stroke-dasharray="4 3" stroke-width="1.1"/>
          <text x="178" y="114" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">L</text>
        </svg>`
      },
      hex: {
        label: 'Шестигранник',
        fields: [
          { id: 'a', label: 'Размер под ключ S, мм', val: 46, min: 2 },
          { id: 'l', label: 'Длина L, мм', val: 300, min: 1 }
        ],
        svg: `<svg viewBox="0 0 260 120" width="240" height="110" aria-hidden="true">
          <polygon points="62,24 93,42 93,78 62,96 31,78 31,42" fill="rgba(56,189,248,0.08)" stroke="#F3F4F6" stroke-width="1.5"/>
          <line x1="31" y1="108" x2="93" y2="108" stroke="#F59E0B" stroke-width="1"/>
          <text x="56" y="118" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">S</text>
          <rect x="132" y="28" width="102" height="64" fill="none" stroke="#F3F4F6" stroke-width="1.5"/>
          <line x1="132" y1="48" x2="234" y2="48" stroke="#38BDF8" stroke-width="1"/>
          <line x1="132" y1="72" x2="234" y2="72" stroke="#38BDF8" stroke-width="1"/>
          <text x="178" y="110" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">L</text>
        </svg>`
      },
      plate: {
        label: 'Плита / Лист',
        fields: [
          { id: 'w', label: 'Ширина B, мм', val: 240, min: 1 },
          { id: 'h', label: 'Толщина H, мм', val: 35, min: 1 },
          { id: 'l', label: 'Длина L, мм', val: 360, min: 1 }
        ],
        svg: `<svg viewBox="0 0 260 120" width="240" height="110" aria-hidden="true">
          <polygon points="36,78 156,78 214,44 94,44" fill="rgba(56,189,248,0.09)" stroke="#F3F4F6" stroke-width="1.4"/>
          <polygon points="36,78 156,78 156,96 36,96" fill="rgba(245,158,11,0.12)" stroke="#F3F4F6" stroke-width="1.4"/>
          <polygon points="156,78 214,44 214,62 156,96" fill="none" stroke="#F3F4F6" stroke-width="1.4"/>
          <text x="86" y="112" fill="#F59E0B" font-family="JetBrains Mono" font-size="11">L × B × H</text>
        </svg>`
      }
    };

    function renderInputs() {
      const cfg = SHAPES[activeShape];
      bpBox.innerHTML = cfg.svg;
      fieldsWrap.innerHTML = cfg.fields.map((f) => `
        <div class="field-group">
          <label class="field-label" for="dim-${f.id}">${f.label}</label>
          <input class="input mono" type="number" step="0.5" min="${f.min}" id="dim-${f.id}" data-dim="${f.id}" value="${f.val}">
        </div>
      `).join('');
      fieldsWrap.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', recalc));
      recalc();
    }

    let lastCalcSummary = null;

    function recalc() {
      const alloy = REM.ALLOYS.find((a) => a.id === alloySel.value) || REM.ALLOYS[0];
      const qty = Math.max(1, parseInt(document.getElementById('calc-qty').value, 10) || 1);
      const allowancePct = Math.max(0, parseFloat(document.getElementById('calc-allowance').value) || 0);
      const getVal = (id) => Math.max(0, parseFloat((document.getElementById('dim-' + id) || {}).value) || 0);

      let volumeMm3 = 0;
      let dimSummary = '';
      let warn = '';

      if (activeShape === 'round') {
        const d = getVal('d'), l = getVal('l');
        volumeMm3 = Math.PI * Math.pow(d / 2, 2) * l;
        dimSummary = `Ø${d} × L${l} мм`;
      } else if (activeShape === 'pipe') {
        const d = getVal('d'), s = getVal('s'), l = getVal('l');
        const innerR = Math.max(0, d / 2 - s);
        if (s * 2 >= d && d > 0) warn = 'Толщина стенки ≥ радиуса — расчёт как сплошной круг.';
        volumeMm3 = Math.PI * (Math.pow(d / 2, 2) - Math.pow(innerR, 2)) * l;
        dimSummary = `Ø${d} × стенка ${s} × L${l} мм`;
      } else if (activeShape === 'hex') {
        const a = getVal('a'), l = getVal('l');
        volumeMm3 = (Math.sqrt(3) / 2) * a * a * l;
        dimSummary = `S${a} × L${l} мм`;
      } else if (activeShape === 'plate') {
        const w = getVal('w'), h = getVal('h'), l = getVal('l');
        volumeMm3 = w * h * l;
        dimSummary = `${l} × ${w} × ${h} мм`;
      }

      const volCm3 = volumeMm3 / 1000;
      const unitKg = (volCm3 * alloy.density / 1000) * (1 + allowancePct / 100);
      const totalKg = unitKg * qty;

      document.getElementById('res-unit-mass').textContent = unitKg.toFixed(2) + ' кг';
      document.getElementById('res-total-mass').textContent = totalKg.toFixed(2) + ' кг';
      document.getElementById('res-volume').textContent = volCm3.toFixed(1) + ' см³';
      document.getElementById('res-density').textContent = alloy.density.toFixed(2) + ' г/см³';
      const warnEl = document.getElementById('calc-warn');
      if (warnEl) warnEl.textContent = warn;

      lastCalcSummary = {
        category: 'Расчёт заготовки',
        title: `${SHAPES[activeShape].label} (${dimSummary})`,
        details: `${alloy.name}, припуск ${allowancePct}%, кол-во ${qty} шт., масса 1 шт.: ${unitKg.toFixed(2)} кг, партия: ${totalKg.toFixed(2)} кг`
      };
    }

    shapeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        shapeBtns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        activeShape = btn.getAttribute('data-shape');
        renderInputs();
      });
    });

    alloySel.addEventListener('change', recalc);
    document.getElementById('calc-qty').addEventListener('input', recalc);
    document.getElementById('calc-allowance').addEventListener('input', recalc);

    const addBtn = document.getElementById('calc-add-tz');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (lastCalcSummary) TZ.add(lastCalcSummary);
      });
    }

    renderInputs();
  };

  // ====================================================================
  // 4. Equipment Questionnaire Configurator (equipment.html)
  // ====================================================================
  REM.initEquipmentConfigurator = function () {
    const wiz = document.getElementById('equip-wizard');
    if (!wiz) return;

    let step = 1;
    const totalSteps = 4;
    const stepTabs = wiz.querySelectorAll('[data-wstep]');
    const panes = wiz.querySelectorAll('[data-wpane]');
    const prevBtn = document.getElementById('wiz-prev');
    const nextBtn = document.getElementById('wiz-next');

    function collectData() {
      const getRadio = (name) => {
        const el = wiz.querySelector(`input[name="${name}"]:checked`);
        return el ? el.value : 'Не указано';
      };
      const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value.trim() : '');
      const checks = Array.from(wiz.querySelectorAll('input[name="w-opts"]:checked')).map((c) => c.value);

      return {
        type: getRadio('w-type'),
        process: getVal('w-process') || 'По технологическому заданию заказчика',
        material: getVal('w-material') || 'По КД заказчика',
        partDim: getVal('w-dims') || 'Уточняется по чертежу',
        duty: getRadio('w-duty'),
        cooling: getRadio('w-cooling'),
        options: checks.length ? checks.join(', ') : 'Базовая комплектация по ТЗ',
        notes: getVal('w-notes') || 'Без дополнительных примечаний'
      };
    }

    function renderSummary() {
      const d = collectData();
      const box = document.getElementById('wiz-summary');
      if (!box) return;
      box.innerHTML = `
        <div class="tech-table-wrap">
          <table class="tech-table">
            <tbody>
              <tr><th style="width:34%">Тип установки</th><td><strong>${escapeHtml(d.type)}</strong></td></tr>
              <tr><th>Технологическая задача</th><td>${escapeHtml(d.process)}</td></tr>
              <tr><th>Материал / рабочая среда</th><td>${escapeHtml(d.material)}</td></tr>
              <tr><th>Габариты и особенности изделия</th><td>${escapeHtml(d.partDim)}</td></tr>
              <tr><th>Режим эксплуатации</th><td>${escapeHtml(d.duty)}</td></tr>
              <tr><th>Контур охлаждения / питание</th><td>${escapeHtml(d.cooling)}</td></tr>
              <tr><th>Требования к комплектации</th><td>${escapeHtml(d.options)}</td></tr>
              <tr><th>Примечания</th><td>${escapeHtml(d.notes)}</td></tr>
            </tbody>
          </table>
        </div>
      `;
    }

    function updateStep() {
      stepTabs.forEach((tab) => {
        const s = parseInt(tab.getAttribute('data-wstep'), 10);
        tab.classList.toggle('is-active', s === step);
        tab.classList.toggle('is-done', s < step);
      });
      panes.forEach((p) => {
        p.classList.toggle('is-active', parseInt(p.getAttribute('data-wpane'), 10) === step);
      });
      prevBtn.disabled = step === 1;
      prevBtn.style.opacity = step === 1 ? '0.45' : '1';
      nextBtn.style.display = step === totalSteps ? 'none' : 'inline-flex';
      if (step === totalSteps) renderSummary();
    }

    stepTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        step = parseInt(tab.getAttribute('data-wstep'), 10);
        updateStep();
      });
    });

    prevBtn.addEventListener('click', () => { if (step > 1) { step--; updateStep(); } });
    nextBtn.addEventListener('click', () => { if (step < totalSteps) { step++; updateStep(); } });

    const saveBtn = document.getElementById('wiz-save-tz');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const d = collectData();
        TZ.add({
          category: 'Опросный лист',
          title: d.type,
          details: `Задача: ${d.process}; Материал/среда: ${d.material}; Габариты: ${d.partDim}; Режим: ${d.duty}; Охлаждение: ${d.cooling}; Опции: ${d.options}`
        });
      });
    }

    const printBtn = document.getElementById('wiz-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        const d = collectData();
        TZ.add({
          category: 'Опросный лист',
          title: d.type,
          details: `Задача: ${d.process}; Материал/среда: ${d.material}; Режим: ${d.duty}; Опции: ${d.options}`
        });
        REM.printRFQSheet({ comment: `Опросный лист: ${d.type}. Примечания: ${d.notes}` });
      });
    }

    updateStep();
  };

  // ====================================================================
  // 5. Quality ЕСКД Readiness Checklist (quality.html)
  // ====================================================================
  REM.initQualityChecklist = function () {
    const listEl = document.getElementById('kd-checklist-items');
    if (!listEl) return;

    listEl.innerHTML = REM.QUALITY_CHECKLIST.map((item) => `
      <label class="check-row">
        <input type="checkbox" data-chk-id="${item.id}" data-req="${item.required ? '1' : '0'}">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px">
            <span class="mono text-blue" style="font-size:0.74rem">${item.code}</span>
            <strong style="color:var(--text-primary);font-size:0.9rem">${item.title}</strong>
            ${item.required ? '<span class="tag tag--amber">Обязательно</span>' : '<span class="tag">Рекомендуется</span>'}
          </div>
          <div class="text-secondary" style="font-size:0.82rem">${item.desc}</div>
        </div>
      </label>
    `).join('');

    const inputs = listEl.querySelectorAll('input[type="checkbox"]');
    const pctEl = document.getElementById('chk-pct');
    const barEl = document.getElementById('chk-bar');
    const statusEl = document.getElementById('chk-status');
    const missingEl = document.getElementById('chk-missing');

    function evaluate() {
      let checked = 0;
      let reqTotal = 0;
      let reqDone = 0;
      const missingReq = [];

      inputs.forEach((inp, idx) => {
        const isReq = inp.getAttribute('data-req') === '1';
        if (isReq) reqTotal++;
        if (inp.checked) {
          checked++;
          if (isReq) reqDone++;
        } else if (isReq) {
          missingReq.push(REM.QUALITY_CHECKLIST[idx].code + ' — ' + REM.QUALITY_CHECKLIST[idx].title);
        }
      });

      const pct = Math.round((checked / inputs.length) * 100);
      pctEl.textContent = pct + '%';
      barEl.style.width = pct + '%';

      if (reqDone === reqTotal) {
        statusEl.className = 'tag tag--ok';
        statusEl.textContent = 'КОМПЛЕКТ КД ГОТОВ К ПЕРЕДАЧЕ В ПТО';
        barEl.style.backgroundColor = 'var(--status-ok)';
        missingEl.innerHTML = '<span class="text-secondary">Все базовые требования ЕСКД выполнены. Документацию можно направлять на технологическую проработку.</span>';
      } else {
        statusEl.className = 'tag tag--amber';
        statusEl.textContent = `НЕ ХВАТАЕТ ОБЯЗАТЕЛЬНЫХ ПУНКТОВ: ${reqTotal - reqDone}`;
        barEl.style.backgroundColor = 'var(--accent-amber)';
        missingEl.innerHTML = '<div class="mono text-muted" style="font-size:0.74rem;margin-bottom:6px">Необходимо уточнить:</div>' +
          missingReq.map((m) => `<div style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:4px">• ${m}</div>`).join('');
      }
    }

    inputs.forEach((i) => i.addEventListener('change', evaluate));

    const saveBtn = document.getElementById('chk-save-tz');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const doneCodes = [];
        inputs.forEach((inp, idx) => {
          if (inp.checked) doneCodes.push(REM.QUALITY_CHECKLIST[idx].code);
        });
        TZ.add({
          category: 'Проверка КД (ЕСКД)',
          title: `Готовность комплекта КД: ${pctEl.textContent}`,
          details: doneCodes.length ? `Отмечены пункты: ${doneCodes.join(', ')}` : 'Требуется помощь ПТО в формировании КД'
        });
      });
    }

    evaluate();
  };

  // ====================================================================
  // 6. Ctrl+K Quick Engineering Search Palette
  // ====================================================================
  REM.initCommandPalette = function () {
    const backdrop = document.getElementById('cmd-palette');
    const input = document.getElementById('cmd-input');
    const resultsEl = document.getElementById('cmd-results');
    if (!backdrop || !input || !resultsEl) return;

    let selectedIdx = 0;
    let currentList = REM.SEARCH_INDEX.slice();

    function open() {
      backdrop.classList.add('is-open');
      input.value = '';
      render('');
      setTimeout(() => input.focus(), 20);
    }

    function close() {
      backdrop.classList.remove('is-open');
    }

    function render(q) {
      const term = q.trim().toLowerCase();
      currentList = REM.SEARCH_INDEX.filter((item) => {
        if (!term) return true;
        return (item.title + ' ' + item.cat + ' ' + item.keys).toLowerCase().includes(term);
      });
      selectedIdx = 0;
      if (!currentList.length) {
        resultsEl.innerHTML = '<div style="padding:18px;font-family:var(--font-mono);font-size:0.8rem;color:var(--text-muted)">Ничего не найдено по запросу.</div>';
        return;
      }
      resultsEl.innerHTML = currentList.map((item, idx) => `
        <div class="palette-item ${idx === 0 ? 'is-selected' : ''}" data-pidx="${idx}">
          <div>
            <div class="palette-item__title">${item.title}</div>
            <div class="palette-item__meta">${item.url}</div>
          </div>
          <span class="tag">${item.cat}</span>
        </div>
      `).join('');

      resultsEl.querySelectorAll('.palette-item').forEach((el) => {
        el.addEventListener('click', () => {
          const i = parseInt(el.getAttribute('data-pidx'), 10);
          if (currentList[i]) window.location.href = currentList[i].url;
        });
      });
    }

    function highlight() {
      resultsEl.querySelectorAll('.palette-item').forEach((el, idx) => {
        el.classList.toggle('is-selected', idx === selectedIdx);
      });
    }

    document.querySelectorAll('[data-open-palette]').forEach((btn) => btn.addEventListener('click', open));
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });

    input.addEventListener('input', () => render(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = Math.min(currentList.length - 1, selectedIdx + 1);
        highlight();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = Math.max(0, selectedIdx - 1);
        highlight();
      } else if (e.key === 'Enter' && currentList[selectedIdx]) {
        e.preventDefault();
        window.location.href = currentList[selectedIdx].url;
      }
    });

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (backdrop.classList.contains('is-open')) close();
        else open();
      } else if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
        close();
      }
    });
  };

  // ====================================================================
  // 7. Clipboard Copy Helper (1-click requisites)
  // ====================================================================
  REM.initCopyButtons = function () {
    document.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const txt = btn.getAttribute('data-copy-text');
        const label = btn.getAttribute('data-copy-label') || 'Данные';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(() => {
            if (REM.toast) REM.toast(`${label} скопировано в буфер обмена`);
          }).catch(() => fallbackCopy(txt, label));
        } else {
          fallbackCopy(txt, label);
        }
      });
    });

    function fallbackCopy(txt, label) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      if (REM.toast) REM.toast(`${label} скопировано`);
    }
  };
})(window);