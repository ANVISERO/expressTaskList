# Список дел · Express и PostgreSQL

Веб-приложение для ведения списков дел. Пользователь входит по токену, выбирает список по `runId`, добавляет дела, меняет названия, отмечает выполнение и удаляет записи. Сервер берёт логин и ФИО автора из конфигурации. Интерфейс хранит токен в памяти вкладки до выхода или перезагрузки. [Приложение на VPS](https://208.123.185.179:33659/)

Express обслуживает интерфейс и JSON API по одному адресу. Маршрут `GET /login/` возвращает логин автора. Маршруты `/api/` требуют заголовок `Authorization: Bearer <токен>`. Модуль `app.js` проверяет поля и типы данных, а `db.js` передаёт значения в PostgreSQL через переменные `psql` с экранированием SQL-литералов. Данные хранятся в таблице `todo.tasks` и сохраняются после перезапуска приложения.

### Выбор площадки

Приложение размещено на VPS в отдельном Docker-проекте `todo-336587`. PostgreSQL 16 хранит данные в именованном томе. У приложения и проверяющего отдельные роли PostgreSQL. Проверяющий подключается к учебной таблице по TLS на порту `33658`. Caddy обслуживает HTTPS на порту `33659` и передаёт запросы в Express. VPS позволяет выделить отдельный экземпляр PostgreSQL и дать прямой доступ к нему через SQL-клиент.

| Вариант, проверка 03.12.2026 | Оплата и хранение | Подключение и результат проверки |
|---|---|---|
| Helios ИТМО, PostgreSQL | Учебная схема в базе `studs`. Квота диска не указана в материалах курса. | Внутреннее подключение через `psql -h pg -d studs`. DNS разрешил имя Helios, вход и возможность выдать отдельную роль не проверялись. [Кафедра ИТМО](https://se.ifmo.ru/web/guest/courses/dbis) |
| Timeweb Cloud, PostgreSQL | Платный сервис. Объём диска и стоимость зависят от конфигурации. | Для внешнего доступа нужен публичный IP. Документация доступна, прямой запрос страницы тарифа завершился по тайм-ауту. [Тариф](https://timeweb.cloud/services/postgresql) · [Подключение](https://timeweb.cloud/docs/dbaas/postgresql/connect-to-database) |
| Supabase, PostgreSQL | Free, 500 МБ на проект. После недели без активности проект может приостановиться. | Прямое подключение использует IPv6, session pooler доступен по IPv4. Страница тарифа вернула HTTP 200, панель требует входа. [Тариф](https://supabase.com/pricing) · [Подключение](https://supabase.com/docs/guides/database/connecting-to-postgres) |

### Схема

| Поле API = столбец todo.tasks | Тип PostgreSQL | Назначение |
|---|---|---|
| id | uuid | Первичный ключ, генерирует БД |
| ownerLogin | text | Логин из конфигурации сервера |
| title | text | Название после trim, 1–200 символов |
| done | boolean | Изначально false |
| runId | text | Идентификатор списка, 1–64 символа |
| createdAt | timestamptz | Время создания, API возвращает ISO 8601 в UTC |

### Локальный запуск

Требуются Node.js 22.12+, `psql` 15+ и отдельная база PostgreSQL. Локальная проверка прошла на Node.js 22.12.0, Express 4.22.3 и PostgreSQL 15.13. В `ADMIN_URL` укажите строку подключения владельца базы. При первом запуске `schema.sql` создаёт таблицу и индекс, а `roles.sql` создаёт две роли и запрашивает для них пароли.

```sh
npm ci
cp .env.example .env
chmod 600 .env
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f schema.sql
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -f roles.sql
openssl rand -hex 32
```

Запишите сгенерированный токен в `API_TOKEN`, а строку подключения роли `todo_app` в `DATABASE_URL`. Кодируйте специальные символы пароля для URL. Если локальный PostgreSQL работает без TLS, добавьте `?sslmode=disable` к строке подключения. После запуска откройте [http://localhost:3000/](http://localhost:3000/) и войдите по токену.

```sh
npm test
npm start
```

Для интеграционной проверки задайте `REVIEW_DATABASE_URL` для роли `todo_review` и адрес приложения в `PUBLIC_URL`. Команда `npm run verify:db` проверяет на отдельном списке, что изменения через HTTP видны в SQL и наоборот. Для подключения к базе на VPS укажите `sslmode=verify-full` и путь к `.tls/db-ca.crt` в `sslrootcert`.

### Запуск в Docker на VPS

Скопируйте `.env.example` в `.env` с правами `0600`. Задайте `API_TOKEN`, `TODO_ADMIN_PASSWORD`, `TODO_APP_PASSWORD` и `TODO_REVIEW_PASSWORD` четырьмя отдельными значениями из `openssl rand -hex 32`. В команде ниже `PUBLIC_IPV4` обозначает адрес VPS. Compose создаёт учебную базу и роли при инициализации тома. Сохраняйте том и сертификаты между обновлениями.

```sh
sh deploy/create-db-cert.sh PUBLIC_IPV4
docker compose up -d --build --wait
docker compose -f compose.yaml -f compose.direct.yaml up -d gateway
```

Для публичного доступа добавьте `deploy/direct.Caddyfile` в Caddy с доверенным сертификатом на IP VPS. Проверьте конфигурацию командой `caddy validate` и примените её через `caddy reload`. Сеть прокси задаётся в `compose.direct.yaml`, имя контейнера Caddy указано в `deploy/haproxy.cfg`.
