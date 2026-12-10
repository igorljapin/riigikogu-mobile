/**
 * Poll-based Riigikogu seat projection. Pure functions: no DOM, no I/O.
 *
 * Two answers to "what would this poll mean in seats?":
 *
 * 1. `allocateSeats` — the exact compensation-stage rule of the Riigikogu
 *    Election Act: parties at or above 5% of the national vote share 101
 *    seats by the modified d'Hondt method, whose divisors are
 *    1, 2^0.9, 3^0.9, … The exponent below 1 gives larger parties a slight
 *    advantage over plain d'Hondt.
 *
 *    It is applied nationwide only. The real count first awards personal and
 *    district mandates, but the national compensation stage settles every
 *    party's total in practice; the one way it can differ is a party whose
 *    district mandates already exceed its national entitlement, which needs a
 *    strongly regional vote that a national poll cannot see.
 *
 * 2. `simulateSeats` — how much of that answer is sampling noise. It redraws
 *    the poll many times from its own effective sample (a Dirichlet draw is the
 *    posterior of a multinomial share) and allocates seats for each draw. It
 *    measures polling error only: not opinion moving before election day, not
 *    differences between pollsters, not turnout.
 *
 * Everything is deterministic. The simulation takes a seed, so a wave always
 * produces the same ranges on every device and in every test run.
 */

export const TOTAL_SEATS = 101;
export const MAJORITY = 51;
export const THRESHOLD = 5;
export const DIVISOR_EXPONENT = 0.9;
export const DEFAULT_DRAWS = 2000;

/**
 * Seats for one set of national vote shares.
 *
 * @param {Array<{id: string, share: number, eligible?: boolean}>} parties
 *   `share` is a percentage of the national vote, 0–100. `eligible: false`
 *   keeps a category out of the allocation whatever its size (a source's
 *   "other party" bucket or independent candidates are not party lists).
 * @param {{seats?: number, threshold?: number, exponent?: number}} [options]
 * @returns {Record<string, number>} seats per party id, every id present
 */
export function allocateSeats(parties, { seats = TOTAL_SEATS, threshold = THRESHOLD, exponent = DIVISOR_EXPONENT } = {}) {
  const result = Object.fromEntries(parties.map(({ id }) => [id, 0]));
  const contenders = parties
    .filter(({ share, eligible = true }) => eligible && share >= threshold && share > 0)
    // Ties are decided by the larger vote, then by id. The Act settles an exact
    // tie by lot; a projection needs the same answer every time instead.
    .sort((a, b) => b.share - a.share || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (!contenders.length) return result;
  const divisor = (won) => (won + 1) ** exponent;
  for (let seat = 0; seat < seats; seat += 1) {
    let best = contenders[0];
    let bestQuotient = best.share / divisor(result[best.id]);
    for (let index = 1; index < contenders.length; index += 1) {
      const party = contenders[index];
      const quotient = party.share / divisor(result[party.id]);
      if (quotient > bestQuotient) {
        best = party;
        bestQuotient = quotient;
      }
    }
    result[best.id] += 1;
  }
  return result;
}

/** A small, fast, seedable PRNG (mulberry32). Returns floats in [0, 1). */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit seed from a string, so each poll wave has its own. */
export function seedFrom(text) {
  let hash = 2166136261;
  for (const character of String(text)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normal(random) {
  let u = 0;
  while (u === 0) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** Gamma(shape, 1) by Marsaglia–Tsang, boosted for shapes below one. */
function gamma(shape, random) {
  if (shape <= 0) return 0;
  if (shape < 1) {
    let u = 0;
    while (u === 0) u = random();
    return gamma(shape + 1, random) * u ** (1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x;
    let v;
    do {
      x = normal(random);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = random();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function percentile(sorted, fraction) {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round(fraction * (sorted.length - 1))));
  return sorted[index];
}

/**
 * Seat ranges from sampling error.
 *
 * @param {Array<{id: string, share: number, eligible?: boolean}>} parties
 *   every category of the poll, so the redrawn shares still sum to 100
 * @param {number} sampleSize the poll's effective number of respondents with a
 *   party preference
 * @param {{draws?: number, seed?: number}} [options]
 * @returns {{
 *   draws: number,
 *   samples: Int16Array[],
 *   parties: Record<string, {median: number, low: number, high: number, inParliament: number}>,
 * }}
 *   `low`/`high` bound the central 95% of draws; `inParliament` is the share
 *   of draws in which the party wins at least one seat. `samples` holds every
 *   draw's seats, in the order of `parties`, for coalition questions.
 */
export function simulateSeats(parties, sampleSize, { draws = DEFAULT_DRAWS, seed = 1 } = {}) {
  if (!(sampleSize > 0)) throw new Error('simulateSeats needs a positive sample size');
  const random = seededRandom(seed);
  const total = parties.reduce((sum, { share }) => sum + Math.max(0, share), 0) || 1;
  const shapes = parties.map(({ share }) => Math.max(0, share) / total * sampleSize);
  const eligible = parties.map(({ share, eligible = true }) => eligible && share > 0);
  // Ties among redrawn real-valued shares are vanishingly rare; the order
  // below only has to be fixed, so it is the order of `parties`.
  const divisors = Float64Array.from({ length: TOTAL_SEATS + 1 }, (_, won) => (won + 1) ** DIVISOR_EXPONENT);
  const values = new Float64Array(parties.length);
  const samples = [];
  for (let draw = 0; draw < draws; draw += 1) {
    let sum = 0;
    for (let index = 0; index < shapes.length; index += 1) {
      values[index] = gamma(shapes[index], random);
      sum += values[index];
    }
    const seats = new Int16Array(parties.length);
    const cut = THRESHOLD / 100 * sum;
    const live = [];
    for (let index = 0; index < values.length; index += 1) {
      if (eligible[index] && values[index] >= cut && values[index] > 0) live.push(index);
    }
    if (live.length) {
      for (let seat = 0; seat < TOTAL_SEATS; seat += 1) {
        let best = live[0];
        let bestQuotient = values[best] / divisors[seats[best]];
        for (let k = 1; k < live.length; k += 1) {
          const index = live[k];
          const quotient = values[index] / divisors[seats[index]];
          if (quotient > bestQuotient) {
            best = index;
            bestQuotient = quotient;
          }
        }
        seats[best] += 1;
      }
    }
    samples.push(seats);
  }
  const summary = {};
  parties.forEach(({ id }, index) => {
    const column = samples.map((row) => row[index]).sort((a, b) => a - b);
    summary[id] = {
      median: percentile(column, 0.5),
      low: percentile(column, 0.025),
      high: percentile(column, 0.975),
      inParliament: column.filter((value) => value > 0).length / draws,
    };
  });
  return { draws, samples, parties: summary };
}

/**
 * The share of simulated draws in which the chosen parties together hold at
 * least `majority` seats.
 *
 * @param {{samples: Int16Array[]}} simulation from `simulateSeats`
 * @param {number[]} indexes positions of the chosen parties in the list given
 *   to `simulateSeats`
 */
export function majorityChance(simulation, indexes, majority = MAJORITY) {
  if (!indexes.length || !simulation.samples.length) return 0;
  let hits = 0;
  for (const row of simulation.samples) {
    let seats = 0;
    for (const index of indexes) seats += row[index];
    if (seats >= majority) hits += 1;
  }
  return hits / simulation.samples.length;
}
