import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  changeMargin, comparisonWave, ELECTIONS, hemicycleSeats, leadMargin, marginOfError, minimalMajorities,
  monthOf, pollMonthly, pollMovements, pollRank, pollSnapshot, spreadLabels, TERM_START, termRange,
} from '../../src/lib/poll-insights.js';
import { pollSeatParties, pollValue, validatePolls } from '../../src/lib/polls.js';
import { allocateSeats } from '../../src/lib/seats.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const fixture = read('../fixtures/polls/normalized.json');
// A frozen copy of the published snapshot of 9 December 2026: 8 years of waves.
const history = read('../fixtures/polls/history-2026-12.json');
const close = (actual, expected, digits = 2) => assert.equal(actual.toFixed(digits), expected.toFixed(digits));

test('the history fixture is a valid snapshot', () => {
  assert.equal(validatePolls(history), history);
});

test('margins of error follow the binomial formula on the effective sample', () => {
  close(marginOfError(250, 10, 2744), 1.96 * Math.sqrt(0.25 * 0.75 / 2744) * 100);
  close(marginOfError(250, 10, 2744), 1.62);
  assert.equal(marginOfError(null, 10, 100), null);
  assert.equal(marginOfError(250, 10, 0), null);
  // A change between two samples is wider than either margin alone.
  assert.ok(changeMargin(250, 240, 10, 2744, 2744) > marginOfError(250, 10, 2744));
  close(changeMargin(250, 250, 10, 2744, 2744), Math.SQRT2 * marginOfError(250, 10, 2744));
  // A lead within one poll: (p + q − (p − q)²) / n.
  close(leadMargin(256, 195, 10, 2744), 1.96 * Math.sqrt((0.256 + 0.195 - 0.061 ** 2) / 2744) * 100);
});

test('comparison waves are the previous result, four weeks earlier and one year earlier', () => {
  const waves = history.series.fourWeek;
  assert.equal(waves.at(-1).end, '2026-12-06');
  assert.equal(comparisonWave(waves, 'previous').end, '2026-11-29');
  assert.equal(comparisonWave(waves, 'month').end, '2026-11-08');
  assert.equal(comparisonWave(waves, 'year').end, '2025-11-29');
  assert.equal(comparisonWave(fixture.series.fourWeek, 'year'), null);
  assert.equal(comparisonWave(waves.slice(0, 1), 'previous'), null);
  assert.throws(() => comparisonWave(waves, 'decade'), /Unknown comparison/);
});

test('the snapshot ranks named parties, keeps Other last and flags only changes beyond sampling error', () => {
  const previous = pollSnapshot(history, 'fourWeek', 'previous');
  assert.deepEqual(previous.rows.map(({ id }) => id),
    ['center', 'isamaa', 'sde', 'ekre', 'reform', 'parempoolsed', 'e200', 'greens', 'other']);
  assert.ok(previous.rows.every(({ significant }) => !significant), 'a one-week step moves nothing beyond error');
  const year = Object.fromEntries(pollSnapshot(history, 'fourWeek', 'year').rows.map((row) => [row.id, row]));
  assert.equal(year.isamaa.change, -96);
  assert.equal(year.isamaa.significant, true);
  assert.equal(year.ekre.change, -13);
  assert.equal(year.ekre.significant, false);
  assert.deepEqual(previous.rows.filter(({ aboveThreshold }) => aboveThreshold).map(({ id }) => id),
    ['center', 'isamaa', 'sde', 'ekre', 'reform', 'parempoolsed']);
  assert.equal(previous.rows.at(-1).aboveThreshold, false, 'Other never counts as above the threshold');
  // Weekly comparisons use weekly waves.
  assert.equal(pollSnapshot(fixture, 'weekly').rows[0].change, -4);
});

test('key movements report the lead, the biggest change and the party nearest the threshold', () => {
  const [lead, move, threshold] = pollMovements(fixture, pollSnapshot(fixture, 'fourWeek'));
  assert.deepEqual([lead.kind, lead.leader.id, lead.second.id, lead.clear], ['lead', 'center', 'isamaa', true]);
  close(lead.gap, 3.4, 1);
  assert.deepEqual([move.kind, move.party.id], ['steady', 'reform']);
  close(move.change, 0.7, 1);
  assert.deepEqual([threshold.kind, threshold.party.id, threshold.clear], ['threshold', 'parempoolsed', false]);
  close(threshold.distance, 0.8, 1);
  const [, yearMove] = pollMovements(history, pollSnapshot(history, 'fourWeek', 'year'));
  assert.deepEqual([yearMove.kind, yearMove.party.id, yearMove.count], ['move', 'isamaa', 6]);
  // With no earlier wave there is no change line at all.
  assert.deepEqual(pollMovements(fixture, pollSnapshot(fixture, 'fourWeek', 'year')).map(({ kind }) => kind),
    ['lead', 'threshold']);
});

