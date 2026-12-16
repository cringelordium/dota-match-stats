const ACCOUNT_ID = '147730644';
const ALLOWED_HERO_IDS = new Set([12, 89, 109]);

export async function onRequest({ env }) {
  const upstreamUrl = new URL(`https://api.opendota.com/api/players/${ACCOUNT_ID}/heroes`);
  if (env.OPENDOTA_API_KEY?.trim()) upstreamUrl.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());

  try {
    const response = await fetch(upstreamUrl, {
      headers: { accept: 'application/json' },
      cf: { cacheTtl: 3600, cacheEverything: true },
    });
    if (!response.ok) {
      const headers = new Headers();
      const retryAfter = response.headers.get('retry-after');
      if (retryAfter) headers.set('retry-after', retryAfter);
      const status = response.status === 429 ? 429 : 502;
      const message = response.status === 429
        ? 'OpenDota временно ограничил запрос через сервер.'
        : `OpenDota вернул ошибку (${response.status}). Попробуйте позже.`;
      return json({ error: message }, status, headers);
    }

    const allHeroes = await response.json();
    const selectedHeroes = allHeroes.filter((hero) => ALLOWED_HERO_IDS.has(Number(hero.hero_id)));
    return Response.json(selectedHeroes, {
      headers: { 'cache-control': 'public, max-age=3600' },
    });
  } catch {
    return json({ error: 'Не удалось загрузить сводку героев.' }, 502);
  }
}

function json(body, status, headers) {
  return Response.json(body, { status, headers });
}
