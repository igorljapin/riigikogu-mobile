/**
 * Poll insights — pure, no DOM, no I/O.
 *
 * Everything the redesigned Polls screens say *about* a poll, rather than the
 * poll itself: margins of error, whether a change is bigger than sampling error,
 * the "key movements" lines, monthly history, a party's term high and low, and
 * the geometry the charts need (hemicycle seats, non-overlapping line labels).
 *
 * Shares are scaled integers exactly as `data/polls.json` stores them; every
 * function takes the snapshot's `scale` so the presentation layer is the only
 * place that rounds.
 */

import { pollValue } from './polls.js';
import { THRESHOLD } from './seats.js';

/** The two-sided 95% critical value. */
export const Z95 = 1.96;
const DAY_MS = 86_400_000;

/**
 * Elections the trend chart marks. Dates are election days; only those inside
 * the visible range are drawn.
 */
export const ELECTIONS = Object.freeze([
  { date: '2019-03-03', label: '2019 Riigikogu election' },
  { date: '2021-10-17', label: '2021 local elections' },
  { date: '2023-03-05', label: '2023 Riigikogu election' },
  { date: '2025-10-19', label: '2025 local elections' },
]);

/** The XV Riigikogu was elected on this day; "this term" starts after it. */
export const TERM_START = '2023-03-05';

export const COMPARISONS = Object.freeze({
  previous: 'Previous result',
  month: 'Four weeks earlier',
  year: 'One year earlier',
});

/**
 * 95% margin of error, in percentage points, for a share `value` (scaled) from
 * an effective sample of `n`.
 */
export function marginOfError(value, scale, n) {
  if (value === null || !(n > 0)) return null;
  const p = Math.min(Math.max(value / scale / 100, 0), 1);
  return Z95 * Math.sqrt(p * (1 - p) / n) * 100;
}

/**
 * 95% margin for the difference between two shares from two samples, treated
 * as independent. Adjacent four-week aggregates share most of their fieldwork,
 * which makes their true difference error *smaller*, so this test is the
 * conservative one: it never marks a change significant that is not.
 */
export function changeMargin(a, b, scale, na, nb) {
  if (a === null || b === null || !(na > 0) || !(nb > 0)) return null;
  const p = a / scale / 100;
  const q = b / scale / 100;
  return Z95 * Math.sqrt(p * (1 - p) / na + q * (1 - q) / nb) * 100;
}

/**
 * 95% margin for the gap between two parties in the same poll. Their shares
 * are negatively correlated, so the variance is (p + q − (p − q)²) / n.
 */
export function leadMargin(a, b, scale, n) {
  if (a === null || b === null || !(n > 0)) return null;
  const p = a / scale / 100;
  const q = b / scale / 100;
  return Z95 * Math.sqrt(Math.max(p + q - (p - q) ** 2, 0) / n) * 100;
}

/** The wave a comparison mode measures against, or null if the history is too short. */
export function comparisonWave(waves, mode) {
  if (waves.length < 2) return null;
  if (mode === 'previous') return waves.at(-2);
  const days = mode === 'year' ? 365 : mode === 'month' ? 28 : null;
  if (days === null) throw new Error(`Unknown comparison: ${mode}`);
  const target = new Date(Date.parse(waves.at(-1).end) - days * DAY_MS).toISOString().slice(0, 10);
  for (let index = waves.length - 2; index >= 0; index--) {
    if (waves[index].end <= target) return waves[index];
  }
  return null;
}

/**
 * The ranked snapshot the Latest ratings card shows: named parties by share,
 * then Other. Each row carries its margin of error and its change against the
 * chosen comparison, with `significant` when that change exceeds the change
 * margin.
 */
export function pollSnapshot(data, series, mode = 'previous') {
  const waves = data.series[series];
  const latest = waves.at(-1);
  const compared = comparisonWave(waves, mode);
  const n = latest.sample.effectiveVoters;
  const named = data.parties.filter((party) => !party.other)
    .map(({ id, name, color }) => ({ id, name, color }));
  named.push({ id: 'other', name: 'Other', color: '#64748b' });
  const rows = named.map((party) => {
    const value = pollValue(data, latest, party.id);
    const prior = compared ? pollValue(data, compared, party.id) : null;
    const change = value === null || prior === null ? null : value - prior;
    const margin = compared ? changeMargin(value, prior, data.scale, n, compared.sample.effectiveVoters) : null;
    return {
      ...party,
      value,
      change,
      moe: marginOfError(value, data.scale, n),
      significant: change !== null && margin !== null && Math.abs(change / data.scale) > margin,
      aboveThreshold: party.id !== 'other' && value !== null && value / data.scale >= THRESHOLD,
    };
  });
  const other = rows.pop();
  rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  rows.push(other);
  return { latest, compared, rows };
}

/**
 * Up to three findings for the "key movements" lines, as data; the view words
 * them. Always in this order: the lead, the biggest change, the party nearest
 * the threshold.
 */
