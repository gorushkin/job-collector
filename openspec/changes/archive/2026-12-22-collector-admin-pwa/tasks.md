## 1. Исходник и иконки

- [x] 1.1 Сохранить предоставленный исходник маскота (PNG 811×798 с прозрачным фоном вне круга) в `apps/admin/branding/icon-source.png`, вне раздаваемой статики
- [x] 1.2 Изготовить `apps/admin/public/icons/icon-192.png` и `apps/admin/public/icons/icon-512.png`: квадратный прозрачный холст, полный круглый значок по центру, без искажения пропорций
- [x] 1.3 Изготовить `apps/admin/public/icons/icon-maskable-512.png`: непрозрачный квадрат с полноформатным синим фоном из иконки, без внешней чёрной обводки, кот и значимые детали внутри центрального круга диаметром до 80%
- [x] 1.4 Изготовить `apps/admin/public/apple-touch-icon.png` 180×180: непрозрачный полноформатный синий квадрат с котом, без прозрачности и без скругления углов
- [x] 1.5 Изготовить `apps/admin/public/favicon.ico` с размерами 16, 32 и 48 px на основе упрощённого маскота без усов и мелких деталей
- [x] 1.6 Визуально проверить favicon в размере 16 px, maskable-иконку под круглой и сквиркльной масками, а также отсутствие прозрачных пикселей у maskable- и Apple-иконок

## 2. Манифест и разметка

- [x] 2.1 Создать `apps/admin/public/manifest.webmanifest` с полями `id`, `name`, `short_name`, `lang`, `start_url`, `scope`, `display`, `theme_color`, `background_color` и массивом `icons` по design.md
- [x] 2.2 Добавить в `apps/admin/index.html` ссылки на manifest, favicon и apple-touch-icon, а также мета-теги `theme-color`, `apple-mobile-web-app-capable` и `apple-mobile-web-app-title`, не меняя `lang`, `viewport` и `<title>`
- [x] 2.3 Проверить, что исходник не попал в `apps/admin/public` и что манифест и иконки используют абсолютные пути от корня

## 3. Тесты и сборка

- [x] 3.1 Расширить фикстуру `apps/api/src/admin-static/admin-static.spec.ts` файлами manifest, favicon, apple-touch-icon и иконок из `public`
- [x] 3.2 Добавить проверки, что manifest и иконки отдаются по корневым путям без ключа с типами `application/manifest+json`, `image/png` и ICO, а не содержимым `index.html`
- [x] 3.3 Добавить проверки, что отсутствующий файл с расширением получает `404`, а клиентские маршруты по-прежнему получают `index.html`
- [x] 3.4 Добавить проверку фактического `apps/admin/public/manifest.webmanifest`: валидный JSON, обязательные поля и `purpose` у иконок, существование указанных файлов иконок
- [x] 3.5 Выполнить сборку Admin, проверить наличие новых файлов в `dist` и запустить тесты Admin и API

## 4. Документация и ручная проверка

- [x] 4.1 Дополнить README разделом об установке Collector Admin как webapp: Chrome/Edge на десктопе, Android, Safari/iOS, отсутствие офлайн-режима и особенность хранения ключа доступа на iOS
- [x] 4.2 Проверить в Chrome DevTools → Application → Manifest, что манифест найден, иконки загружаются, ошибок нет и доступна установка
- [x] 4.3 Установить приложение с локального или production URL, убедиться, что оно открывается отдельным окном на `/searches` с иконкой и именем «Job Collector», а ввод ключа доступа работает как раньше
- [x] 4.4 Убедиться, что в изменениях нет service worker, Web Push, собственной кнопки установки и иконки в шапке или на экране входа
