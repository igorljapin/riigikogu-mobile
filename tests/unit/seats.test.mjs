import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateSeats, majorityChance, seededRandom, seedFrom, simulateSeats, TOTAL_SEATS,
} from '../../src/lib/seats.js';
import { pollSeatParties, validatePolls } from '../../src/lib/polls.js';

const fixture = validatePolls(JSON.parse(readFileSync(new URL('../fixtures/polls/normalized.json', import.meta.url))));

/** The four-week wave ending 6 Dec 2026, as published. */
const DECEMBER = [
  { id: 'center', share: 25.6 }, { id: 'isamaa', share: 19.5 }, { id: 'sde', share: 18.8 },
  { id: 'ekre', share: 13.0 }, { id: 'reform', share: 12.6 }, { id: 'parempoolsed', share: 5.3 },
  { id: 'e200', share: 1.0 }, { id: 'greens', share: 0.9 }, { id: 'other', share: 3.1, eligible: false },
];

/** An independent statement of the rule: rank every quotient, keep the top 101. */
function reference(parties, exponent = 0.9) {
  const quotients = [];
  for (const { id, share, eligible = true } of parties) {
    if (!eligible || share < 5 || share <= 0) continue;
    for (let k = 1; k <= TOTAL_SEATS; k += 1) quotients.push({ id, share, q: share / k ** exponent });
  }
  quotients.sort((a, b) => b.q - a.q || b.share - a.share || (a.id < b.id ? -1 : 1));
  const seats = Object.fromEntries(parties.map(({ id }) => [id, 0]));
  for (const { id } of quotients.slice(0, TOTAL_SEATS)) seats[id] += 1;
  return seats;
}

test('the modified divisors 1, 2^0.9, 3^0.9 … decide seats, not plain d’Hondt', () => {
  const seats = allocateSeats(DECEMBER);
  assert.deepEqual(seats, {
    center: 29, isamaa: 21, sde: 20, ekre: 13, reform: 13, parempoolsed: 5, e200: 0, greens: 0, other: 0,
  });
  const plain = allocateSeats(DECEMBER, { exponent: 1 });
  assert.equal(plain.center, 28);
  assert.equal(plain.ekre, 14);
  // A hand-worked case: 60/40 for five seats. Quotients 60, 40, 32.2, 22.3, 21.4.
  assert.deepEqual(allocateSeats([{ id: 'a', share: 60 }, { id: 'b', share: 40 }], { seats: 5 }), { a: 3, b: 2 });
});

test('the 5% threshold is inclusive and ineligible categories never win', () => {
  const seats = allocateSeats([
    { id: 'big', share: 60 }, { id: 'edge', share: 5 }, { id: 'under', share: 4.99 },
    { id: 'bucket', share: 30.01, eligible: false },
  ]);
  assert.ok(seats.edge > 0);
  assert.equal(seats.under, 0);
  assert.equal(seats.bucket, 0);
  assert.equal(seats.big + seats.edge, TOTAL_SEATS);
  assert.deepEqual(allocateSeats([{ id: 'a', share: 3 }, { id: 'b', share: 97, eligible: false }]), { a: 0, b: 0 });
});

test('the allocation matches an independent statement of the rule on random polls', () => {
  const random = seededRandom(2027);
  for (let run = 0; run < 400; run += 1) {
    const raw = Array.from({ length: 3 + Math.floor(random() * 8) }, () => random() ** 2);
    const sum = raw.reduce((a, b) => a + b, 0);
    const parties = raw.map((value, index) => ({ id: `p${index}`, share: Math.round(value / sum * 1000) / 10 }));
    const seats = allocateSeats(parties);
    assert.deepEqual(seats, reference(parties), JSON.stringify(parties));
    const total = Object.values(seats).reduce((a, b) => a + b, 0);
    assert.equal(total, parties.some(({ share }) => share >= 5) ? TOTAL_SEATS : 0);
  }
});

