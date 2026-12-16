const selectors = document.querySelector('#hero-selectors');
const profileStatus = document.querySelector('#profile-status');
const heroDetail = document.querySelector('#hero-detail');
const detailContent = document.querySelector('#hero-detail-content');
const loadMoreButton = document.querySelector('#load-more');

const ACCOUNT_ID = '147730644';
const PAGE_SIZE = 50;
const HEROES = [
  { id: 89, name: 'Naga Siren', key: 'naga_siren' },
  { id: 109, name: 'Terrorblade', key: 'terrorblade' },
  { id: 12, name: 'Phantom Lancer', key: 'phantom_lancer' },
];
const MATCH_FIELDS = [
  'hero_id', 'start_time', 'duration', 'kills', 'deaths', 'assists',
  'gold_per_min', 'xp_per_min', 'last_hits', 'denies', 'hero_damage',
  'tower_damage', 'hero_healing', 'level', 'game_mode', 'lobby_type',
  'version', 'average_rank', 'party_size', 'leaver_status', 'hero_variant',
  'lane_role', 'lane',
];
const heroInfo = new Map(HEROES.map((hero) => [hero.id, { ...hero, games: 0, win: 0 }]));
const histories = new Map(HEROES.map((hero) => [hero.id, []]));
const offsets = new Map(HEROES.map((hero) => [hero.id, 0]));
const hasMore = new Map(HEROES.map((hero) => [hero.id, true]));
let selectedHeroId = null;
let requestToken = 0;
let heroNames = {};
let heroImages = {};

const fmt = (value, digits = 0) => value == null || Number.isNaN(Number(value))
  ? '—'
  : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Number(value));
const average = (matches, field) => matches.length
  ? matches.reduce((total, match) => total + (Number(match[field]) || 0), 0) / matches.length
  : 0;
