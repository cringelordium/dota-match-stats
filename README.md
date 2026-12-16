# Dota Match Stats

Небольшой веб-сайт для просмотра матча Dota 2 по ID. Данные загружаются из OpenDota.

## Запуск

Нужен Node.js 20 или новее. В терминале из папки проекта выполните:

```powershell
npm install
npm run dev
```

Откройте http://localhost:8080. API-ключ для базового запроса матча не нужен.

## OpenDota

Используется endpoint `GET /api/matches/{match_id}`, который сервер проксирует на `https://api.opendota.com/api/matches/{match_id}`.

## Google Cloud Run

В Cloud Run выберите **Connect repository**, подключите GitHub через **Cloud Build** и выберите ветку `main`. Для сборки выберите **Google Cloud Buildpacks**. После создания сервиса новые коммиты в `main` будут автоматически публиковаться.

Cloud Run может тарифицировать использование сверх бесплатных месячных квот.

## Переменные окружения

Локальный `.env` не добавляйте в Git. Если позже понадобится ключ OpenDota, задайте `OPENDOTA_API_KEY` в настройках Cloud Run или Secret Manager. Не храните секреты в GitHub.
