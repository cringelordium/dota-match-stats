const selectors = document.querySelector('#hero-selectors');
const profileStatus = document.querySelector('#profile-status');
const heroDetail = document.querySelector('#hero-detail');
const detailContent = document.querySelector('#hero-detail-content');
const loadMoreButton = document.querySelector('#load-more');
const matchDialog = document.querySelector('#match-dialog');
const matchDialogContent = document.querySelector('#match-dialog-content');
const matchDialogTitle = document.querySelector('#match-dialog-title');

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
let itemNames = {};
const matchDetailCache = new Map();
const counterAnalysis = new Map();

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

async function loadItemNames() {
  if (Object.keys(itemNames).length) return;
  try {
    const items = await fetchJson('/items', '/constants/items');
    itemNames = Object.fromEntries(Object.entries(items).map(([key, item]) => [
      Number(item.id), item.dname || item.localized_name || key.replace(/^item_/, '').replaceAll('_', ' '),
    ]));
  } catch { /* Show item IDs if the discovery endpoint is unavailable. */ }
}

async function loadMatchDetails(matchId) {
  if (matchDetailCache.has(Number(matchId))) return matchDetailCache.get(Number(matchId));
  const detail = await fetchJson(`/matches/${encodeURIComponent(matchId)}`, `/matches/${encodeURIComponent(matchId)}`);
  matchDetailCache.set(Number(matchId), detail);
  return detail;
}

function itemName(id) {
  if (!id) return '';
  return itemNames[Number(id)] || `Предмет #${id}`;
}

function playerForHistoryMatch(detail, historyMatch) {
  return (detail.players || []).find((player) => Number(player.player_slot) === Number(historyMatch.player_slot))
    || (detail.players || []).find((player) => Number(player.account_id) === Number(ACCOUNT_ID));
}

function itemPurchaseMarkup(player) {
  const purchases = [...(player?.purchase_log || [])]
    .filter((purchase) => Number(purchase.item_id) > 0)
    .sort((a, b) => Number(a.time) - Number(b.time));
  if (!purchases.length) return '<p class="table-note">Журнал покупок отсутствует: матч не распарсен или OpenDota не сохранила эти данные.</p>';
  return `<div class="purchase-timeline">${purchases.map((purchase) => `<div><time>${durationText(Math.max(0, Number(purchase.time)))}</time><span>${escapeHtml(itemName(purchase.item_id))}</span></div>`).join('')}</div>`;
}

function playerItemsMarkup(player) {
  const slots = ['item_0', 'item_1', 'item_2', 'item_3', 'item_4', 'item_5', 'backpack_0', 'backpack_1', 'backpack_2', 'item_neutral'];
  const names = slots.map((slot) => Number(player?.[slot]) ? itemName(player[slot]) : '').filter(Boolean);
  return names.length ? names.map((name) => `<span class="item-chip">${escapeHtml(name)}</span>`).join('') : '<span class="muted">Нет данных о предметах</span>';
}

