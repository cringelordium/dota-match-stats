const ACCOUNT_ID = '147730644';
const MAX_PAGE_SIZE = 50;

export async function onRequest({ request, env }) {
  const requestUrl = new URL(request.url);
  const rawLimit = Number(requestUrl.searchParams.get('limit') || MAX_PAGE_SIZE);
  const rawOffset = Number(requestUrl.searchParams.get('offset') || 0);
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > MAX_PAGE_SIZE || !Number.isInteger(rawOffset) || rawOffset < 0 || rawOffset > 100000) {
    return json({ error: 'Некорректная страница истории матчей.' }, 400);
  }
  const upstreamUrl = new URL(`https://api.opendota.com/api/players/${ACCOUNT_ID}/matches`);
  upstreamUrl.searchParams.set('limit', String(rawLimit));
  upstreamUrl.searchParams.set('offset', String(rawOffset));
  upstreamUrl.searchParams.set('significant', '0');
  upstreamUrl.searchParams.set('project', 'gold_per_min,xp_per_min,last_hits,denies,hero_damage,tower_damage,hero_healing,level');
  if (env.OPENDOTA_API_KEY?.trim()) upstreamUrl.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());
  try {
    const response = await fetch(upstreamUrl, { headers: { accept: 'application/json' }, cf: { cacheTtl: 300, cacheEverything: true } });
    if (!response.ok) {
      const headers = new Headers();
      const retryAfter = response.headers.get('retry-after');
      if (retryAfter) headers.set('retry-after', retryAfter);
      const status = response.status === 429 ? 429 : 502;
      const message = response.status === 429 ? 'OpenDota временно ограничил запрос через сервер.' : `OpenDota вернул ошибку (${response.status}). Попробуйте позже.`;
      return json({ error: message }, status, headers);
    }
    return new Response(response.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  } catch {
    return json({ error: 'Не удалось связаться с OpenDota. Попробуйте позже.' }, 502);
  }
}

function json(body, status, headers) {
  return Response.json(body, { status, headers });
}
