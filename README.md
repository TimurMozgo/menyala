# МЕНЯЛА
- Открыть: двойной клик по index.html. Админка: admin.html.
- Папку video держать рядом с index.html.
- Настоящих оплат и сервера нет; настройки админки живут в этом браузере.
- Исходники в src. Сборка: npm install && npm run build.

## Ветка zvezdy: продажа звёзд за USDT
- Обмен гривны и GRAM скрыт флагом `EXCHANGE` в `src/config.ts`, код на месте.
- Страница оператора: `index.html#operator`.
- Сервер: Google Таблица «Меняла: заявки» (скрипт `sheets/Code.gs`), адрес в `API` в `src/server.ts`. Функция Supabase в `supabase/` пока не используется.
- Сервер: `supabase/migrations` и `supabase/functions/menyala` (публикуется с `verify_jwt = false`, ключ проверяет сама функция).
- Секреты только в панели Supabase: `MENYALA_OPERATOR_KEY` (от 16 символов), по желанию `MENYALA_BOT_TOKEN` и `MENYALA_OPERATOR_CHAT`.
- Проверка сервера на пустой базе: из `supabase/functions/menyala` запустить `TEST_DB=postgres://… deno test -A --no-lock`.

## Заявки на Google Таблице

`sheets/Code.gs` заменяет функцию Supabase: инструкция в начале файла. После развертывания впишите адрес веб-приложения в `API` в `src/server.ts` и соберите заново.