const durationText = (seconds) => {
  if (!seconds || !Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
};

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

async function fetchJson(proxyPath, directPath = proxyPath) {
  const response = await fetch(`/api${proxyPath}`);
  if (response.status === 429) {
    let directResponse;
    try {
      directResponse = await fetch(`https://api.opendota.com/api${directPath}`, {
        headers: { accept: 'application/json' },
      });
    } catch {
      throw new Error('OpenDota ограничил запрос через сервер; прямой запрос тоже не прошёл. Попробуй позже.');
    }
    if (!directResponse.ok) {
      throw new Error(directResponse.status === 429
        ? 'OpenDota временно ограничил запрос. Подожди немного и попробуй снова.'
        : `OpenDota вернул ошибку (${directResponse.status}).`);
    }
    return directResponse.json();
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Не удалось загрузить данные OpenDota.');
  return data;
}

function imageFor(hero) {
  const image = heroImages[hero.id];
  if (image) return image.startsWith('http') ? image : `https://cdn.cloudflare.steamstatic.com${image}`;
  return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${hero.key}.png`;
}

async function loadHeroData() {
  const cacheKey = 'dota-three-hero-list-v1';
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (cached?.savedAt && Date.now() - cached.savedAt < 86400000) {
      heroNames = cached.names || {};
      heroImages = cached.images || {};
      return;
    }
  } catch { /* Fetch a fresh list when local storage is unavailable. */ }
  try {
    const heroes = await fetchJson('/heroes', '/heroes');
    heroNames = Object.fromEntries(heroes.map((hero) => [hero.id, hero.localized_name]));
    heroImages = Object.fromEntries(heroes.map((hero) => [hero.id, hero.img]));
    localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), names: heroNames, images: heroImages }));
  } catch { /* Hero names and portrait URLs have local fallbacks. */ }
}

function renderHeroCards() {
  selectors.innerHTML = HEROES.map((hero) => {
    const data = heroInfo.get(hero.id);
    const games = Number(data.games) || 0;
    const wins = Number(data.win) || 0;
    const winRate = games ? Math.round(wins / games * 100) : 0;
    const active = selectedHeroId === hero.id;
    return `<button class="hero-card${active ? ' selected' : ''}" type="button" data-hero-id="${hero.id}" aria-pressed="${active}" aria-label="Открыть статистику ${hero.name}">
      <img class="hero-portrait" src="${escapeHtml(imageFor(hero))}" alt="" loading="lazy">
      <span class="hero-card-copy"><strong>${escapeHtml(hero.name)}</strong><span>${fmt(games)} матчей · ${winRate}% побед</span></span>
      <span class="hero-card-record">${fmt(wins)}–${fmt(Math.max(0, games - wins))}</span>
    </button>`;
  }).join('');
  selectors.querySelectorAll('[data-hero-id]').forEach((button) => {
    button.addEventListener('click', () => selectHero(Number(button.dataset.heroId)));
  });
}

async function loadProfileSummary() {
  profileStatus.textContent = 'Загружаю сводку по трём героям…';
  try {
    const [data] = await Promise.all([fetchJson('/profile-heroes', `/players/${ACCOUNT_ID}/heroes`), loadHeroData()]);
    for (const row of data) {
      const info = heroInfo.get(Number(row.hero_id));
      if (info) {
        info.games = Number(row.games) || 0;
        info.win = Number(row.win) || 0;
        info.lastPlayed = Number(row.last_played) || 0;
      }
    }
    renderHeroCards();
    profileStatus.textContent = 'Сводка OpenDota по всем матчам аккаунта; подробные средние считаются по загруженным играм.';
  } catch (error) {
    await loadHeroData();
    renderHeroCards();
    profileStatus.textContent = error.message;
  }
}

function getHero(heroId) {
  return heroInfo.get(heroId) || HEROES.find((hero) => hero.id === heroId);
}

function selectHero(heroId) {
  if (!heroInfo.has(heroId)) return;
  selectedHeroId = heroId;
  const token = ++requestToken;
  renderHeroCards();
  heroDetail.hidden = false;
  loadMoreButton.hidden = true;
  if (histories.get(heroId).length) {
    renderHeroDetail(heroId);
    return;
  }
  detailContent.innerHTML = '<p class="loading-state">Загружаю матчи выбранного героя…</p>';
  loadHeroMatches(heroId, true, token);
}

async function loadHeroMatches(heroId, reset = false, token = requestToken) {
  if (reset) {
    histories.set(heroId, []);
    offsets.set(heroId, 0);
    hasMore.set(heroId, true);
  }
  const offset = offsets.get(heroId) || 0;
  const params = new URLSearchParams({ hero_id: heroId, limit: PAGE_SIZE, offset });
  const directParams = new URLSearchParams(params);
  directParams.set('significant', '0');
  for (const field of MATCH_FIELDS) directParams.append('project', field);
  loadMoreButton.disabled = true;
  if (!reset && selectedHeroId === heroId) loadMoreButton.textContent = 'Загружаю…';
  try {
    const matches = await fetchJson(`/profile-matches?${params}`, `/players/${ACCOUNT_ID}/matches?${directParams}`);
    if (token !== requestToken || selectedHeroId !== heroId) return;
    const selectedMatches = matches.filter((match) => Number(match.hero_id) === heroId);
    histories.set(heroId, [...histories.get(heroId), ...selectedMatches]);
    offsets.set(heroId, offset + matches.length);
    hasMore.set(heroId, matches.length === PAGE_SIZE);
    renderHeroDetail(heroId);
    profileStatus.textContent = `Загружено ${fmt(histories.get(heroId).length)} матчей ${getHero(heroId).name}.`;
  } catch (error) {
    if (token === requestToken && selectedHeroId === heroId) {
      detailContent.innerHTML = `<p class="error-state">${escapeHtml(error.message)}</p>`;
      profileStatus.textContent = error.message;
    }
  } finally {
    if (token === requestToken && selectedHeroId === heroId) {
      loadMoreButton.disabled = false;
      loadMoreButton.textContent = 'Загрузить ещё 50 матчей';
    }
  }
}

function winFor(match) {
  if (match.radiant_win == null || match.player_slot == null) return null;
  const onRadiant = Number(match.player_slot) < 128;
  return Boolean(match.radiant_win) === onRadiant;
}

function getSide(match) {
  return Number(match.player_slot) < 128 ? 'Radiant' : 'Dire';
}

function kda(match) {
  return (Number(match.kills) + Number(match.assists)) / Math.max(1, Number(match.deaths) || 0);
}

function metric(label, value, note = '') {
  return `<div class="hero-metric"><span>${label}</span><strong>${value}</strong>${note ? `<small>${note}</small>` : ''}</div>`;
}

function getLaneLabel(id) {
  return ({ 1: 'Лёгкая', 2: 'Центр', 3: 'Сложная', 4: 'Лес' })[Number(id)] || 'Не указана';
}

function makeSparkline(matches, field, color, label) {
  const sorted = [...matches].slice(0, 20).reverse();
  if (sorted.length < 2) return '';
  const width = 640;
  const height = 112;
  const padX = 8;
  const padY = 14;
  const values = sorted.map((match) => Number(match[field]) || 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => {
    const x = padX + index * ((width - padX * 2) / (values.length - 1));
    const y = height - padY - ((value - min) / range) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const circles = values.map((value, index) => {
    const x = padX + index * ((width - padX * 2) / (values.length - 1));
    const y = height - padY - ((value - min) / range) * (height - padY * 2);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"><title>${label}: ${fmt(value)}</title></circle>`;
  }).join('');
  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label} по последним ${sorted.length} матчам"><line x1="0" y1="${height / 2}" x2="${width}" y2="${height / 2}" class="chart-grid"/><polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${circles}</svg>`;
}

