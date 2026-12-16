const form = document.querySelector('#match-form');
const input = document.querySelector('#match-id');
const status = document.querySelector('#status');
const result = document.querySelector('#result');

const formatNumber = (n) => new Intl.NumberFormat('ru-RU').format(n ?? 0);
const formatDuration = (seconds = 0) => `${Math.floor(seconds / 60)} мин ${seconds % 60} сек`;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function renderMatch(match) {
  const players = (match.players ?? []).map((player) => {
    const name = player.name || player.personaname || `Игрок ${player.account_id ?? ''}`;
    const side = player.isRadiant ? 'Сияние' : 'Тьма';
    return `<tr><td>${escapeHtml(name)}</td><td>${side}</td><td>${player.hero_id ?? '—'}</td><td>${player.kills ?? 0}/${player.deaths ?? 0}/${player.assists ?? 0}</td><td>${formatNumber(player.gold_per_min)}</td></tr>`;
  }).join('');
  const winner = match.radiant_win == null ? 'Неизвестно' : match.radiant_win ? 'Сияние' : 'Тьма';
  const date = match.start_time ? new Date(match.start_time * 1000).toLocaleString('ru-RU') : 'Неизвестно';

  result.innerHTML = `<div class="result-heading"><div><p class="eyebrow">МАТЧ ${formatNumber(match.match_id)}</p><h2>Победила команда «${winner}»</h2></div><a class="external-link" href="https://www.opendota.com/matches/${encodeURIComponent(match.match_id)}" target="_blank" rel="noreferrer">OpenDota ↗</a></div>
    <div class="stats"><div><span>Продолжительность</span><strong>${formatDuration(match.duration)}</strong></div><div><span>Начало матча</span><strong>${date}</strong></div><div><span>Счёт Сияния</span><strong>${match.radiant_score ?? '—'}</strong></div><div><span>Счёт Тьмы</span><strong>${match.dire_score ?? '—'}</strong></div></div>
    <div class="table-wrap"><table><thead><tr><th>Игрок</th><th>Команда</th><th>ID героя</th><th>У / С / П</th><th>ЗМ</th></tr></thead><tbody>${players || '<tr><td colspan="5">Список игроков недоступен.</td></tr>'}</tbody></table></div>
    <p class="table-note">ЗМ — золото в минуту. Имена героев добавим следующим шагом.</p>`;
  result.hidden = false;
}

async function fetchMatch(matchId) {
  const matchPath = `/api/matches/${encodeURIComponent(matchId)}`;
  const response = await fetch(matchPath);

  if (response.status === 429) {
    let directResponse;
    try {
      directResponse = await fetch(
        `https://api.opendota.com/api/matches/${encodeURIComponent(matchId)}`,
        { headers: { accept: 'application/json' } },
      );
    } catch {
      throw new Error('OpenDota ограничил запрос через сервер. Прямой запрос не удался; попробуйте позже.');
    }

    if (directResponse.status === 429) {
      throw new Error('OpenDota временно ограничил запрос. Подождите немного и попробуйте снова.');
    }
    if (!directResponse.ok) {
      throw new Error(`OpenDota вернул ошибку (${directResponse.status}). Попробуйте позже.`);
    }
    return directResponse.json();
  }

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Не удалось загрузить матч.');
  return data;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const matchId = input.value.trim();
  if (!/^\d{1,20}$/.test(matchId)) {
    status.textContent = 'ID матча должен содержать только цифры.';
    result.hidden = true;
    return;
  }
  status.textContent = 'Загружаю данные матча…';
  result.hidden = true;
  form.querySelector('button').disabled = true;
  try {
    renderMatch(await fetchMatch(matchId));
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    form.querySelector('button').disabled = false;
  }
});