function renderMatchDialog(detail, historyMatch) {
  const matchId = Number(detail.match_id || historyMatch.match_id);
  const players = [...(detail.players || [])].sort((a, b) => Number(a.player_slot) - Number(b.player_slot));
  const mine = playerForHistoryMatch(detail, historyMatch);
  const won = winFor(historyMatch);
  matchDialogTitle.textContent = `Матч ${fmt(matchId)}`;
  const playerRows = (radiant) => players.filter((p) => (Number(p.player_slot) < 128) === radiant).map((player) => {
    const isMe = Number(player.player_slot) === Number(historyMatch.player_slot)
      || Number(player.account_id) === Number(ACCOUNT_ID);
    const name = isMe ? 'Вы' : (heroNames[player.hero_id] || HEROES.find((hero) => hero.id === Number(player.hero_id))?.name || `Герой #${player.hero_id}`);
    const extendedFields = [
      ['Уровень', player.level], ['Золото потрачено', player.gold_spent], ['Урон строениям', player.tower_damage],
      ['Лечение героев', player.hero_healing], ['Оглушения, сек.', player.stuns == null ? null : fmt(player.stuns, 1)],
      ['Участие в драках', player.teamfight_participation == null ? null : `${fmt(Number(player.teamfight_participation) * 100)}%`],
      ['APM', player.actions_per_min], ['Варды поставлено', player.wards_placed], ['Варды уничтожено', player.wards_killed],
      ['Убийства Рошана', player.roshan_kills], ['Убийства башен', player.tower_kills], ['Выкупы', player.buyback_count],
      ['Позиция на линии', player.lane_role == null ? null : getLaneLabel(player.lane_role)],
      ['Размер группы', player.party_size], ['Событий в журнале покупок', player.purchase_log?.length],
    ].filter(([, value]) => value != null);
    const extraMarkup = extendedFields.length ? `<details class="player-more"><summary>Доп. показатели</summary><div class="player-more-grid">${extendedFields.map(([label, value]) => `<span>${escapeHtml(label)}<b>${escapeHtml(String(value))}</b></span>`).join('')}</div></details>` : '';
    return `<tr class="${isMe ? 'own-player' : ''}"><td>${escapeHtml(name)}</td><td>${fmt(player.kills)}/${fmt(player.deaths)}/${fmt(player.assists)}</td><td>${fmt(player.gold_per_min)}</td><td>${fmt(player.xp_per_min)}</td><td>${fmt(player.last_hits)} / ${fmt(player.denies)}</td><td>${fmt(player.net_worth)}</td><td>${fmt(player.hero_damage)}</td><td><div class="item-chip-list">${playerItemsMarkup(player)}</div>${extraMarkup}</td></tr>`;
  }).join('') || '<tr><td colspan="8">Данные игроков отсутствуют.</td></tr>';
  const matchDate = detail.start_time ? new Date(detail.start_time * 1000).toLocaleString('ru-RU') : '—';
  const result = won == null ? 'Результат не определён' : won ? 'Победа' : 'Поражение';
  const teamfights = (detail.teamfights || []).slice(0, 8).map((fight, index) => `<span>Драка ${index + 1} · ${durationText(Number(fight.start || 0))} · ${fmt(fight.deaths || 0)} смертей</span>`).join('');
  const objectives = (detail.objectives || []).slice(0, 30).map((objective) => `<span>${escapeHtml(String(objective.type || 'Событие').replaceAll('_', ' '))} · ${objective.time == null ? 'время неизвестно' : durationText(Number(objective.time))}</span>`).join('');
  matchDialogContent.innerHTML = `<p class="match-summary">${matchDate} · ${result} · ${fmt(detail.radiant_score)} : ${fmt(detail.dire_score)} · ${durationText(Number(detail.duration))}</p>
    ${players.length ? `<section class="dialog-section"><h3>Radiant</h3><div class="table-wrap"><table class="detail-player-table"><thead><tr><th>Герой</th><th>У/С/П</th><th>GPM</th><th>XPM</th><th>Доб./отказ.</th><th>Богатство</th><th>Урон героям</th><th>Предметы и другие показатели</th></tr></thead><tbody>${playerRows(true)}</tbody></table></div></section>
    <section class="dialog-section"><h3>Dire</h3><div class="table-wrap"><table class="detail-player-table"><thead><tr><th>Герой</th><th>У/С/П</th><th>GPM</th><th>XPM</th><th>Доб./отказ.</th><th>Богатство</th><th>Урон героям</th><th>Предметы и другие показатели</th></tr></thead><tbody>${playerRows(false)}</tbody></table></div></section>` : '<p class="error-state">Подробные данные матча ещё не распарсены OpenDota.</p>'}
    <section class="dialog-section"><h3>Тайминг предметов · ваш ${escapeHtml(heroNames[mine?.hero_id] || 'герой')}</h3>${itemPurchaseMarkup(mine)}</section>
    ${teamfights ? `<section class="dialog-section"><h3>Командные драки</h3><div class="tag-list">${teamfights}</div></section>` : ''}
    ${objectives ? `<section class="dialog-section"><h3>Цели и события</h3><div class="tag-list">${objectives}</div></section>` : ''}
    <p class="table-note">Детализация зависит от того, успела ли OpenDota разобрать матч из публичных игровых данных.</p>`;
  if (typeof matchDialog.showModal === 'function') matchDialog.showModal();
}

