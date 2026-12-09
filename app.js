import {
  generateSchedule,
  calculateStandings,
  sortStandings,
  validateConfiguration
} from './scheduler.js';
import {
  BREAK_LENGTH_DEFAULT,
  BREAK_LENGTH_MAX,
  BREAK_LENGTH_MIN,
  DRAW_POINTS_DEFAULT,
  END_TIME_DEFAULT,
  LOSS_POINTS_DEFAULT,
  SLOT_LENGTH_DEFAULT,
  SLOT_LENGTH_MAX,
  SLOT_LENGTH_MIN,
  START_TIME_DEFAULT,
  WIN_POINTS_DEFAULT
} from './constants.js';

const STORAGE_KEY = 'spielplangenerator-v1';
let generatedSchedule = null;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function getBuildingCards() {
  return [...document.querySelectorAll('.building-card')].map((card) => {
    const buildingName = card.querySelector('.building-name').value.trim();
    const address = card.querySelector('.building-address').value.trim();
    const fields = [...card.querySelectorAll('.field-row')].map((row) => ({
      name: row.querySelector('.field-name').value.trim(),
      sports: row.querySelector('.field-sports').value
        .split(',').map((sport) => sport.trim()).filter(Boolean),
      active: row.querySelector('.field-active').checked
    }));
    return { name: buildingName, address, fields };
  });
}

function getAgeGroupCards() {
  return [...document.querySelectorAll('.age-group-card')].map((card) => ({
    name: card.querySelector('.age-group-name').value.trim(),
    sports: card.querySelector('.age-group-sports').value
      .split(',').map((sport) => sport.trim()).filter(Boolean),
    teams: card.querySelector('.age-group-teams').value
      .split('\n').map((team) => team.trim()).filter(Boolean)
  }));
}

function readConfiguration() {
  return {
    tournamentName: document.querySelector('#tournamentName').value.trim(),
    startDate: document.querySelector('#startDate').value,
    endDate: document.querySelector('#endDate').value,
    startTime: document.querySelector('#startTime').value,
    endTime: document.querySelector('#endTime').value,
    slotLength: Number(document.querySelector('#slotLength').value),
    breakLength: Number(document.querySelector('#breakLength').value),
    winPoints: Number(document.querySelector('#winPoints').value),
    drawPoints: Number(document.querySelector('#drawPoints').value),
    lossPoints: Number(document.querySelector('#lossPoints').value),
    buildings: getBuildingCards(),
    ageGroups: getAgeGroupCards()
  };
}

function addBuilding(building = null) {
  const container = document.querySelector('#buildings');
  const card = document.createElement('div');
  card.className = 'card building-card';
  card.innerHTML = `
    <div class="grid">
      <label>Building name
        <input class="building-name" value="${escapeHtml(building?.name || '')}" placeholder="Sports Hall">
      </label>
      <label>Address or location
        <input class="building-address" value="${escapeHtml(building?.address || '')}" placeholder="Main street 1">
      </label>
    </div>
    <h3>Playing fields</h3>
    <div class="fields"></div>
    <button type="button" class="add-field">Add playing field</button>
    <button type="button" class="remove-button remove-building">Remove building</button>
  `;

  container.appendChild(card);

  card.querySelector('.add-field').addEventListener('click', () => addField(card));
  card.querySelector('.remove-building').addEventListener('click', () => {
    card.remove();
  });

  const fields = building?.fields?.length ? building.fields : [{ name: '', sports: [], active: true }];
  fields.forEach((field) => addField(card, field));
}

function addField(buildingCard, field = null) {
  const fields = buildingCard.querySelector('.fields');
  const row = document.createElement('div');
  row.className = 'field-row card';
  row.innerHTML = `
    <label>Field name
      <input class="field-name" value="${escapeHtml(field?.name || '')}" placeholder="Field 1">
    </label>
    <label>Supported sports, separated by commas
      <input class="field-sports" value="${escapeHtml(field?.sports?.join(', ') || '')}" placeholder="Unihockey, Volleyball">
    </label>
    <label>Active
      <input class="field-active" type="checkbox" ${field?.active === false ? '' : 'checked'}>
    </label>
    <button type="button" class="remove-button remove-field">Remove</button>
  `;
  fields.appendChild(row);
  row.querySelector('.remove-field').addEventListener('click', () => row.remove());
}

function addAgeGroup(ageGroup = null) {
  const container = document.querySelector('#ageGroups');
  const card = document.createElement('div');
  card.className = 'card age-group-card';
  card.innerHTML = `
    <div class="grid">
      <label>Age group name
        <input class="age-group-name" value="${escapeHtml(ageGroup?.name || '')}" placeholder="U21">
      </label>
      <label>Sports, separated by commas
        <input class="age-group-sports" value="${escapeHtml(ageGroup?.sports?.join(', ') || '')}" placeholder="Unihockey, Volleyball">
      </label>
    </div>
    <label>Teams, one per line
      <textarea class="age-group-teams" placeholder="Team Alpha&#10;Team Beta&#10;Team Gamma">${escapeHtml(ageGroup?.teams?.join('\n') || '')}</textarea>
    </label>
    <button type="button" class="remove-button remove-age-group">Remove age group</button>
  `;
  container.appendChild(card);
  card.querySelector('.remove-age-group').addEventListener('click', () => card.remove());
}

