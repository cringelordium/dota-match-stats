export async function onRequest({ env }) {
  const url = new URL('https://api.opendota.com/api/constants/items');
  if (env.OPENDOTA_API_KEY?.trim()) url.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (response.ok) return new Response(response.body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
    const fallback = await fetch('https://raw.githubusercontent.com/odota/dotaconstants/master/build/items.json', {
      headers: { accept: 'application/json' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (!fallback.ok) return Response.json({ error: `Не удалось загрузить справочник предметов (${response.status}/${fallback.status}).` }, { status: 502 });
    return new Response(fallback.body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  } catch {
    return Response.json({ error: 'Не удалось загрузить список предметов.' }, { status: 502 });
  }
}