function renderSideAndLane(matches) {
  const sides = { Radiant: { games: 0, wins: 0 }, Dire: { games: 0, wins: 0 } };
  const lanes = new Map();
  for (const match of matches) {
    const side = sides[getSide(match)];
    side.games++;
    if (winFor(match) === true) side.wins++;
    const lane = getLaneLabel(match.lane_role);
    lanes.set(lane, (lanes.get(lane) || 0) + 1);
  }
  const sideMarkup = Object.entries(sides).map(([name, item]) => `<span><b>${name}</b> ${item.games} игр · ${item.games ? Math.round(item.wins / item.games * 100) : 0}% побед</span>`).join('');
  const laneMarkup = [...lanes.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => `<span>${escapeHtml(name)} · ${count}</span>`).join('') || '<span>Роль линии не указана</span>';
  return `<div class="side-lane"><div><h4>По сторонам</h4><div class="tag-list">${sideMarkup}</div></div><div><h4>Распределение по линии</h4><div class="tag-list">${laneMarkup}</div></div></div>`;
}

function renderMatchRows(matches) {
  return matches.map((match) => {
    const win = winFor(match);
    const outcome = win == null ? 'Нет данных' : win ? 'Победа' : 'Поражение';
    const matchUrl = `https://www.opendota.com/matches/${encodeURIComponent(match.match_id)}`;
    const date = match.start_time ? new Date(match.start_time * 1000).toLocaleString('ru-RU') : '—';
    const leaver = Number(match.leaver_status) > 0 ? ' · Был выход из игры' : '';
    return `<tr>
      <td>${date}</td>
      <td><a class="match-link" href="${matchUrl}" target="_blank" rel="noreferrer">${fmt(match.match_id)} ↗</a></td>
      <td class="${win === true ? 'win' : win === false ? 'loss' : ''}">${outcome}</td>
      <td>${getSide(match)}</td>
      <td>${durationText(Number(match.duration))}</td>
      <td>${fmt(match.kills)}/${fmt(match.deaths)}/${fmt(match.assists)}</td>
      <td>${fmt(kda(match), 2)}</td>
      <td>${fmt(match.gold_per_min)}</td>
      <td>${fmt(match.xp_per_min)}</td>
      <td>${fmt(match.last_hits)} / ${fmt(match.denies)}</td>
      <td><details class="match-extra"><summary>Все статы</summary><div class="extra-grid">
        <span>Уровень<b>${fmt(match.level)}</b></span><span>Урон по героям<b>${fmt(match.hero_damage)}</b></span>
        <span>Урон по строениям<b>${fmt(match.tower_damage)}</b></span><span>Лечение героев<b>${fmt(match.hero_healing)}</b></span>
        <span>Линия<b>${escapeHtml(getLaneLabel(match.lane_role))}</b></span><span>Позиция на карте<b>${fmt(match.lane)}</b></span>
        <span>Размер группы<b>${fmt(match.party_size)}</b></span><span>Средний ранг<b>${fmt(match.average_rank)}</b></span>
        <span>Режим<b>${fmt(match.game_mode)}</b></span><span>Выход из игры<b>${leaver ? 'Да' : 'Нет / нет данных'}</b></span>
      </div></details></td>
    </tr>`;
  }).join('');
}

