# LocalHost — a pocket local web server

A native Android app: serves HTML sites from phone storage at `http://127.0.0.1:<port>` and opens them in the browser or in the built-in viewer. Interface in English and Russian, Material 3 / Material You design.

**Ready APK:** `LocalHost.apk` — built by `tools/build.sh` and stored next to the project. Binaries are not committed to git: ready builds are in **Releases** on GitHub (or build it yourself, see below).

## Features

- **Site source**
  - built-in demo site (works immediately, no files);
  - site folder via the system folder picker (`index.html`, nested styles, scripts, images, fonts);
  - a single HTML file via the system file picker.
- **Port** in the **1024–49151** range: manual entry, ±1 buttons, quick picks `3000 / 5173 / 5500 / 8000 / 8080`, live "Free / In use / Invalid" check and validation.
- **Local network access** (toggle): by default the server listens only on `127.0.0.1`; with the toggle on — all interfaces, and shows an address like `http://192.168.x.x:<port>` for other devices on the same Wi‑Fi.
- **Presets**: saved "name + port + source + icon + color" bundles. Add, edit, duplicate, delete (with one-tap undo), reset to defaults and launch with one tap. Five standard presets: LocalHost 8080 (demo), Vite 5173, Python http.server 8000, Live Server 5500, Node.js 3000.
- **Request log**: method, path, colored status code, time; request count, bytes sent and uptime counters; clear with confirmation.
- **Design**: theme "Light / System / Dark", dynamic wallpaper color on Android 12+ and 7 brand palettes (Indigo, Azure, Teal, Forest, Rose, Amber, Graphite), three contrast levels, auto-start server on app open.
- **Language**: English and Russian. By default follows the system language (Russian for Russian locale, English otherwise), can be switched manually on the Design tab: "System / Русский / English". Translates the whole UI, notification, built-in viewer, server error pages and folder listings, and error messages. Default names ("Демо-сайт", "Пресет N") are stored in one canonical form and displayed in the selected language.
- **Server** runs in a foreground service: keeps serving in the background, with a "Stop" button in the notification. Saved source and settings are restored after app restart.
- **Preview**: built-in window with Back / Forward / Reload / Open in browser / Close buttons in the current theme colors, or open in the system browser.
- **Server itself**: HTTP/1.1, `GET`/`HEAD`, `Range` (206/416), `index.html` for folders, redirects to `/` for directories, folder listing without `index.html`, error pages 404/403/405/431/414 (in the app language), MIME types by extension and from the provider, protection against root escape (`..`, `%2e%2e`, `\0`).
- Offline, no ads or analytics; notification permission is requested once on first server start.

## Installation

1. Open `LocalHost.apk` on your phone (e.g. via a file manager) and allow installation from this source.
2. Launch **LocalHost**. On first server start Android may ask for notification permission — allow it to see the stop notification.
3. Requires Android 8.0+ (minSdk 26, targetSdk 34).

## How to use

1. On the **Server** tab tap the "Site source" card and choose a site folder, an HTML file or the demo site. Adjacent CSS/JS are not served for a single HTML file — choose a folder for a full site.
2. Check the port (1024–49151). The badge immediately shows whether it is free.
3. If needed, enable "Local network access".
4. Press the big power button. The address `http://127.0.0.1:<port>`, "Open in browser" and "Preview" buttons, and stats appear.
5. **Presets** tab — save your favorite port and source bundles ("New preset" button or card menu). The "Launch" button on a card applies the preset and starts the server.
6. **Log** tab — live server requests; "Clear" resets the log and counters.
7. **Design** tab — theme, palette, contrast, language ("System / Русский / English"), auto-start, and "How to use" / "About technologies" sheets.

## Technical details