test('exact ties are broken the same way every time', () => {
  const tied = [{ id: 'b', share: 50 }, { id: 'a', share: 50 }];
  assert.deepEqual(allocateSeats(tied), { b: 50, a: 51 });
  assert.deepEqual(allocateSeats([...tied].reverse()), { a: 51, b: 50 });
});

test('the simulation is reproducible, bounded and centred on the published shares', () => {
  const first = simulateSeats(DECEMBER, 2744, { seed: seedFrom('fourWeek:x') });
  const again = simulateSeats(DECEMBER, 2744, { seed: seedFrom('fourWeek:x') });
  assert.deepEqual(first.parties, again.parties);
  assert.equal(first.samples.length, 2000);
  for (const row of first.samples) assert.equal(row.reduce((a, b) => a + b, 0), TOTAL_SEATS);
  const point = allocateSeats(DECEMBER);
  for (const { id } of DECEMBER) {
    const { low, median, high, inParliament } = first.parties[id];
    assert.ok(low <= point[id] && point[id] <= high, id);
    assert.ok(low <= median && median <= high, id);
    assert.ok(inParliament >= 0 && inParliament <= 1, id);
  }
  assert.equal(first.parties.center.inParliament, 1);
  assert.equal(first.parties.other.inParliament, 0);
  assert.equal(first.parties.e200.inParliament, 0);
  // Parempoolsed sits 0.3 points above the threshold: often in, often out.
  assert.ok(first.parties.parempoolsed.inParliament > 0.5 && first.parties.parempoolsed.inParliament < 0.95);
});

test('a smaller sample widens the ranges and an enormous one collapses them', () => {
  const weekly = simulateSeats(DECEMBER, 668, { seed: 3 });
  const aggregate = simulateSeats(DECEMBER, 2744, { seed: 3 });
  const width = ({ parties }) => parties.center.high - parties.center.low;
  assert.ok(width(weekly) > width(aggregate));
  const certain = simulateSeats(DECEMBER, 1e9, { draws: 200, seed: 3 });
  const point = allocateSeats(DECEMBER);
  for (const { id } of DECEMBER) {
    assert.deepEqual([certain.parties[id].low, certain.parties[id].high], [point[id], point[id]], id);
  }
  assert.throws(() => simulateSeats(DECEMBER, 0), /sample size/);
});

test('majority chances count the draws in which a combination reaches 51', () => {
  const simulation = simulateSeats(DECEMBER, 2744, { seed: 11 });
  const index = (id) => DECEMBER.findIndex((party) => party.id === id);
  assert.equal(majorityChance(simulation, []), 0);
  assert.equal(majorityChance(simulation, DECEMBER.map((_, i) => i)), 1);
  const pair = [index('center'), index('isamaa')];
  const manual = simulation.samples.filter((row) => row[pair[0]] + row[pair[1]] >= 51).length / 2000;
  assert.equal(majorityChance(simulation, pair), manual);
  // Center and Isamaa have 50 seats at the published shares: a coin flip.
  assert.ok(manual > 0.2 && manual < 0.8, String(manual));
  assert.equal(majorityChance(simulation, [index('reform'), index('e200')]), 0);
});

test('poll waves enter the projection with every category and Other ineligible', () => {
  const wave = fixture.series.fourWeek.at(-1);
  const parties = pollSeatParties(fixture, wave);
  assert.equal(parties.length, fixture.parties.length);
  const total = parties.reduce((sum, { share }) => sum + share, 0);
  assert.ok(Math.abs(total - 100) < 0.5, String(total));
  for (const { id, eligible } of parties) {
    assert.equal(eligible, !fixture.parties.find((party) => party.id === id).other, id);
  }
  const seats = allocateSeats(parties);
  assert.equal(Object.values(seats).reduce((a, b) => a + b, 0), TOTAL_SEATS);
});