function renderHeroDetail(heroId) {
  const hero = getHero(heroId);
  const matches = histories.get(heroId) || [];
  const summary = heroInfo.get(heroId);
  const games = Number(summary.games) || 0;
  const wins = Number(summary.win) || 0;
  const loadedWins = matches.filter((match) => winFor(match) === true).length;
  const avgKda = matches.length ? matches.reduce((sum, match) => sum + kda(match), 0) / matches.length : 0;
  const latest = matches[0]?.start_time ? new Date(matches[0].start_time * 1000).toLocaleDateString('ru-RU') : 'нет данных';
  const bestGpm = matches.length ? Math.max(...matches.map((match) => Number(match.gold_per_min) || 0)) : 0;
  const bestKills = matches.length ? Math.max(...matches.map((match) => Number(match.kills) || 0)) : 0;
  const chartMatches = matches.slice(0, 20);
  const image = imageFor(hero);
  const columns = matches.map((match) => renderMatchRows([match])).join('');
  detailContent.innerHTML = `<div class="detail-heading">
      <img class="detail-portrait" src="${escapeHtml(image)}" alt="">
      <div><p class="eyebrow">ДЕТАЛЬНАЯ СТАТИСТИКА</p><h3>${escapeHtml(heroNames[heroId] || hero.name)}</h3>
      <p>${fmt(games)} матчей всего · последний матч: ${latest}</p></div>
    </div>
    <div class="metric-grid">
      ${metric('Матчи всего', fmt(games), 'сводка OpenDota')}
      ${metric('Победы', fmt(wins), `${games ? Math.round(wins / games * 100) : 0}% от всех матчей`)}
      ${metric('Поражения', fmt(Math.max(0, games - wins)), 'сводка OpenDota')}
      ${metric('KDA', fmt(avgKda, 2), `среднее по ${fmt(matches.length)} загруженным`)}
      ${metric('У / С / П', matches.length ? `${fmt(average(matches, 'kills'), 1)} / ${fmt(average(matches, 'deaths'), 1)} / ${fmt(average(matches, 'assists'), 1)}` : '—', 'среднее за матч')}
      ${metric('GPM', fmt(average(matches, 'gold_per_min')), `лучший матч: ${fmt(bestGpm)}`)}
      ${metric('XPM', fmt(average(matches, 'xp_per_min')), 'среднее за матч')}
      ${metric('Добивания', fmt(average(matches, 'last_hits'), 1), `отказы: ${fmt(average(matches, 'denies'), 1)}`)}
      ${metric('Урон по героям', fmt(average(matches, 'hero_damage')), 'среднее за матч')}
      ${metric('Урон по строениям', fmt(average(matches, 'tower_damage')), 'среднее за матч')}
      ${metric('Лечение героев', fmt(average(matches, 'hero_healing')), 'среднее за матч')}
      ${metric('Длительность', durationText(average(matches, 'duration')), 'средняя игра')}
      ${metric('Уровень', fmt(average(matches, 'level'), 1), 'средний к концу игры')}
      ${metric('Лучшие убийства', fmt(bestKills), 'максимум среди загруженных')}
      ${metric('Победы в загруженных', fmt(loadedWins), `${matches.length ? Math.round(loadedWins / matches.length * 100) : 0}% этой страницы истории`)}
    </div>
    ${renderSideAndLane(matches)}
    <section class="trend-panel"><div class="trend-heading"><div><h4>Динамика последних игр</h4><p>До 20 матчей; каждая линия нормирована отдельно, чтобы показать направление.</p></div><div class="chart-legend"><span><i class="legend-gpm"></i>GPM</span><span><i class="legend-xpm"></i>XPM</span></div></div><div class="trend-row"><b>GPM</b>${makeSparkline(chartMatches, 'gold_per_min', '#e96545', 'GPM')}</div><div class="trend-row"><b>XPM</b>${makeSparkline(chartMatches, 'xp_per_min', '#80d6b2', 'XPM')}</div></section>
    <div class="history-heading"><div><h4>Матчи на ${escapeHtml(heroNames[heroId] || hero.name)}</h4><p>Показаны ${fmt(matches.length)} из ${fmt(games)} матчей. Средние и графики обновляются по мере загрузки страниц.</p></div><span class="page-chip">${fmt(matches.length)} загружено</span></div>
    <div class="table-wrap history-table"><table><thead><tr><th>Дата</th><th>Матч</th><th>Результат</th><th>Команда</th><th>Время</th><th>У/С/П</th><th>KDA</th><th>GPM</th><th>XPM</th><th>Доб./Отказ.</th><th>Подробности</th></tr></thead><tbody>${columns || '<tr><td colspan="11">Матчи не найдены.</td></tr>'}</tbody></table></div>
    <p class="table-note">Точные общие матчи и победы берутся из сводки OpenDota. Подробные средние, график и список формируются по загруженным страницам (по 50 матчей); отдельные поля могут отсутствовать для непарсенных игр.</p>`;
  loadMoreButton.hidden = !hasMore.get(heroId);
}

loadMoreButton.addEventListener('click', () => {
  if (selectedHeroId != null) loadHeroMatches(selectedHeroId, false, requestToken);
});

async function loadAll() {
  await loadProfileSummary();
  renderHeroCards();
}

loadAll();
