# Homework NestJS API

REST API на NestJS с JWT-аутентификацией (access/refresh токены), управлением пользователями, загрузкой аватаров и переводами между пользователями. Для работы с PostgreSQL используется Prisma ORM.

## Требования

- Node.js 22 (от 22.22.1) или 24 LTS и npm
- Docker с Docker Compose (для локального PostgreSQL, Redis и MinIO)

## Установка и настройка

1. Установить зависимости из корня проекта.

```bash
$ npm install
```

2. При первом запуске скопировать `.env.example` в `.env`.

```bash
$ cp .env.example .env
```

В PowerShell можно использовать `Copy-Item`.

```powershell
Copy-Item .env.example .env
```

3. Заменить значения в `.env` по примеру для локального запуска с `docker-compose.yml`.

```dotenv
PORT=3000
NODE_ENV=dev
COOKIE_DOMAIN=localhost

POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=homework-nest
POSTGRES_PORT=5434
DATABASE_URL=postgresql://postgres:postgres@localhost:5434/homework-nest

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
JWT_ACCESS_TOKEN_TTL=15m
JWT_REFRESH_TOKEN_TTL=30d

S3_BUCKET_NAME=avatars
S3_ENDPOINT=http://127.0.0.1:9000
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=minioadmin
S3_SECRET_ACCESS_KEY=minioadmin

REDIS_HOST=127.0.0.1
REDIS_PASSWORD=redis-local
REDIS_PORT=6379

AVATARS_CRON_EXPRESSION='0 0 3 * * *'
AVATARS_DELETED_TTL=604800000
AVATARS_DELETE_SIZE=10
AVATAR_CLEANUP_MS=60000
AVATAR_ABORT_SIGNAL_MS=30000
```

4. Выполнить команду дважды и записать первое значение в `JWT_ACCESS_SECRET`, второе в `JWT_REFRESH_SECRET`.

```bash
$ node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Секреты должны быть непустыми и разными. Пароли из примера подходят только для локальной разработки. При изменении порта, имени базы, логина или пароля PostgreSQL обновить `DATABASE_URL`.

5. Проверить конфигурацию и запустить PostgreSQL, Redis и MinIO.

```bash
$ docker compose config --quiet
$ docker compose up -d
$ docker compose ps
```

Redis используется для кэша пользователей и очереди задач BullMQ. Само приложение запускается через npm.

## Prisma

После запуска PostgreSQL сгенерировать Prisma Client и применить миграции.

```bash
$ npx prisma generate
$ npx prisma migrate deploy
```

Остальные команды нужны только при разработке.

```bash
# создать новую миграцию после правок в prisma/schema.prisma
$ npx prisma migrate dev --name <название_миграции>

# обновить Prisma Client после изменения схемы
$ npx prisma generate

# просмотр данных в браузере
$ npx prisma studio
```

## Хранилище файлов (MinIO)

Аватары хранятся в MinIO. Для локального запуска `S3_ACCESS_KEY_ID` и `S3_SECRET_ACCESS_KEY` соответствуют `MINIO_ROOT_USER` и `MINIO_ROOT_PASSWORD` из `docker-compose.yml`.

- Веб-консоль: `http://localhost:9001`
- S3 API: `http://localhost:9000`
- Логин: `minioadmin`
- Пароль: `minioadmin`

Перед первой загрузкой аватара создать бакет `avatars`. Клиент `mc` уже установлен в контейнере MinIO.

## Запуск проекта

Выбрать одну из команд для запуска или сборки проекта.

```bash
# обычный запуск
$ npm run start

# режим отслеживания изменений
$ npm run start:dev

# режим отладки
$ npm run start:debug

# только сборка
$ npm run build
```

После запуска Swagger UI доступен по адресу `http://localhost:3000/docs` (порт задаётся в `PORT`).

## Проверка фоновой чистки аватаров

С настройками из примера приложение каждый день в 03:00 ставит задачу в очередь BullMQ (`AVATARS_CRON_EXPRESSION`). Чистка обрабатывает аватары, помеченные как удалённые минимум 7 дней назад (`AVATARS_DELETED_TTL` в миллисекундах). Запись из PostgreSQL удаляется только после успешного удаления файла из MinIO.

Для ручного запуска нужна роль `ADMIN`. В новой базе все пользователи получают роль `USER` при регистрации.

## Тесты

```bash
# юнит-тесты
$ npm run test

# режим отслеживания изменений
$ npm run test:watch

# покрытие тестами
$ npm run test:cov
```

## Линтер и форматирование

```bash
$ npm run lint
$ npm run format
```
