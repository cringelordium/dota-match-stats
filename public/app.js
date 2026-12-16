const form = document.querySelector('#match-form');
const input = document.querySelector('#match-id');
const status = document.querySelector('#status');
const result = document.querySelector('#result');
const loadHistoryButton = document.querySelector('#load-history');
const loadMoreButton = document.querySelector('#load-more');
const historyElement = document.querySelector('#history');
const heroSummary = document.querySelector('#hero-summary');
const profileStatus = document.querySelector('#profile-status');
const PAGE_SIZE = 50;
let matchHistory = [];
let historyOffset = 0;
let heroNames = {};

const formatNumber = (n) => new Intl.NumberFormat('ru-RU').format(n ?? 0);
const formatDuration = (seconds = 0) => `${Math.floor(seconds / 60)} мин ${seconds % 60} сек`;
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function renderMatch(match) {
  const players = (match.players ?? []).map((player) => {
    const name = player.name || player.personaname || `Игрок ${player.account_id ?? ''}`;
    const side = player.isRadiant ? 'Radiant' : 'Dire';
    return `<tr><td>${escapeHtml(name)}</td><td>${side}</td><td>${player.hero_id ?? '—'}</td><td>${player.kills ?? 0}/${player.deaths ?? 0}/${player.assists ?? 0}</td><td>${formatNumber(player.gold_per_min)}</td></tr>`;
  }).join('');
  const winner = match.radiant_win == null ? 'Неизвестно' : match.radiant_win ? 'Radiant' : 'Dire';
  const date = match.start_time ? new Date(match.start_time * 1000).toLocaleString('ru-RU') : 'Неизвестно';
  result.innerHTML = `<div class="result-heading"><div><p class="eyebrow">МАТЧ ${formatNumber(match.match_id)}</p><h2>Победила команда «${winner}»</h2></div><a class="external-link" href="https://www.opendota.com/matches/${encodeURIComponent(match.match_id)}" target="_blank" rel="noreferrer">OpenDota ↗</a></div>
    <div class="stats"><div><span>Продолжительность</span><strong>${formatDuration(match.duration)}</strong></div><div><span>Начало матча</span><strong>${date}</strong></div><div><span>Счёт Radiant</span><strong>${match.radiant_score ?? '—'}</strong></div><div><span>Счёт Dire</span><strong>${match.dire_score ?? '—'}</strong></div></div>
    <div class="table-wrap"><table><thead><tr><th>Игрок</th><th>Команда</th><th>ID героя</th><th>У / С / П</th><th>ЗМ</th></tr></thead><tbody>${players || '<tr><td colspan="5">Список игроков недоступен.</td></tr>'}</tbody></table></div>
    <p class="table-note">ЗМ — золото в минуту.</p>`;
  result.hidden = false;
}

