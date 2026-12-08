# Архитектура

## Стек
TypeScript (strict) · Vite (сборка) · Vitest + jsdom (тесты) · без UI-фреймворков — DOM собирается вручную.

## Структура
```
src/
  shared/                общий код popup и background, без DOM
    i18n/                t(), плюралы через Intl.PluralRules, fmt (даты/числа по языку), ленивая загрузка
      locales/*.json     53 языка (набор Chrome Web Store); en.json — эталон (MsgKey = keyof en)
                         en_GB/es_419 — только отличия, поле "@extends" указывает базовый язык
    api/                 сетевые клиенты: rdap, dns (dns.google DoH), ip (ipwho.is, ipify), tranco
    net.ts               getJSON: таймаут 15 с, ошибки → AppError
    errors.ts            AppError(ключ перевода), сериализация ошибок в storage
    domain.ts stats.ts   чистые функции: домены/IP/PTR, медиана, оценка визитов, тренд
    storage.ts           типизированная обёртка chrome.storage.local, TTL-кэш (cache:*), чистка
    settings.ts          { warnDays, theme, lang, a11y } + санитайзер, очередь записи, состояние онбординга
    subs.ts              подписки: добавление, проверка, diff снимков, интервалы
  background/
    index.ts             только регистрация слушателей (alarms, storage, install/startup)
    alarms.ts badge.ts   чистая логика: план будильников, текст/подсказка бейджа
  popup/
    popup.html           разметка с data-i18n / data-i18n-<attr>
    popup.css            токены тем: :root (light), [data-theme=dark], prefers-color-scheme
    main.ts              загрузка: тема + a11y → язык → applyI18n → вкладки → онбординг
    router.ts            вкладки по шаблону WAI-ARIA Tabs (←/→/Home/End, roving tabindex), хуки onShow
    theme.ts             data-theme на <html> + зеркало в localStorage (без вспышки)
    a11y.ts              настройки доступности → data-font/contrast/motion/spacing/focus/links на <html>
    ui/dom.ts            el(), section(), makeCopyable() (клик/Enter/Пробел), applyI18n()
    ui/controls.ts       segmented (радиогруппа с клавиатурой), switchRow (checkbox role=switch), a11yControls
    ui/sections.ts       карточки из данных API (чистые, без fetch)
    views/               myip · search · subs · settings — по файлу на вкладку
    onboarding/          index (состояния первого запуска) · welcome (экран доступности) · tour · modal (inert + ловушка фокуса)
public/                  копируется как есть: icons/
scripts/
  build.mjs              2 сборки Vite на цель: popup (HTML-entry) и background (один IIFE-файл)
  manifest.mjs           единый манифест → Chrome (service_worker) / Firefox (scripts + gecko)
  locales.mjs            генерирует _locales/<код>/messages.json из locales/*.json (+ en_US = en)
  zip.mjs                ZIP на чистом Node (пути с «/», как требует AMO)
  screenshots/           capture.mjs (playwright-core + установленный Chrome/Edge) и demo-shim.js (мок API и сети)
docs/screenshots/        картинки для README
tests/                   зеркалит src/; helpers/chrome-mock.ts — in-memory chrome.*
```

## Решения
- **Background — один классический скрипт (IIFE).** Работает и как service worker в Chrome,
  и как background script в Firefox без `type: module`.
- **Язык выбирается в расширении**, а не только `chrome.i18n`: тот не умеет переключаться на лету.
  `_locales/` используется только для имени/описания в манифесте и магазинах.
  Смена языка перезагружает попап на той же вкладке.
- **Ошибки и история изменений хранятся структурно** (ключ + параметры), а не готовым текстом —
  поэтому показываются на текущем языке. Старые текстовые записи v1 отображаются как есть.
- **Тема:** `auto` = атрибута нет, работает `prefers-color-scheme`; `light`/`dark` — явный `data-theme`.
- **Слушатели storage фильтруют ключи** (`sub:*`, `settings`) — запись кэша не дёргает будильники и бейдж.
- **Кэш** лежит под `cache:*`, просроченные записи и ключи v1 (`myip`, `tranco:*`) чистятся при старте.
- **Поиск защищён от гонок**: результат устаревшего запроса не перезаписывает новый.

## Доступность
- Все параметры — независимые флаги в `settings.a11y`; применяются как `data-*` на `<html>`, остальное делает CSS.
  Размер текста масштабирует и ширину попапа (`--scale`), все размеры в `em`.
- Высокий контраст накладывается поверх выбранной темы (отдельные токены для светлой и тёмной).
- «Без анимаций» дополняет системный `prefers-reduced-motion`, а не заменяет его.
- `scroll-margin-top` не даёт липкой панели вкладок перекрыть элемент в фокусе (WCAG 2.4.11).
- Модальные слои (приветствие, тур) делают фон `inert`, держат фокус внутри и закрываются по Escape.

## Первый запуск
`onboarding` в storage: `pending` (ставит background при `reason === 'install'`, на иконке синий NEW)
→ `welcome` (экран показан; системные контраст/анимации предвыбраны один раз) → `tour` → `done`.
Если ключа нет (обновление со старой версии) — считается `done`. Закрыли попап посреди тура — тур продолжится при следующем открытии.
В Chrome 127+ background пробует открыть попап сам (`action.openPopup`), иначе ждёт клика по значку.

## Скриншоты
`npm run screenshots` собирает `dist/chrome`, подкладывает `demo-shim.js` (фиктивные chrome.* и fetch с демо-данными
на документационных адресах 203.0.113.0/24, 198.51.100.0/24, 2001:db8::/32, AS64496–64511, домены example.*) и снимает 8 кадров в 2×.

## Языки
- Словари — JSON, по файлу на язык; имя файла = папка `_locales` (pt_BR), код в коде — BCP 47 (pt-BR) для Intl.
- Попап импортирует только выбранный язык (`import.meta.glob` → отдельный чанк на язык), фон — всё в одном файле (~0.5 МБ).
- 12 «неизменяемых» ключей (DNSSEC, NS, ASN, WHOIS…) можно не переводить — берутся из английского (`INVARIANT_KEYS`).
- Определение языка: точное совпадение → алиасы (zh-HK→zh-TW, nb→no, iw→he, pt→pt-BR, en-AU→en-GB) → любая
  испанская региональная версия, кроме es-ES → es-419 → базовый код.
- RTL (ar, fa, he): `dir="rtl"` на `<html>`, логические CSS-свойства, стрелки ←/→ зеркалятся в табах, радиогруппах и туре,
  значения строк с `dir="auto"` (латинский домен внутри арабского интерфейса не ломается).
- Тесты на каждый язык: полнота ключей, совпадение `{плейсхолдеров}`, все формы множественного числа из Intl.PluralRules
  (у ar их 6, у sl 4), нет непереведённых строк, нет смешения алфавитов, описание магазина ≤ 132 символов.

## Добавить язык
1. `src/shared/i18n/locales/<код>.json` (можно `"@extends": "<база>"` и только отличия).
2. Код в `LANGS` и имя в `LANG_NAMES` (`src/shared/i18n/index.ts`), при RTL — в `RTL_LANGS`.
3. `npm test` покажет недостающие ключи и формы.

## Совместимость данных
Ключи storage те же, что в 1.x (`sub:<домен>`, `settings`), поля только добавлены.

## Firefox / AMO
`data_collection_permissions: { required: ['browsingActivity'] }` — домены и IP уходят в публичные
RDAP/DNS/гео-сервисы. Если ваша трактовка политики AMO другая — поправьте в `scripts/manifest.mjs`.
