import 'dotenv/config';
import express from 'express';

const app = express();
const port = Number(process.env.PORT) || 8080;
const apiKey = process.env.OPENDOTA_API_KEY?.trim();

app.use(express.static('public'));

app.get('/api/matches/:matchId', async (req, res) => {
  const { matchId } = req.params;
  if (!/^\d{1,20}$/.test(matchId)) {
    return res.status(400).json({ error: 'Введите корректный ID матча.' });
  }

  const url = new URL(`https://api.opendota.com/api/matches/${matchId}`);
  if (apiKey) url.searchParams.set('api_key', apiKey);

  try {
    const response = await fetch(url, { headers: { accept: 'application/json' } });
    if (!response.ok) {
      return res.status(response.status === 404 ? 404 : 502).json({
        error: response.status === 404
          ? 'Матч не найден или данные пока недоступны.'
          : `OpenDota вернул ошибку (${response.status}). Попробуйте позже.`,
      });
    }
    res.json(await response.json());
  } catch {
    res.status(502).json({ error: 'Не удалось связаться с OpenDota. Проверьте подключение и попробуйте снова.' });
  }
});

app.listen(port, '0.0.0.0', () => console.log(`Сервер запущен: http://localhost:${port}`));
