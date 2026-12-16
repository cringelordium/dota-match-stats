export async function onRequest({ env }) {
  const url = new URL('https://api.opendota.com/api/heroes');
  if (env.OPENDOTA_API_KEY?.trim()) url.searchParams.set('api_key', env.OPENDOTA_API_KEY.trim());

  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (!response.ok) {
      const fallback = await fetch('https://raw.githubusercontent.com/odota/dotaconstants/master/build/heroes.json', {
        headers: { accept: 'application/json' },
        cf: { cacheTtl: 86400, cacheEverything: true },
      });
      if (!fallback.ok) return Response.json({ error: `Не удалось загрузить список героев (${response.status}/${fallback.status}).` }, { status: 502 });
      const constants = await fallback.json();
      const heroes = Object.values(constants).map((hero) => ({ id: hero.id, localized_name: hero.localized_name, img: hero.img }));
      return Response.json(heroes, { headers: { 'cache-control': 'public, max-age=86400' } });
    }
    return new Response(response.body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  } catch {
    return Response.json({ error: 'Не удалось загрузить список героев.' }, { status: 502 });
  }
}