async function requestOpenDota(proxyPath, directPath) {
  const response = await fetch(proxyPath);
  if (response.status === 429) {
    let direct;
    try { direct = await fetch(`https://api.opendota.com/api${directPath}`, { headers: { accept: 'application/json' } }); }
    catch { throw new Error('OpenDota ограничил запрос через сервер. Прямой запрос не удался; попробуйте позже.'); }
    if (!direct.ok) throw new Error(direct.status === 429 ? 'OpenDota временно ограничил запрос. Подождите и попробуйте снова.' : `OpenDota вернул ошибку (${direct.status}).`);
    return direct.json();
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Не удалось загрузить данные.');
  return data;
}

async function fetchMatch(matchId) {
  const path = `/matches/${encodeURIComponent(matchId)}`;
  return requestOpenDota(`/api${path}`, path);
}

async function fetchProfileMatches(params) {
  const query = params.toString();
  return requestOpenDota(`/api/profile-matches?${query}`, `/players/147730644/matches?${query}&significant=0&project=gold_per_min,xp_per_min,last_hits,denies,hero_damage,tower_damage,hero_healing,level`);
}

function renderProfile() {
  const heroes = new Map();
  const totals = { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, gpm: 0, xpm: 0, lastHits: 0 };
  for (const match of matchHistory) {
    const id = Number(match.hero_id);
    if (!id) continue;
    const radiant = Number(match.player_slot) < 128;
    const won = match.radiant_win != null && Boolean(match.radiant_win) === radiant;
    const stats = heroes.get(id) ?? { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, gpm: 0, xpm: 0, lastHits: 0 };
    const values = { kills: Number(match.kills) || 0, deaths: Number(match.deaths) || 0, assists: Number(match.assists) || 0, gpm: Number(match.gold_per_min) || 0, xpm: Number(match.xp_per_min) || 0, lastHits: Number(match.last_hits) || 0 };
    stats.matches++; totals.matches++;
    if (won) { stats.wins++; totals.wins++; }
    for (const key of Object.keys(values)) { stats[key] += values[key]; totals[key] += values[key]; }
    heroes.set(id, stats);
  }
  const avg = (sum, count) => count ? sum / count : 0;
  const heroName = (id) => heroNames[id] || `Герой ${id}`;
  const rows = [...heroes.entries()].sort((a, b) => b[1].matches - a[1].matches).map(([id, s]) => {
    const kda = (x) => (x.kills + x.assists) / Math.max(1, x.deaths);
    const delta = (value, base) => { const n = Math.round(value - base); return `<span class="delta ${n >= 0 ? 'positive' : 'negative'}">${n >= 0 ? '+' : ''}${formatNumber(n)}</span>`; };
    return `<tr><td>${escapeHtml(heroName(id))}</td><td>${s.matches}</td><td>${Math.round(s.wins / s.matches * 100)}%</td><td>${kda(s).toFixed(2)}</td><td>${Math.round(avg(s.gpm, s.matches))} ${delta(avg(s.gpm, s.matches), avg(totals.gpm, totals.matches))}</td><td>${Math.round(avg(s.xpm, s.matches))} ${delta(avg(s.xpm, s.matches), avg(totals.xpm, totals.matches))}</td><td>${Math.round(avg(s.lastHits, s.matches))}</td></tr>`;
  }).join('');
  heroSummary.innerHTML = `<div class="profile-overview"><strong>${formatNumber(totals.matches)} матчей</strong><span>Общие средние: ${avg(totals.kills, totals.matches).toFixed(1)} / ${avg(totals.deaths, totals.matches).toFixed(1)} / ${avg(totals.assists, totals.matches).toFixed(1)} У/С/П · ${Math.round(avg(totals.gpm, totals.matches))} GPM · ${Math.round(avg(totals.xpm, totals.matches))} XPM</span></div><div class="table-wrap"><table><thead><tr><th>Герой</th><th>Игры</th><th>Победы</th><th>KDA</th><th>GPM (ср.)</th><th>XPM (ср.)</th><th>Добивания</th></tr></thead><tbody>${rows}</tbody></table></div><p class="table-note">Разница GPM и XPM показана относительно твоего среднего по загруженным матчам. История зависит от публичности профиля и обработки матча в OpenDota.</p>`;
  heroSummary.hidden = false;
  historyElement.innerHTML = `<h3>История матчей <span>(${formatNumber(matchHistory.length)} загружено)</span></h3><div class="table-wrap"><table><thead><tr><th>Дата</th><th>Матч</th><th>Герой</th><th>Команда</th><th>Результат</th><th>У / С / П</th><th>GPM</th><th>XPM</th></tr></thead><tbody>${matchHistory.map((m) => { const radiant = Number(m.player_slot) < 128; const won = m.radiant_win != null && Boolean(m.radiant_win) === radiant; return `<tr><td>${m.start_time ? new Date(m.start_time * 1000).toLocaleDateString('ru-RU') : '—'}</td><td><button class="match-link" type="button" data-match-id="${escapeHtml(m.match_id)}">${formatNumber(m.match_id)}</button></td><td>${escapeHtml(heroName(m.hero_id))}</td><td>${radiant ? 'Radiant' : 'Dire'}</td><td class="${won ? 'win' : 'loss'}">${won ? 'Победа' : 'Поражение'}</td><td>${m.kills ?? 0}/${m.deaths ?? 0}/${m.assists ?? 0}</td><td>${formatNumber(m.gold_per_min)}</td><td>${formatNumber(m.xp_per_min)}</td></tr>`; }).join('')}</tbody></table></div>`;
  historyElement.querySelectorAll('[data-match-id]').forEach((button) => button.addEventListener('click', async () => {
    status.textContent = 'Загружаю подробности матча…'; result.hidden = true;
    try { renderMatch(await fetchMatch(button.dataset.matchId)); status.textContent = ''; result.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (error) { status.textContent = error.message; }
  }));
}

async function loadMatches(reset = false) {
  if (reset) { matchHistory = []; historyOffset = 0; }
  loadHistoryButton.disabled = true; loadMoreButton.disabled = true;
  profileStatus.textContent = `Загружаю матчи ${historyOffset + 1}–${historyOffset + PAGE_SIZE}…`;
  try {
    if (!Object.keys(heroNames).length) {
      try {
        const cached = JSON.parse(localStorage.getItem('dota-heroes') || 'null');
        if (cached && Date.now() - cached.savedAt < 86400000) heroNames = cached.names;
        if (!Object.keys(heroNames).length) {
          const response = await fetch('https://api.opendota.com/api/heroes');
          if (response.ok) { const heroes = await response.json(); heroNames = Object.fromEntries(heroes.map((h) => [h.id, h.localized_name])); localStorage.setItem('dota-heroes', JSON.stringify({ savedAt: Date.now(), names: heroNames })); }
        }
      } catch { /* The API match data still works when the hero list cannot load. */ }
    }
    const matches = await fetchProfileMatches(new URLSearchParams({ limit: PAGE_SIZE, offset: historyOffset }));
    matchHistory = [...matchHistory, ...matches]; historyOffset += matches.length; renderProfile();
    loadMoreButton.hidden = matches.length < PAGE_SIZE;
    profileStatus.textContent = matches.length ? `Загружено матчей: ${formatNumber(matchHistory.length)}.` : 'Больше матчей не найдено.';
  } catch (error) { profileStatus.textContent = error.message; }
  finally { loadHistoryButton.disabled = false; loadMoreButton.disabled = false; }
}

loadHistoryButton.addEventListener('click', () => loadMatches(true));
loadMoreButton.addEventListener('click', () => loadMatches());

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const matchId = input.value.trim();
  if (!/^\d{1,20}$/.test(matchId)) { status.textContent = 'ID матча должен содержать только цифры.'; result.hidden = true; return; }
  status.textContent = 'Загружаю данные матча…'; result.hidden = true; form.querySelector('button').disabled = true;
  try { renderMatch(await fetchMatch(matchId)); status.textContent = ''; }
  catch (error) { status.textContent = error.message; }
  finally { form.querySelector('button').disabled = false; }
});