- Package: `kentgoroo.localhost`, version 1.0.0.
- Client: WebView with a local `assets/www/index.html` page (HTML/CSS/JS) and `window.Android` bridge (Java).
- Localization: Russian strings are keys of the `I18N_EN` dictionary in `core.js`; the native part (`ServerManager.tr`, notification, preview) takes the language from the saved `app_lang` preference, synced by the UI via `setLang`.
- Server and source storage: `ServerManager` (custom HTTP server on `ServerSocket`, 8-thread pool, log up to 200 entries, folder index up to 30,000 files). Source is read via SAF (`DocumentsContract`), URI permissions are persisted.
- Theme: colors are generated offline with Material Color Utilities 0.4.0 (`assets/www/mcu.bundle.js`), `SchemeTonalSpot`; system bars are tinted by the native part.
- Service: `ServerService` (foreground, `specialUse` type, notification with "Stop" action).
- Icons: Material Symbols Rounded, Roboto font (stored in `assets/www`).
- Signature: APK is signed with v2 + v3 schemes (test key `Kentgoroo`; a custom key is required for store publishing).

## Building from source

Build does not need Gradle:

```sh
cd LocalHost
sh tools/build.sh
```

Requires JDK 17+, Python 3 and Android SDK (`platforms/android-34+` and `build-tools` with `aapt2`, `d8`, `apksig`). The script looks for the SDK in `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `~/Android/Sdk`, `~/Library/Android/sdk` and `/opt/android-sdk`; paths can be set via `ANDROID_JAR`, `R8JAR`, `APKSIGJAR`, `AAPT2`, `AAPT2LIB`.

```sh
cd LocalHost
sh tools/build.sh            # builds LocalHost.apk in the project root
```

Steps: `aapt2 compile` → `aapt2 link` (resources, manifest, `assets`) → `javac` (Java 8 bytecode) → `d8` (dex) → `tools/adddex.py` (APK packaging) → `tools/Sign.java` (`apksig`: v1+v2+v3 signing).

To sign with your own key: `KEYSTORE=/path/to/key.p12 STOREPASS=password sh tools/build.sh`. If no key is specified (and there is no local build key on the phone), a debug PKCS12 is created in `build/work/`.

Layout:

- `src/kentgoroo/localhost/` — `ServerManager.java`, `Bridge.java`, `MainActivity.java`, `ServerService.java`, `PreviewActivity.java`, `Bars.java`;
- `assets/www/` — UI: `index.html`, `styles.css`, `core.js` (state, theme, utilities), `views.js` (screens and sheets), `app.js` (flows), `icons.js`, `mcu.bundle.js`, fonts;
- `assets/demo/` — built-in demo site;
- `res/` — manifest resources, themes, icons;
- `tools/` — `build.sh`, `Sign.java`, `adddex.py`.

## License

[MIT](LICENSE) © 2026 Kentgoroo — free to use, modify and distribute with attribution and without warranty.

## Limitations

- Only `GET` and `HEAD`; no HTTPS and no server-side scripts (PHP, Node, etc.) — static files only.
- One active source per server; changing the source restarts a running server.
- One supported `Range` per request (multiple ranges are served as the full file).
- If Android kills the app process, the server stops; on normal backgrounding it keeps running in the foreground service.

---

# LocalHost — карманный локальный веб-сервер

Нативное Android-приложение: раздаёт HTML-сайты из памяти телефона по `http://127.0.0.1:<порт>` и открывает их в браузере или во встроенном просмотре. Интерфейс на русском и английском, оформление — Material 3 / Material You.

**Готовый APK:** `LocalHost.apk` — собирается скриптом `tools/build.sh` и лежит рядом с проектом. Бинарники в git не коммитятся: готовые сборки — в разделе **Releases** на GitHub (или соберите сами, см. ниже).

## Что умеет

- **Источник сайта**
  - встроенный демо-сайт (работает сразу, без файлов);
  - папка с сайтом через системный выбор папок (`index.html`, вложенные стили, скрипты, картинки, шрифты);
  - один HTML-файл через системный выбор файлов.