async function openMatchDetails(match) {
  matchDialogTitle.textContent = `Матч ${fmt(match.match_id)}`;
  matchDialogContent.innerHTML = '<p class="loading-state">Загружаю подробную статистику матча…</p>';
  if (typeof matchDialog.showModal === 'function') matchDialog.showModal();
  try {
    await loadItemNames();
    const detail = await loadMatchDetails(match.match_id);
    renderMatchDialog(detail, match);
  } catch (error) {
    matchDialogContent.innerHTML = `<p class="error-state">${escapeHtml(error.message)}</p><a class="external-link" href="https://www.opendota.com/matches/${encodeURIComponent(match.match_id)}" target="_blank" rel="noreferrer">Открыть матч на OpenDota ↗</a>`;
  }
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
    if (selectedMatches.length) counterAnalysis.delete(heroId);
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
    const date = match.start_time ? new Date(match.start_time * 1000).toLocaleString('ru-RU') : '—';
    const leaver = Number(match.leaver_status) > 0 ? ' · Был выход из игры' : '';
    return `<tr>
      <td>${date}</td>
      <td><button class="match-link match-open" type="button" data-match-id="${escapeHtml(match.match_id)}">${fmt(match.match_id)} ⌕</button></td>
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

function renderAnalysisPanels(heroId) {
  const matches = histories.get(heroId) || [];
  const state = counterAnalysis.get(heroId);
  const opponents = state?.results || [];
  const opponentRows = opponents.length
    ? opponents.slice(0, 3).map((row, index) => `<span><b>${index + 1}. ${escapeHtml(heroNames[row.heroId] || `Герой #${row.heroId}`)}</b> · проиграно ${row.losses} из ${row.played} встреч (${Math.round(row.losses / row.played * 100)}%)</span>`).join('')
    : '<span>Пока нет расчёта. Анализ использует распарсенные матчи из загруженной истории.</span>';
  const status = state?.loading
    ? `Загружаю подробности: ${state.processed} из ${state.total} матчей${state.skipped ? ` · пропущено ${state.skipped}` : ''}. Запросы идут по одному, чтобы не перегружать бесплатный API.`
    : state?.error || (state?.results ? `Посчитано по ${state.processed} матчам${state.skipped ? ` · ${state.skipped} без подробных данных` : ''}.` : `Можно проанализировать ${matches.length} загруженных матчей; сперва загрузи ещё страницы истории для большего охвата.`);
  const buttonText = state?.loading ? 'Считаю…' : `Рассчитать по ${fmt(matches.length)} загруженным матчам`;
  const timings = getItemTimingRows(heroId);
  const timingRows = timings.length ? timings.map((row) => `<tr><td>${escapeHtml(itemName(row.itemId))}</td><td>${durationText(row.median)}</td><td>${row.early.count ? `${Math.round(row.early.wins / row.early.count * 100)}% · ${row.early.count}` : '—'}</td><td>${row.late.count ? `${Math.round(row.late.wins / row.late.count * 100)}% · ${row.late.count}` : '—'}</td><td>${row.delta == null ? 'мало матчей' : `${row.delta > 0 ? '+' : ''}${row.delta} п.п.`}</td></tr>`).join('')
    : '<tr><td colspan="5">Сначала рассчитай анализ соперников: он также соберёт журналы покупок по загруженным матчам.</td></tr>';
  return `<section class="analysis-grid">
    <div class="analysis-panel"><h4>Сложные соперники</h4><p>Топ героев, против которых чаще всего проиграны матчи в этой выборке.</p><div class="tag-list counter-results">${opponentRows}</div><p class="analysis-status" id="analysis-status-${heroId}" role="status">${escapeHtml(status)}</p><button class="analysis-button" type="button" data-analyze-hero="${heroId}" ${state?.loading || !matches.length ? 'disabled' : ''}>${buttonText}</button></div>
    <div class="analysis-panel"><h4>Тайминги предметов</h4><p>Медианное время покупки и винрейт при покупке раньше/позже медианы. Связь со временем не означает, что ранняя покупка сама по себе вызывает победу.</p><div class="table-wrap timing-table"><table><thead><tr><th>Предмет</th><th>Медиана</th><th>Раньше · %/игры</th><th>Позже · %/игры</th><th>Разница</th></tr></thead><tbody>${timingRows}</tbody></table></div><p class="table-note">В расчёт входят распарсенные матчи и предметы с минимум 5 покупками.</p></div>
  </section>`;
}

function getItemTimingRows(heroId) {
  const observations = new Map();
  for (const match of histories.get(heroId) || []) {
    const detail = matchDetailCache.get(Number(match.match_id));
    const player = detail && playerForHistoryMatch(detail, match);
    if (!player?.purchase_log) continue;
    const firstByItem = new Map();
    for (const purchase of player.purchase_log) {
      const itemId = Number(purchase.item_id);
      const time = Number(purchase.time);
      if (itemId > 0 && Number.isFinite(time) && !firstByItem.has(itemId)) firstByItem.set(itemId, time);
    }
    for (const [itemId, time] of firstByItem) {
      if (!observations.has(itemId)) observations.set(itemId, []);
      observations.get(itemId).push({ time, won: winFor(match) === true });
    }
  }
  return [...observations.entries()].filter(([, rows]) => rows.length >= 5).map(([itemId, rows]) => {
    const sortedTimes = rows.map((row) => row.time).sort((a, b) => a - b);
    const median = sortedTimes[Math.floor(sortedTimes.length / 2)];
    const earlyRows = rows.filter((row) => row.time < median);
    const lateRows = rows.filter((row) => row.time >= median);
    const early = { count: earlyRows.length, wins: earlyRows.filter((row) => row.won).length };
    const late = { count: lateRows.length, wins: lateRows.filter((row) => row.won).length };
    const delta = early.count >= 2 && late.count >= 2
      ? Math.round((early.wins / early.count - late.wins / late.count) * 100)
      : null;
    return { itemId, median, early, late, delta, count: rows.length };
  }).sort((a, b) => b.count - a.count).slice(0, 12);
}

async function analyzeMatchups(heroId) {
  const matches = histories.get(heroId) || [];
  await loadItemNames();
  const state = { loading: true, processed: 0, total: matches.length, skipped: 0, results: null };
  counterAnalysis.set(heroId, state);
  const statusNode = document.querySelector(`#analysis-status-${heroId}`);
  const button = document.querySelector(`[data-analyze-hero="${heroId}"]`);
  if (button) { button.disabled = true; button.textContent = 'Считаю…'; }
  const heroCounts = new Map();
  let lastFetchAt = 0;
  try {
    for (const match of matches) {
      try {
        if (!matchDetailCache.has(Number(match.match_id))) {
          const wait = Math.max(0, 1100 - (Date.now() - lastFetchAt));
          if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
          lastFetchAt = Date.now();
        }
        const detail = await loadMatchDetails(match.match_id);
        const ownPlayer = playerForHistoryMatch(detail, match);
        if (!ownPlayer || !Array.isArray(detail.players)) {
          state.skipped++;
        } else {
          const lost = winFor(match) === false;
          for (const enemy of detail.players) {
            const enemySlot = Number(enemy.player_slot);
            if (!Number.isInteger(enemySlot) || (enemySlot < 128) === (Number(ownPlayer.player_slot) < 128)) continue;
            const heroId = Number(enemy.hero_id);
            if (!heroId) continue;
            const tally = heroCounts.get(heroId) || { played: 0, losses: 0 };
            tally.played++;
            if (lost) tally.losses++;
            heroCounts.set(heroId, tally);
          }
        }
      } catch (error) {
        state.skipped++;
        if (/ограничил|429/i.test(error?.message || '')) throw error;
      }
      state.processed++;
      if (state.processed % 5 === 0 || state.processed === state.total) {
        const currentStatus = document.querySelector(`#analysis-status-${heroId}`);
        if (currentStatus) currentStatus.textContent = `Загружено ${state.processed} из ${state.total} · без подробностей: ${state.skipped}. Запросы идут по одному.`;
      }
    }
    state.results = [...heroCounts.entries()].map(([id, value]) => ({ heroId: id, ...value }))
      .filter((row) => row.played >= 3)
      .sort((a, b) => b.losses - a.losses || (b.losses / b.played) - (a.losses / a.played));
  } catch (error) {
    state.error = error.message;
    state.results = [...heroCounts.entries()].map(([id, value]) => ({ heroId: id, ...value }))
      .filter((row) => row.played >= 3)
      .sort((a, b) => b.losses - a.losses || (b.losses / b.played) - (a.losses / a.played));
  } finally {
    state.loading = false;
    if (selectedHeroId === heroId) renderHeroDetail(heroId);
  }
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
    ${renderAnalysisPanels(heroId)}
    <section class="trend-panel"><div class="trend-heading"><div><h4>Динамика последних игр</h4><p>До 20 матчей; каждая линия нормирована отдельно, чтобы показать направление.</p></div><div class="chart-legend"><span><i class="legend-gpm"></i>GPM</span><span><i class="legend-xpm"></i>XPM</span></div></div><div class="trend-row"><b>GPM</b>${makeSparkline(chartMatches, 'gold_per_min', '#e96545', 'GPM')}</div><div class="trend-row"><b>XPM</b>${makeSparkline(chartMatches, 'xp_per_min', '#80d6b2', 'XPM')}</div></section>
    <div class="history-heading"><div><h4>Матчи на ${escapeHtml(heroNames[heroId] || hero.name)}</h4><p>Показаны ${fmt(matches.length)} из ${fmt(games)} матчей. Средние и графики обновляются по мере загрузки страниц.</p></div><span class="page-chip">${fmt(matches.length)} загружено</span></div>
    <div class="table-wrap history-table"><table><thead><tr><th>Дата</th><th>Матч</th><th>Результат</th><th>Команда</th><th>Время</th><th>У/С/П</th><th>KDA</th><th>GPM</th><th>XPM</th><th>Доб./Отказ.</th><th>Подробности</th></tr></thead><tbody>${columns || '<tr><td colspan="11">Матчи не найдены.</td></tr>'}</tbody></table></div>
    <p class="table-note">Точные общие матчи и победы берутся из сводки OpenDota. Подробные средние, график и список формируются по загруженным страницам (по 50 матчей); отдельные поля могут отсутствовать для непарсенных игр.</p>`;
  detailContent.querySelectorAll('[data-match-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const match = matches.find((row) => String(row.match_id) === button.dataset.matchId);
      if (match) openMatchDetails(match);
    });
  });
  detailContent.querySelector(`[data-analyze-hero="${heroId}"]`)?.addEventListener('click', () => analyzeMatchups(heroId));
  loadMoreButton.hidden = !hasMore.get(heroId);
}

loadMoreButton.addEventListener('click', () => {
  if (selectedHeroId != null) loadHeroMatches(selectedHeroId, false, requestToken);
});
matchDialog.querySelector('.dialog-close').addEventListener('click', () => matchDialog.close());
matchDialog.addEventListener('click', (event) => {
  if (event.target === matchDialog) matchDialog.close();
});

async function loadAll() {
  await loadProfileSummary();
  renderHeroCards();
}

loadAll();
