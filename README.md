# WHOIS Lookup (Chrome / Firefox, MV3)

Публичная информация о домене, IP и сайте: RDAP/WHOIS, DNS, хостинг, ASN, геолокация,
оценка популярности (Tranco) и подписки на окончание регистрации доменов.

Интерфейс: English / Русский / Українська, светлая / тёмная / системная тема,
настройки доступности, приветственный экран и тур по окну при первой установке.

## Скриншоты

Сняты на английском интерфейсе с демо-данными (`npm run screenshots`).

| Мой IP | Поиск: домен, популярность |
|---|---|
| ![My IP: your public IP, provider, location and browser details](docs/screenshots/01-my-ip.png) | ![Lookup: RDAP/WHOIS and Tranco popularity for a domain](docs/screenshots/02-lookup.png) |
| **Поиск: DNS и хостинг (тёмная тема)** | **Подписки на сроки регистрации** |
| ![Lookup in dark theme: DNS records and hosting IP](docs/screenshots/03-lookup-dns-dark.png) | ![Watchlist: domains sorted by expiry, the soonest highlighted in red](docs/screenshots/04-watchlist.png) |
| **Настройки: тема, язык, доступность** | **Первый запуск: сначала доступность** |
| ![Settings in dark theme: theme, language and accessibility switches](docs/screenshots/05-settings-dark.png) | ![First-run screen with accessibility options shown before anything else](docs/screenshots/06-first-run-accessibility.png) |
| **Тур по окну** | **Высокий контраст + крупный текст + заметный фокус** |
| ![Guided tour highlighting the lookup form, step 4 of 7](docs/screenshots/07-tour.png) | ![Watchlist with high contrast, large text and a thick yellow focus ring](docs/screenshots/08-high-contrast-large-text.png) |

## Возможности
- **Мой IP** — IPv4/IPv6, PTR, провайдер, ASN, геолокация, данные браузера; предупреждение, если часовой пояс браузера не совпадает с поясом IP (признак VPN/прокси).
- **Поиск** — RDAP/WHOIS (регистратор, даты, статусы, NS, DNSSEC, abuse), DNS (A, AAAA, MX, NS, TXT), хостинг по IP, ранг Tranco с трендом и грубой оценкой визитов, ссылки на полный WHOIS, ICANN, crt.sh, Wayback.
- **Подписки** — фоновая проверка доменов по расписанию, журнал изменений (продление, регистратор, статусы, NS), красный счётчик на иконке при приближении окончания.
- **Доступность** — размер текста (обычный / крупный / очень крупный), высокий контраст (поверх светлой и тёмной темы), без анимаций, увеличенные интервалы текста, заметный фокус клавиатуры, подчёркнутые ссылки. Полная работа с клавиатуры: ←/→ по вкладкам, Enter/Пробел копирует значение, корректные роли и подписи для экранных дикторов.
- **Первый запуск** — после установки на иконке появляется синий значок NEW; при первом открытии показывается экран доступности (с учётом системных настроек контраста и анимаций), затем тур по окну из 7 шагов. Тур можно пройти снова в ⚙ Настройках.

## Требования
Node.js 20+ (проверено на 22 и 24).

## Команды
```bash
npm install            # один раз
npm run build          # dist/chrome и dist/firefox
npm run dev            # пересборка dist/chrome при изменениях (после правки — «Обновить» расширение)
npm test               # Vitest
npm run coverage       # отчёт покрытия в coverage/
npm run typecheck      # tsc для src и для тестов
npm run check          # typecheck + test + build
npm run zip            # + dist/whois-lookup-<версия>-<chrome|firefox>.zip для магазинов
npm run screenshots    # пересоздать docs/screenshots (нужен установленный Chrome или Edge; путь можно задать в CHROME_PATH)
```

## Установка собранного расширения
**Chrome/Edge/Brave:** `chrome://extensions` → «Режим разработчика» → «Загрузить распакованное» → папка `dist/chrome`.
**Firefox:** `about:debugging#/runtime/this-firefox` → «Загрузить временное дополнение» → `dist/firefox/manifest.json`.
(Для постоянной установки в Firefox расширение нужно подписать через addons.mozilla.org — загружайте `npm run zip`-архив.)

Чтобы снова увидеть экран первого запуска при разработке, удалите расширение и загрузите его заново.

## Настройки
Вкладка ⚙: тема, язык, параметры доступности, «Показать тур ещё раз».
Подписки и настройки предыдущих версий подхватываются без миграции; при обновлении экран первого запуска не показывается.

Устройство проекта — в [ARCHITECTURE.md](ARCHITECTURE.md).