- **Порт** в диапазоне **1024–49151**: ручной ввод, кнопки ±1, быстрый выбор `3000 / 5173 / 5500 / 8000 / 8080`, живая проверка «Свободен / Занят / Неверный» и авто‑валидация.
- **Доступ по локальной сети** (переключатель): по умолчанию сервер слушает только `127.0.0.1`, с включённым переключателем — все интерфейсы, и показывает адрес вида `http://192.168.x.x:<порт>` для других устройств в той же Wi‑Fi.
- **Пресеты**: сохранённые связки «название + порт + источник + иконка + цвет». Можно добавлять, редактировать, дублировать, удалять (с возвратом одним нажатием), сбрасывать к стандартным и запускать одним касанием. Есть 5 стандартных пресетов: LocalHost 8080 (демо), Vite 5173, Python http.server 8000, Live Server 5500, Node.js 3000.
- **Журнал запросов**: метод, путь, цветной код ответа, время; счётчики запросов, отданных байт и времени работы; подтверждаемая очистка.
- **Дизайн**: тема «Светлая / Системная / Тёмная», динамический цвет из обоев на Android 12+ и 7 фирменных палитр (Индиго, Лазурь, Бирюза, Лес, Роза, Янтарь, Графит), три уровня контраста, автозапуск сервера при открытии приложения.
- **Язык**: русский и английский. По умолчанию выбирается по языку системы (русский для русской локали, иначе английский), вручную переключается на вкладке «Дизайн»: «Системный / Русский / English». Переводится весь интерфейс, уведомление, встроенный просмотр, страницы ошибок и листинги папок сервера, а также сообщения об ошибках. Названия по умолчанию («Демо-сайт», «Пресет N») хранятся в одном виде, а показываются на выбранном языке.
- **Сервер** работает в foreground-службе: продолжает раздавать сайт в фоне, в уведомлении есть кнопка «Остановить». После перезапуска приложения сохранённый источник и настройки подхватываются.
- **Просмотр**: встроенное окно с кнопками «Назад / Вперёд / Обновить / Открыть в браузере / Закрыть» в цветах текущей темы, либо открытие системного браузера.
- **Сам сервер**: HTTP/1.1, `GET`/`HEAD`, `Range` (206/416), `index.html` для папок, редиректы на `/` для каталогов, листинг папок без `index.html`, страницы ошибок 404/403/405/431/414 (на языке приложения), MIME-типы по расширению и от провайдера, защита от выхода за корень (`..`, `%2e%2e`, `\0`).
- Офлайн, без рекламы и аналитики; разрешение на уведомления запрашивается один раз при первом запуске сервера.

## Установка

1. Откройте `LocalHost.apk` на телефоне (например, через проводник) и разрешите установку из этого источника.
2. Запустите **LocalHost**. При первом запуске сервера Android может спросить разрешение на уведомления — согласитесь, чтобы видеть уведомление с кнопкой остановки.
3. Требуется Android 8.0+ (minSdk 26, targetSdk 34).

## Как пользоваться

1. На вкладке **«Сервер»** нажмите карточку «Источник сайта» и выберите папку с сайтом, HTML-файл или демо-сайт. У одиночного HTML-файла соседние CSS/JS не раздаются — для полноценного сайта выбирайте папку.
2. Проверьте порт (1024–49151). Бейдж сразу показывает, свободен ли он.
3. При необходимости включите «Доступ по локальной сети».
4. Нажмите большую кнопку питания. Появятся адрес `http://127.0.0.1:<порт>`, кнопки «Открыть в браузере» и «Просмотр», статистика.
5. Вкладка **«Пресеты»** — сохраните любимые связки порта и источника (кнопка «Новый пресет» или меню карточки). Кнопка «Запуск» на карточке применяет пресет и запускает сервер.
6. Вкладка **«Журнал»** — запросы к серверу в реальном времени; «Очистить» сбрасывает журнал и счётчики.
7. Вкладка **«Дизайн»** — тема, палитра, контраст, язык («Системный / Русский / English»), автозапуск, справка «Как пользоваться» и «О технологиях».

