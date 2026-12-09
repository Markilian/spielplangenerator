// Small, readable scheduling helpers. No external libraries are used.

import {
  BREAK_LENGTH_MAX,
  BREAK_LENGTH_MIN,
  MINUTES_PER_HOUR,
  MIN_TEAMS_PER_AGE_GROUP,
  SLOT_LENGTH_MAX,
  SLOT_LENGTH_MIN
} from './constants.js';

export function createIdPrefix(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
}

// Each team plays every other team once.
export function roundRobin(teamNames) {
  const teams = [...teamNames];
  if (teams.length % 2 === 1) teams.push(null);

  const rounds = [];
  const teamCount = teams.length;

  for (let round = 0; round < teamCount - 1; round += 1) {
    const matches = [];
    for (let position = 0; position < teamCount / 2; position += 1) {
      const teamA = teams[position];
      const teamB = teams[teamCount - 1 - position];
      if (teamA && teamB) matches.push([teamA, teamB]);
    }
    rounds.push(matches);

    // Keep the first team fixed and rotate all others.
    teams.splice(1, 0, teams.pop());
  }

  return rounds;
}

export function dateList(startDate, endDate) {
  const dates = [];
  const current = new Date(`${startDate}T12:00:00`);
  const last = new Date(`${endDate}T12:00:00`);

  if (Number.isNaN(current.getTime()) || Number.isNaN(last.getTime()) || current > last) {
    return dates;
  }

  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function minutesFromTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * MINUTES_PER_HOUR) + minutes;
}

export function timeFromMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function createTimeSlots(config) {
  const dates = dateList(config.startDate, config.endDate);
  const first = minutesFromTime(config.startTime);
  const last = minutesFromTime(config.endTime);
  const step = config.slotLength + config.breakLength;
  const slots = [];

  if (!dates.length || !first || Number.isNaN(last) || step <= BREAK_LENGTH_MIN) return slots;

  for (const date of dates) {
    for (let start = first; start + config.slotLength <= last; start += step) {
      slots.push({
        date,
        start: timeFromMinutes(start),
        end: timeFromMinutes(start + config.slotLength)
      });
    }
  }
  return slots;
}

export function generateSchedule(config) {
  const errors = validateConfiguration(config);
  if (errors.length) return { matches: [], standings: {}, errors, warnings: [] };

  const matches = [];
  const warnings = [];
  const teamBusy = new Map();
  const fieldBusy = new Map();
  const timeSlots = createTimeSlots(config);

  for (const ageGroup of config.ageGroups) {
    const teams = ageGroup.teams.map((team) => team.trim()).filter(Boolean);
    const sports = ageGroup.sports.map((sport) => sport.trim()).filter(Boolean);
    if (teams.length < MIN_TEAMS_PER_AGE_GROUP) {
      warnings.push(`Age group "${ageGroup.name}" needs at least two teams.`);
      continue;
    }

    if (!sports.length) {
      warnings.push(`Age group "${ageGroup.name}" has no sports.`);
      continue;
    }

    const rounds = roundRobin(teams);
    let flatMatchIndex = 0;

    for (const round of rounds) {
      for (const [teamA, teamB] of round) {
        const sport = sports[flatMatchIndex % sports.length];
        const compatibleFields = [];

        for (const building of config.buildings) {
          for (const field of building.fields) {
            if (field.active !== false && field.sports.includes(sport)) {
              compatibleFields.push({ buildingName: building.name, fieldName: field.name });
            }
          }
        }

        if (!compatibleFields.length) {
          warnings.push(`No available field supports ${sport} for ${teamA} vs ${teamB}.`);
          flatMatchIndex += 1;
          continue;
        }

        let placed = false;

        for (const slot of timeSlots) {
          if (placed) break;
          const teamKey = `${slot.date} ${slot.start}`;

          if (teamBusy.get(`${teamA}|${teamKey}`) || teamBusy.get(`${teamB}|${teamKey}`)) continue;

          for (const compatible of compatibleFields) {
            const fieldKey = `${compatible.buildingName}|${compatible.fieldName}|${slot.date}|${slot.start}`;
            if (fieldBusy.has(fieldKey)) continue;

            const match = {
              id: `${createIdPrefix(ageGroup.name)}-${matches.length + 1}`,
              ageGroup: ageGroup.name,
              teamA,
              teamB,
              sport,
              building: compatible.buildingName,
              field: compatible.fieldName,
              date: slot.date,
              start: slot.start,
              end: slot.end,
              result: null
            };

            matches.push(match);
            teamBusy.set(`${teamA}|${teamKey}`, true);
            teamBusy.set(`${teamB}|${teamKey}`, true);
            fieldBusy.set(fieldKey, true);
            placed = true;
            break;
          }
        }

        if (!placed) {
          warnings.push(`No free time slot or field for ${teamA} vs ${teamB} (${sport}).`);
        }
        flatMatchIndex += 1;
      }
    }
  }

  return { matches, standings: calculateStandings(matches, config), errors, warnings };
}

