# Сайт ООО «Ремэнергомаш»

Статический сайт без сборки. Файлы:

- `index.html` — разметка пяти разделов (SPA).
- `style.css` — дизайн-система и стили.
- `app.js` — маршруты (History API), аккордеоны, конструктор маршрута, каталог, форма ПТО, сопроводительный лист.
- `scene.js` — 3D-сцена Three.js (механический узел).
- `favicon.svg` — временная иконка, замените на утверждённую.
- `dev-server.py` — только для локального просмотра. На хостинге не нужен.

Адреса: `/`, `/machining`, `/equipment`, `/production`, `/contacts`. Пути к файлам в HTML абсолютные (`/style.css`), поэтому двойной клик по `index.html` работать не будет: нужен сервер.

## Локальный запуск

1. Установите Python 3 (python.org).
2. В папке проекта выполните: `python3 dev-server.py` (в Windows: `py dev-server.py`).
3. Откройте http://localhost:8080 и проверьте прямые ссылки, например http://localhost:8080/contacts.

Нужен интернет: Three.js и GSAP подключаются с cdnjs, шрифты Inter и JetBrains Mono с Google Fonts. Без них сайт работает с запасными шрифтами и статичной схемой вместо 3D.

## Публикация на Cloudflare Pages

1. Установите Git (git-scm.com) и GitHub Desktop (desktop.github.com), войдите в аккаунт GitHub.
2. GitHub Desktop: File, New repository. Имя, например, `remenergomash-site`, папка — эта папка проекта. Нажмите Create repository.
3. Нажмите Commit to main, затем Publish repository (можно сделать приватным).
4. Cloudflare Dashboard: Workers & Pages, Create, вкладка Pages, Connect to Git. Выберите репозиторий.
5. Настройки сборки: Framework preset — None; Build command — пусто; Build output directory — `/` (корень).
6. Нажмите Save and Deploy. Каждый следующий коммит в `main` будет публиковаться автоматически.
7. Проверка: откройте адрес `*.pages.dev`, затем напрямую `/machining`, `/equipment`, `/production`, `/contacts`; обновите страницу на каждом; проверьте кнопки «Назад» и «Вперёд»; на телефоне проверьте меню и форму.

Маршрутизация: пока в проекте нет файла `404.html`, Cloudflare Pages сам отдаёт `index.html` для неизвестных путей. Поэтому правило `/* /index.html 200` в `_redirects` не нужно, а файл `404.html` добавлять нельзя.

## Что заменить перед запуском

- Фотографии предприятия: блоки `.photo-slot` в `index.html` (заглушки с подписью «Концептуальная заглушка»). Положите снимки в `assets/` и замените `<div class="photo-frame">` на `<img src="/assets/имя.jpg" alt="..." loading="lazy">`.
- Технические данные оборудования: в паспортных разворотах стоит «Технические характеристики уточняются по документации предприятия».
- Домен: после выбора добавьте `canonical` и `og:image`/`og:url` с абсолютным адресом.
- Проверьте владельцем: ИНН, адреса, телефон, ФИО директора.