function showMessages(messages) {
  const box = document.querySelector('#messages');
  box.innerHTML = '';

  if (!messages.length) return;

  messages.forEach((message) => {
    const item = document.createElement('div');
    item.className = 'message';
    item.textContent = message;
    box.appendChild(item);
  });
}

function renderSchedule(result) {
  const output = document.querySelector('#scheduleOutput');

  if (!result.matches.length) {
    output.innerHTML = '<p>No matches could be generated. Check the validation and warning messages above.</p>';
    return;
  }

  const sorted = [...result.matches].sort((a, b) =>
    `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`)
  );

  let html = `<h3>${escapeHtml(document.querySelector('#tournamentName').value)}</h3>`;
  html += '<h3>Matches</h3><table><thead><tr>';
  html += '<th>Date</th><th>Time</th><th>Age group</th><th>Match</th><th>Sport</th><th>Building</th><th>Field</th><th>Score</th>';
  html += '</tr></thead><tbody>';

  sorted.forEach((match) => {
    const scoreA = match.result?.teamA ?? '';
    const scoreB = match.result?.teamB ?? '';
    html += `<tr>
      <td>${escapeHtml(match.date)}</td>
      <td>${escapeHtml(match.start)}-${escapeHtml(match.end)}</td>
      <td>${escapeHtml(match.ageGroup)}</td>
      <td>${escapeHtml(match.teamA)} vs ${escapeHtml(match.teamB)}</td>
      <td>${escapeHtml(match.sport)}</td>
      <td>${escapeHtml(match.building)}</td>
      <td>${escapeHtml(match.field)}</td>
      <td>
        <input class="score-input" data-match-id="${match.id}" data-team="teamA" type="number" min="0" value="${scoreA}" aria-label="${escapeHtml(match.teamA)} score">
        -
        <input class="score-input" data-match-id="${match.id}" data-team="teamB" type="number" min="0" value="${scoreB}" aria-label="${escapeHtml(match.teamB)} score">
      </td>
    </tr>`;
  });

  html += '</tbody></table><h3>Standings</h3><table><thead><tr>';
  html += '<th>Team</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>Scored</th><th>Allowed</th><th>Difference</th><th>Points</th>';
  html += '</tr></thead><tbody>';

  const standings = sortStandings(result.standings);
  standings.forEach((row) => {
    html += `<tr><td>${escapeHtml(row.team)}</td><td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td><td>${row.scored}</td><td>${row.allowed}</td><td>${row.difference}</td><td>${row.points}</td></tr>`;
  });

  html += '</tbody></table><button id="exportCsv" type="button">Export CSV</button>'; 
  output.innerHTML = html;

  output.querySelector('#exportCsv').addEventListener('click', exportCsv);

  output.querySelectorAll('.score-input').forEach((input) => {
    input.addEventListener('change', updateScore);
  });
}

function updateScore() {
  if (!generatedSchedule) return;

  for (const match of generatedSchedule.matches) {
    const teamAInput = document.querySelector(`.score-input[data-match-id="${match.id}"][data-team="teamA"]`);
    const teamBInput = document.querySelector(`.score-input[data-match-id="${match.id}"][data-team="teamB"]`);

    if (teamAInput?.value !== '' && teamBInput?.value !== '') {
      match.result = {
        teamA: Number(teamAInput.value),
        teamB: Number(teamBInput.value)
      };
    } else {
      match.result = null;
    }
  }

  const config = readConfiguration();
  generatedSchedule.standings = calculateStandings(generatedSchedule.matches, config);
  renderSchedule(generatedSchedule);
}

function exportCsv() {
  if (!generatedSchedule) return;

  const rows = [['Date', 'Time', 'Age group', 'Team A', 'Team B', 'Sport', 'Building', 'Playing field', 'Team A score', 'Team B score']];
  for (const match of generatedSchedule.matches) {
    rows.push([
      match.date,
      `${match.start}-${match.end}`,
      match.ageGroup,
      match.teamA,
      match.teamB,
      match.sport,
      match.building,
      match.field,
      match.result?.teamA ?? '',
      match.result?.teamB ?? ''
    ]);
  }

  const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'schedule.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function saveConfiguration() {
  const data = { config: readConfiguration(), schedule: generatedSchedule };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  showMessages(['Configuration and generated results saved in this browser.']);
}

function loadConfiguration() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    showMessages(['No saved configuration was found.']);
    return;
  }

  const data = JSON.parse(saved);
  applyConfiguration(data.config);
  generatedSchedule = data.schedule || null;
  if (generatedSchedule) {
    renderSchedule(generatedSchedule);
  }
  showMessages(['Saved configuration loaded.']);
}

