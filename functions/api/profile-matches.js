const ACCOUNT_ID = '147730644';
const MAX_PAGE_SIZE = 50;
const PROJECT_FIELDS = ['hero_id', 'start_time', 'duration', 'kills', 'deaths', 'assists', 'gold_per_min', 'xp_per_min', 'last_hits', 'denies', 'hero_damage', 'tower_damage', 'hero_healing', 'level'];
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const limit = Number(url.searchParams.get('limit') || MAX_PAGE_SIZE);
  const offset = Number(url.searchParams.get('offset') || 0);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE || !Number.isInteger(offset) || offset < 0 || offset > 100000) return json({ error: 'Некорректная страница истории матчей.' }, 400);
  const upstream = new URL(`https://api.opendota.com/api/players/${ACCOUNT_ID}/matches`);
  upstream.searchParams.set('limit', String(limit)); upstream.searchParams.set('offset', String(offset)); upstream.searchParams.set('significant', '0');
  for (const field of PROJECT_FIELDS) upstream.searchParams.append('project', field);
  if (env.OPENDOTA_API_KEY?.trim()) upstream.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());
  try {
    const response = await fetch(upstream, { headers: { accept: 'application/json' }, cf: { cacheTtl: 300, cacheEverything: true } });
    if (!response.ok) {
      const headers = new Headers(); const retryAfter = response.headers.get('retry-after'); if (retryAfter) headers.set('retry-after', retryAfter);
      const status = response.status === 429 ? 429 : 502;
      const message = response.status === 429 ? 'OpenDota временно ограничил запрос через сервер.' : `OpenDota вернул ошибку (${response.status}). Попробуйте позже.`;
      return json({ error: message }, status, headers);
    }
    return new Response(response.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  } catch { return json({ error: 'Не удалось связаться с OpenDota. Попробуйте позже.' }, 502); }
}
function json(body, status, headers) { return Response.json(body, { status, headers }); }