test('monthly history keeps the last wave of each month', () => {
  const months = pollMonthly(history.series.fourWeek, 24);
  assert.equal(months.length, 24);
  assert.equal(months[0].month, '2025-01');
  assert.equal(months.at(-1).month, '2026-12');
  for (const { month, wave } of months) {
    assert.equal(monthOf(wave), month);
    assert.ok(!history.series.fourWeek.some((other) => monthOf(other) === month && other.end > wave.end));
  }
  assert.equal(pollMonthly(history.series.fourWeek, 0).length, new Set(history.series.fourWeek.map(monthOf)).size);
});

test('term high and low count only waves whose fieldwork began after the 2023 election', () => {
  for (const { id } of history.parties.filter(({ other }) => !other)) {
    const values = history.series.fourWeek.filter((wave) => wave.start > TERM_START)
      .map((wave) => pollValue(history, wave, id)).filter((value) => value !== null);
    const { high, low } = termRange(history, history.series.fourWeek, id);
    assert.equal(high.value, Math.max(...values), id);
    assert.equal(low.value, Math.min(...values), id);
    assert.ok(high.wave.start > TERM_START && low.wave.start > TERM_START);
  }
  assert.equal(pollRank(history, history.series.fourWeek.at(-1), 'center'), 1);
  assert.equal(pollRank(history, history.series.fourWeek.at(-1), 'reform'), 5);
});

test('minimal majorities are exactly the winning sets that need every member', () => {
  const wave = history.series.fourWeek.at(-1);
  const seats = allocateSeats(pollSeatParties(history, wave));
  const parties = history.parties.filter(({ other }) => !other).map(({ id }) => ({ id, seats: seats[id] }));
  const found = minimalMajorities(parties, 51);
  assert.equal(found[0].total, 51);
  assert.deepEqual(found[0].members.map(({ id }) => id).sort(), ['ekre', 'parempoolsed', 'reform', 'sde']);
  const seated = parties.filter(({ seats: won }) => won > 0);
  const key = (members) => members.map(({ id }) => id).sort().join('+');
  const expected = [];
  for (let mask = 1; mask < 1 << seated.length; mask++) {
    const members = seated.filter((_, index) => mask & (1 << index));
    const total = members.reduce((sum, { seats: won }) => sum + won, 0);
    const minimal = total >= 51 && members.every(({ seats: won }) => total - won < 51);
    if (minimal) expected.push(key(members));
  }
  assert.deepEqual(found.map(({ members }) => key(members)).sort(), expected.sort());
  assert.ok(found.every(({ total }, index) => index === 0 || total >= found[index - 1].total));
  assert.deepEqual(minimalMajorities([{ id: 'a', seats: 60 }, { id: 'b', seats: 41 }], 51).map(({ members }) => key(members)), ['a']);
});

test('the hemicycle has one seat per member, in rows, ordered left to right', () => {
  const seats = hemicycleSeats(101);
  assert.equal(seats.length, 101);
  assert.equal(new Set(seats.map(({ x, y }) => `${x.toFixed(4)},${y.toFixed(4)}`)).size, 101);
  for (const { x, y } of seats) {
    const radius = Math.hypot(x, y);
    assert.ok(radius >= 0.399 && radius <= 1.0001 && y >= -1e-9);
  }
  assert.ok(seats.every(({ angle }, index) => index === 0 || angle <= seats[index - 1].angle));
  assert.equal(new Set(seats.map(({ row }) => row)).size, 5);
});

test('line labels are spread apart within bounds and keep their order', () => {
  const placed = spreadLabels([50, 52, 53, 120], 8, 10, 130);
  assert.ok(placed[1] - placed[0] >= 8 - 1e-6 && placed[2] - placed[1] >= 8 - 1e-6);
  assert.equal(placed[3], 120);
  const crowded = spreadLabels([5, 5, 5], 10, 0, 100);
  assert.ok(crowded[0] >= 0 && crowded[2] <= 100 && crowded[1] - crowded[0] >= 10 - 1e-6);
  assert.deepEqual(spreadLabels([], 5, 0, 10), []);
});

test('the marked elections are real election days in order', () => {
  assert.deepEqual(ELECTIONS.map(({ date }) => date), ['2019-03-03', '2021-10-17', '2023-03-05', '2025-10-19']);
  assert.equal(TERM_START, '2023-03-05');
});
