export async function onRequest({ params, env }) {
  const { matchId } = params;
  if (!/^\d{1,20}$/.test(matchId)) {
    return json({ error: 'Введите корректный ID матча.' }, 400);
  }

  const url = new URL(`https://api.opendota.com/api/matches/${matchId}`);
  if (env.OPENDOTA_API_KEY?.trim()) {
    url.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());
  }

  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return json({ error: 'Матч не найден или данные пока недоступны.' }, 404);
      }
      if (response.status === 429) {
        const headers = new Headers();
        const retryAfter = response.headers.get('retry-after');
        if (retryAfter) headers.set('retry-after', retryAfter);
        return json(
          { error: 'OpenDota временно ограничил запрос через сервер.' },
          429,
          headers,
        );
      }
      return json({ error: `OpenDota вернул ошибку (${response.status}). Попробуйте позже.` }, 502);
    }

    return new Response(response.body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return json({ error: 'Не удалось связаться с OpenDota. Проверьте подключение и попробуйте снова.' }, 502);
  }
}

function json(body, status, headers) {
  return Response.json(body, { status, headers });
}