export function pollMovements(data, snapshot) {
  const { latest, compared, rows } = snapshot;
  const named = rows.filter(({ id, value }) => id !== 'other' && value !== null);
  const findings = [];
  if (named.length >= 2) {
    const [leader, second] = named;
    const gap = (leader.value - second.value) / data.scale;
    const margin = leadMargin(leader.value, second.value, data.scale, latest.sample.effectiveVoters);
    findings.push({ kind: 'lead', leader, second, gap, clear: gap > margin });
  }
  if (compared) {
    const moved = named.filter(({ change }) => change !== null)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.id.localeCompare(b.id));
    const significant = moved.filter(({ significant: flag }) => flag);
    if (significant.length) {
      findings.push({ kind: 'move', party: significant[0], change: significant[0].change / data.scale, count: significant.length });
    } else if (moved.length) {
      findings.push({ kind: 'steady', party: moved[0], change: moved[0].change / data.scale });
    }
  }
  const near = named.filter(({ value }) => value / data.scale >= THRESHOLD / 2 && value / data.scale <= THRESHOLD * 2)
    .sort((a, b) => Math.abs(a.value / data.scale - THRESHOLD) - Math.abs(b.value / data.scale - THRESHOLD))[0];
  if (near) {
    const distance = near.value / data.scale - THRESHOLD;
    findings.push({ kind: 'threshold', party: near, distance, clear: Math.abs(distance) > near.moe });
  }
  return findings;
}

/** "2026-11" for a wave, by fieldwork end. */
export const monthOf = (wave) => wave.end.slice(0, 7);

/**
 * One wave per calendar month — the last to end in it — for the latest
 * `months` months that have one, oldest first.
 */
export function pollMonthly(waves, months) {
  const byMonth = new Map();
  for (const wave of waves) byMonth.set(monthOf(wave), wave);
  const list = [...byMonth].map(([month, wave]) => ({ month, wave }));
  return months ? list.slice(-months) : list;
}

/** A party’s highest and lowest share among waves whose fieldwork began after `since`. */
export function termRange(data, waves, id, since = TERM_START) {
  let high = null;
  let low = null;
  for (const wave of waves) {
    if (wave.start <= since) continue;
    const value = pollValue(data, wave, id);
    if (value === null) continue;
    if (!high || value > high.value) high = { value, wave };
    if (!low || value < low.value) low = { value, wave };
  }
  return { high, low };
}

/** Rank (1 = first) of party `id` among the named parties in `wave`; null if unavailable. */
export function pollRank(data, wave, id) {
  const own = pollValue(data, wave, id);
  if (own === null) return null;
  const ahead = data.parties.filter((party) => !party.other && party.id !== id)
    .filter((party) => (pollValue(data, wave, party.id) ?? -1) > own).length;
  return ahead + 1;
}

/**
 * Every set of parties that reaches `majority` and needs each of its members —
 * drop any one and it falls short. Smallest totals first.
 *
 * @param {Array<{id: string, seats: number}>} parties
 */
export function minimalMajorities(parties, majority) {
  const seated = parties.filter(({ seats }) => seats > 0);
  const found = [];
  for (let mask = 1; mask < 1 << seated.length; mask++) {
    const members = seated.filter((_, index) => mask & (1 << index));
    const total = members.reduce((sum, { seats }) => sum + seats, 0);
    if (total < majority) continue;
    if (members.every(({ seats }) => total - seats < majority)) found.push({ members, total });
  }
  return found.sort((a, b) => a.total - b.total || a.members.length - b.members.length ||
    a.members.map(({ id }) => id).join().localeCompare(b.members.map(({ id }) => id).join()));
}

/**
 * Seat centres for a hemicycle of `total` seats in `rows` rows, on a unit
 * half-disc (x in −1…1, y in 0…1, y up), ordered left to right so that
 * consecutive seats form a party's wedge.
 */
export function hemicycleSeats(total, rows = Math.max(1, Math.round(Math.sqrt(total / 4)))) {
  const inner = 0.4;
  const radii = Array.from({ length: rows }, (_, index) =>
    rows === 1 ? 1 : inner + (1 - inner) * index / (rows - 1));
  const sum = radii.reduce((a, b) => a + b, 0);
  const exact = radii.map((radius) => radius / sum * total);
  const counts = exact.map(Math.floor);
  let left = total - counts.reduce((a, b) => a + b, 0);
  exact.map((value, index) => ({ index, rest: value - counts[index] }))
    .sort((a, b) => b.rest - a.rest || b.index - a.index)
    .forEach(({ index }) => { if (left-- > 0) counts[index]++; });
  const seats = [];
  radii.forEach((radius, row) => {
    const count = counts[row];
    for (let index = 0; index < count; index++) {
      const angle = count === 1 ? Math.PI / 2 : Math.PI * (1 - index / (count - 1));
      seats.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), angle, row });
    }
  });
  return seats.sort((a, b) => b.angle - a.angle || a.row - b.row);
}

/**
 * Move label positions apart so that no two are closer than `gap`, keeping
 * them inside [min, max] and as near their targets as possible. Returns the
 * new positions in the input order.
 */
export function spreadLabels(targets, gap, min, max) {
  const order = targets.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value || a.index - b.index);
  const placed = order.map(({ value }) => Math.min(Math.max(value, min), max));
  for (let pass = 0; pass < 50; pass++) {
    let moved = false;
    for (let index = 1; index < placed.length; index++) {
      const overlap = placed[index - 1] + gap - placed[index];
      if (overlap > 1e-9) {
        placed[index - 1] -= overlap / 2;
        placed[index] += overlap / 2;
        moved = true;
      }
    }
    if (placed.length) {
      const below = min - placed[0];
      if (below > 0) for (let index = 0; index < placed.length; index++) placed[index] += below;
      const above = placed.at(-1) - max;
      if (above > 0) for (let index = 0; index < placed.length; index++) placed[index] -= above;
    }
    if (!moved) break;
  }
  const result = new Array(targets.length);
  order.forEach(({ index }, position) => { result[index] = placed[position]; });
  return result;
}