export function validateConfiguration(config) {
  const errors = [];
  if (!config.tournamentName.trim()) errors.push('Tournament name is required.');
  if (!config.startDate || !config.endDate) errors.push('Start date and end date are required.');
  if (config.startDate && config.endDate && config.startDate > config.endDate) {
    errors.push('End date must be on or after start date.');
  }
  if (minutesFromTime(config.startTime) >= minutesFromTime(config.endTime)) {
    errors.push('End time must be after start time.');
  }
  if (config.slotLength < SLOT_LENGTH_MIN) errors.push(`Slot length must be at least ${SLOT_LENGTH_MIN} minutes.`);
  if (config.slotLength > SLOT_LENGTH_MAX) errors.push(`Slot length must be at most ${SLOT_LENGTH_MAX} minutes.`);
  if (config.breakLength < BREAK_LENGTH_MIN) errors.push(`Break length must be at least ${BREAK_LENGTH_MIN} minutes.`);
  if (config.breakLength > BREAK_LENGTH_MAX) errors.push(`Break length must be at most ${BREAK_LENGTH_MAX} minutes.`);

  if (!config.buildings.length) errors.push('Add at least one building.');

  let fieldCount = 0;
  for (const building of config.buildings) {
    if (!building.name.trim()) errors.push('Every building needs a name.');
    for (const field of building.fields) {
      fieldCount += 1;
      if (!field.name.trim()) errors.push('Every playing field needs a name.');
      if (!field.sports.length) errors.push(`Playing field "${field.name}" needs at least one sport.`);
    }
  }
  if (fieldCount === 0) errors.push('Add at least one playing field.');

  if (!config.ageGroups.length) errors.push('Add at least one age group.');
  for (const ageGroup of config.ageGroups) {
    if (!ageGroup.name.trim()) errors.push('Every age group needs a name.');
    if (!ageGroup.sports.length) errors.push(`Age group "${ageGroup.name}" needs at least one sport.`);
    if (ageGroup.teams.length < MIN_TEAMS_PER_AGE_GROUP) errors.push(`Age group "${ageGroup.name}" needs at least two teams.`);
  }

  return [...new Set(errors)];
}

export function calculateStandings(matches, config) {
  const standings = {};

  for (const match of matches) {
    for (const team of [match.teamA, match.teamB]) {
      if (!standings[team]) {
        standings[team] = { team, played: 0, wins: 0, draws: 0, losses: 0, scored: 0, allowed: 0, difference: 0, points: 0 };
      }
    }
  }

  for (const match of matches) {
    if (!match.result) continue;
    const teamA = standings[match.teamA];
    const teamB = standings[match.teamB];
    teamA.played += 1;
    teamB.played += 1;
    teamA.scored += match.result.teamA;
    teamA.allowed += match.result.teamB;
    teamB.scored += match.result.teamB;
    teamB.allowed += match.result.teamA;

    if (match.result.teamA > match.result.teamB) {
      teamA.wins += 1;
      teamB.losses += 1;
      teamA.points += config.winPoints;
      teamB.points += config.lossPoints;
    } else if (match.result.teamA < match.result.teamB) {
      teamB.wins += 1;
      teamA.losses += 1;
      teamB.points += config.winPoints;
      teamA.points += config.lossPoints;
    } else {
      teamA.draws += 1;
      teamB.draws += 1;
      teamA.points += config.drawPoints;
      teamB.points += config.drawPoints;
    }
  }

  for (const row of Object.values(standings)) {
    row.difference = row.scored - row.allowed;
  }

  return standings;
}

export function sortStandings(standings) {
  return Object.values(standings).sort((a, b) =>
    b.points - a.points ||
    b.wins - a.wins ||
    b.difference - a.difference ||
    b.scored - a.scored ||
    a.team.localeCompare(b.team)
  );
}