function applyConfiguration(config) {
  document.querySelector('#tournamentName').value = config.tournamentName || '';
  document.querySelector('#startDate').value = config.startDate || '';
  document.querySelector('#endDate').value = config.endDate || '';
  document.querySelector('#startTime').value = config.startTime || START_TIME_DEFAULT;
  document.querySelector('#endTime').value = config.endTime || END_TIME_DEFAULT;
  document.querySelector('#slotLength').value = config.slotLength ?? SLOT_LENGTH_DEFAULT;
  document.querySelector('#breakLength').value = config.breakLength ?? BREAK_LENGTH_DEFAULT;
  document.querySelector('#winPoints').value = config.winPoints ?? WIN_POINTS_DEFAULT;
  document.querySelector('#drawPoints').value = config.drawPoints ?? DRAW_POINTS_DEFAULT;
  document.querySelector('#lossPoints').value = config.lossPoints ?? LOSS_POINTS_DEFAULT;

  document.querySelector('#buildings').innerHTML = '';
  (config.buildings || []).forEach(addBuilding);
  if (!document.querySelectorAll('.building-card').length) addBuilding();

  document.querySelector('#ageGroups').innerHTML = '';
  (config.ageGroups || []).forEach(addAgeGroup);
  if (!document.querySelectorAll('.age-group-card').length) addAgeGroup();
}

function setDefaultDates() {
  const today = new Date();
  const start = today.toISOString().slice(0, 10);
  document.querySelector('#startDate').value = start;
  document.querySelector('#endDate').value = start;
}

function initialize() {
  setDefaultDates();

  const startTime = document.querySelector('#startTime');
  const endTime = document.querySelector('#endTime');
  const slotLength = document.querySelector('#slotLength');
  const breakLength = document.querySelector('#breakLength');
  const winPoints = document.querySelector('#winPoints');
  const drawPoints = document.querySelector('#drawPoints');
  const lossPoints = document.querySelector('#lossPoints');

  startTime.value = START_TIME_DEFAULT;
  endTime.value = END_TIME_DEFAULT;
  slotLength.min = String(SLOT_LENGTH_MIN);
  slotLength.max = String(SLOT_LENGTH_MAX);
  slotLength.value = String(SLOT_LENGTH_DEFAULT);
  breakLength.min = String(BREAK_LENGTH_MIN);
  breakLength.max = String(BREAK_LENGTH_MAX);
  breakLength.value = String(BREAK_LENGTH_DEFAULT);
  winPoints.value = String(WIN_POINTS_DEFAULT);
  drawPoints.value = String(DRAW_POINTS_DEFAULT);
  lossPoints.value = String(LOSS_POINTS_DEFAULT);

  addBuilding({
    name: 'Sports Hall',
    address: '',
    fields: [
      { name: 'Field 1', sports: ['Unihockey', 'Volleyball', 'Korbball'], active: true }
    ]
  });

  addAgeGroup({
    name: 'Uni',
    sports: ['Unihockey', 'Volleyball', 'Korbball'],
    teams: ['Team Alpha', 'Team Beta', 'Team Gamma', 'Team Delta']
  });

  document.querySelectorAll('.tab-button').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.tab-button').forEach((item) => item.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      document.querySelector(`#${button.dataset.tab}`).classList.add('active');
    });
  });

  document.querySelector('#addBuilding').addEventListener('click', () => addBuilding());
  document.querySelector('#addAgeGroup').addEventListener('click', () => addAgeGroup());

  document.querySelector('#generateButton').addEventListener('click', () => {
    const config = readConfiguration();
    const errors = validateConfiguration(config);

    if (errors.length) {
      showMessages(errors.map((error) => `Error: ${error}`));
      const panel = document.querySelector('#schedule');
      generatedSchedule = null;
      panel.classList.add('active');
      return;
    }

    generatedSchedule = generateSchedule(config);
    const messages = [];
    if (generatedSchedule.errors.length) {
      messages.push(...generatedSchedule.errors.map((message) => `Error: ${message}`));
    }
    if (generatedSchedule.warnings.length) {
      messages.push(...generatedSchedule.warnings.map((message) => `Warning: ${message}`));
    }
    if (!generatedSchedule.warnings.length && !generatedSchedule.errors.length) {
      messages.push(`Success: ${generatedSchedule.matches.length} matches generated.`);
    }

    showMessages(messages);
    renderSchedule(generatedSchedule);
  });

  document.querySelector('#saveButton').addEventListener('click', saveConfiguration);
  document.querySelector('#loadButton').addEventListener('click', loadConfiguration);
  document.querySelector('#clearButton').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    showMessages(['Saved data cleared.']);
  });
  document.querySelector('#printButton').addEventListener('click', () => window.print());
}

initialize();