## Технические детали

- Пакет: `kentgoroo.localhost`, версия 1.0.0.
- Клиент: WebView с локальной страницей `assets/www/index.html` (HTML/CSS/JS) и мостом `window.Android` (Java).
- Локализация: русские строки — ключи словаря `I18N_EN` в `core.js`; нативная часть (`ServerManager.tr`, уведомление, просмотр) берёт язык из сохранённой настройки `app_lang`, которую интерфейс синхронизирует через `setLang`.
- Сервер и хранение источника: `ServerManager` (собственный HTTP-сервер на `ServerSocket`, пул из 8 потоков, журнал до 200 записей, индекс папки до 30 000 файлов). Источник читается через SAF (`DocumentsContract`), права на URI сохраняются.
- Тема: цвета строятся офлайн через Material Color Utilities 0.4.0 (файл `assets/www/mcu.bundle.js`), `SchemeTonalSpot`; системные панели перекрашиваются нативной частью.
- Служба: `ServerService` (foreground, тип `specialUse`, уведомление с действием «Остановить»).
- Иконки: Material Symbols Rounded, шрифт Roboto (лежат в `assets/www`).
- Подпись: APK подписан схемами v2 + v3 (тестовый ключ `Kentgoroo`; для публикации в магазине нужен свой ключ).

## Сборка из исходников

Сборка не требует Gradle:

```sh
cd LocalHost
sh tools/build.sh
```

Нужны JDK 17+, Python 3 и Android SDK (`platforms/android-34+` и `build-tools` с `aapt2`, `d8`, `apksig`). Скрипт сам ищет SDK в `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `~/Android/Sdk`, `~/Library/Android/sdk` и `/opt/android-sdk`; пути можно задать вручную переменными `ANDROID_JAR`, `R8JAR`, `APKSIGJAR`, `AAPT2`, `AAPT2LIB`.

```sh
cd LocalHost
sh tools/build.sh            # соберёт LocalHost.apk в корне проекта
```

Шаги: `aapt2 compile` → `aapt2 link` (ресурсы, манифест, `assets`) → `javac` (Java 8 bytecode) → `d8` (dex) → `tools/adddex.py` (упаковка APK) → `tools/Sign.java` (`apksig`: подпись v1+v2+v3).

Для подписи можно задать свой ключ: `KEYSTORE=/путь/к/ключу.p12 STOREPASS=пароль sh tools/build.sh`. Если ключ не указан (и нет ключа локальной сборки на телефоне), создаётся отладочный PKCS12 в `build/work/`.

Структура:

- `src/kentgoroo/localhost/` — `ServerManager.java`, `Bridge.java`, `MainActivity.java`, `ServerService.java`, `PreviewActivity.java`, `Bars.java`;
- `assets/www/` — интерфейс: `index.html`, `styles.css`, `core.js` (состояние, тема, утилиты), `views.js` (экраны и шторки), `app.js` (сценарии), `icons.js`, `mcu.bundle.js`, шрифты;
- `assets/demo/` — встроенный демо-сайт;
- `res/` — манифест-ресурсы, темы, иконки;
- `tools/` — `build.sh`, `Sign.java`, `adddex.py`.

## Лицензия

[MIT](LICENSE) © 2026 Kentgoroo — код можно свободно использовать, изменять и распространять с указанием авторства и без гарантий.

## Ограничения

- Только `GET` и `HEAD`; без HTTPS и без выполнения серверных скриптов (PHP, Node и т. п.) — раздаётся статика.
- Один активный источник на сервер; при смене источника работающий сервер перезапускается.
- Один поддерживаемый диапазон `Range` за запрос (несколько диапазонов отдаются как полный файл).
- Если Android завершит процесс приложения, сервер остановится; при обычном сворачивании он продолжает работать в foreground-службе.
