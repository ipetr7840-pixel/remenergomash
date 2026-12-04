(function () {
  'use strict';
  window.REM_DATA = {
    alloys: [
      { id: 'steel', name: 'Сталь (конструкционная)', density: 7.85 },
      { id: 'stainless', name: 'Нержавеющая сталь', density: 7.9 },
      { id: 'brass', name: 'Латунь', density: 8.5 },
      { id: 'titanium', name: 'Титан', density: 4.5 },
      { id: 'aluminium', name: 'Алюминий', density: 2.7 }
    ],
    operations: [
      { id: 'turning', cat: 'cut', name: 'Токарная обработка с ЧПУ' },
      { id: 'milling', cat: 'cut', name: 'Фрезерная обработка с ЧПУ' },
      { id: 'gear', cat: 'teeth', name: 'Зуборезные операции' },
      { id: 'spline', cat: 'teeth', name: 'Шлицевые операции' },
      { id: 'heat', cat: 'heat', name: 'Закалка ТВЧ и термическая обработка' },
      { id: 'grinding', cat: 'grind', name: 'Круглая и плоская шлифовка' }
    ],
    equipment: {
      tvch: {
        name: 'Оборудование ТВЧ',
        families: ['Закалочные установки ТВЧ', 'Установки нагрева под пайку и обработку'],
        processes: ['Поверхностная закалка', 'Пайка', 'Нагрев под обработку'],
        reqLabel: 'Требования к слою и твёрдости (по КД)'
      },
      uz: {
        name: 'Ультразвуковое оборудование',
        families: ['Ванны кавитационной очистки', 'Ультразвуковые генераторы и излучатели'],
        processes: ['Кавитационная очистка', 'Ультразвуковая обработка'],
        reqLabel: 'Среда и требования к очистке'
      },
      eterm: {
        name: 'Электротермическое оборудование',
        families: ['Камерные электротермические комплексы', 'Проходные комплексы нагрева'],
        processes: ['Нагрев', 'Сушка', 'Отпуск'],
        reqLabel: 'Рабочая температура и требования (по ТЗ)'
      }
    },
    directions: [
      { value: 'mech', label: 'Механообработка по чертежам заказчика' },
      { value: 'heat', label: 'Закалка ТВЧ и термообработка' },
      { value: 'tvch', label: 'Оборудование ТВЧ' },
      { value: 'eterm', label: 'Электротермическое оборудование' },
      { value: 'uz', label: 'Ультразвуковое оборудование' },
      { value: 'other', label: 'Другое' }
    ],
    fileRules: { extensions: ['pdf', 'step', 'stp', 'dxf', 'dwg', 'cdw', 'zip'], maxFiles: 10, maxBytes: 50 * 1024 * 1024 },
    search: [
      { title: 'О заводе', type: 'Раздел', href: 'index.html', keywords: 'главная о заводе направления цикл 3d модель узел' },
      { title: 'Механообработка по КД', type: 'Раздел', href: 'machining.html', keywords: 'механообработка кд чертежи операции каталог' },
      { title: 'Оборудование ТВЧ и УЗ', type: 'Раздел', href: 'equipment.html', keywords: 'оборудование твч уз электротермия каталог серии' },
      { title: 'Процесс и ОТК', type: 'Раздел', href: 'quality.html', keywords: 'процесс отк контроль качество регламент опк' },
      { title: 'Контакты и ПТО', type: 'Раздел', href: 'contacts.html', keywords: 'контакты пто адрес реквизиты инн телефон форма' },
      { title: 'Токарная обработка с ЧПУ', type: 'Операция', href: 'machining.html#op-turning', keywords: 'токарная чпу вал тела вращения' },
      { title: 'Фрезерная обработка с ЧПУ', type: 'Операция', href: 'machining.html#op-milling', keywords: 'фрезерная чпу плоскости карманы корпус' },
      { title: 'Зуборезные операции', type: 'Операция', href: 'machining.html#op-gear', keywords: 'зуборезные зубья колесо венец модуль' },
      { title: 'Шлицевые операции', type: 'Операция', href: 'machining.html#op-spline', keywords: 'шлицы шлицевой вал втулка' },
      { title: 'Закалка ТВЧ и термообработка', type: 'Операция', href: 'machining.html#op-heat', keywords: 'закалка твч термообработка индуктор слой' },
      { title: 'Круглая и плоская шлифовка', type: 'Операция', href: 'machining.html#op-grinding', keywords: 'шлифовка круглая плоская шероховатость' },
      { title: 'Калькулятор массы заготовки', type: 'Инструмент', href: 'machining.html#calculator', keywords: 'калькулятор масса вес заготовка круг труба шестигранник плита плотность' },
      { title: 'Конфигуратор опросного листа', type: 'Инструмент', href: 'equipment.html#configurator', keywords: 'конфигуратор опросный лист тз оборудование' },
      { title: 'Чек-лист готовности КД', type: 'Инструмент', href: 'quality.html#checklist', keywords: 'чеклист готовность кд ескд step dxf dwg pdf' },
      { title: 'Закалочные установки ТВЧ', type: 'Оборудование', href: 'equipment.html', keywords: 'твч закалка установка генератор индуктор' },
      { title: 'Ультразвуковая ванна кавитационной очистки', type: 'Оборудование', href: 'equipment.html', keywords: 'уз ультразвук ванна очистка кавитация' },
      { title: 'Электротермический комплекс', type: 'Оборудование', href: 'equipment.html', keywords: 'электротермия камера нагрев печь' },
      { title: 'Передать КД в ПТО', type: 'Действие', href: '#open-kd', keywords: 'передать кд пто заявка сопроводительный лист форма' }
    ]
  };
})();