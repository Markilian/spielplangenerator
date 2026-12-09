import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roundRobin,
  dateList,
  createTimeSlots,
  generateSchedule,
  sortStandings
} from '../scheduler.js';

test('round robin creates every pair once for four teams', () => {
  const rounds = roundRobin(['A', 'B', 'C', 'D']);
  const pairs = rounds.flat().map(([a, b]) => [a, b].sort().join('|')).sort();
  assert.deepEqual(pairs, ['A|B', 'A|C', 'A|D', 'B|C', 'B|D', 'C|D']);
});

test('dateList includes both start and end dates', () => {
  assert.deepEqual(dateList('2026-10-10', '2026-10-12'), [
    '2026-10-10', '2026-10-11', '2026-10-12'
  ]);
});

test('createTimeSlots respects slot and break lengths', () => {
  const slots = createTimeSlots({
    startDate: '2026-10-10',
    endDate: '2026-10-10',
    startTime: '09:00',
    endTime: '11:00',
    slotLength: 30,
    breakLength: 0
  });
  assert.equal(slots.length, 4);
  assert.equal(slots[0].start, '09:00');
  assert.equal(slots[3].end, '11:00');
});

test('generateSchedule does not put both teams in overlapping slots', () => {
  const result = generateSchedule({
    tournamentName: 'Test Cup',
    startDate: '2026-10-10',
    endDate: '2026-10-10',
    startTime: '09:00',
    endTime: '18:00',
    slotLength: 60,
    breakLength: 0,
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    buildings: [{
      name: 'Hall',
      fields: [{ name: 'Field 1', sports: ['Volleyball'], active: true }]
    }],
    ageGroups: [{
      name: 'Women',
      sports: ['Volleyball'],
      teams: ['A', 'B', 'C', 'D']
    }]
  });

  assert.equal(result.errors.length, 0);
  assert.equal(result.matches.length, 6);

  for (const match of result.matches) {
    const conflicts = result.matches.filter((other) =>
      other !== match &&
      other.date === match.date &&
      other.start === match.start &&
      (other.teamA === match.teamA || other.teamA === match.teamB ||
       other.teamB === match.teamA || other.teamB === match.teamB)
    );
    assert.equal(conflicts.length, 0);
  }
});

test('standings sort points then wins then difference', () => {
  const standings = {
    A: { team: 'A', points: 4, wins: 2, difference: 5, scored: 7 },
    B: { team: 'B', points: 4, wins: 1, difference: 8, scored: 9 }
  };
  assert.equal(sortStandings(standings)[0].team, 'A');
});
