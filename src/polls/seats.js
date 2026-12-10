import { el, replace } from '../dom.js';
import { hemicycleSeats, minimalMajorities } from '../lib/poll-insights.js';
import { pollSeatParties } from '../lib/polls.js';
import { allocateSeats, majorityChance, MAJORITY, seedFrom, simulateSeats, TOTAL_SEATS } from '../lib/seats.js';
import { svgElement } from './controls.js';
import { formatDate, percentage } from './rankings.js';

const SEAT_POSITIONS = hemicycleSeats(TOTAL_SEATS);
const SHOWN_MAJORITIES = 5;

/** A 101-seat hemicycle, filled left to right in the order given. */
function hemicycle(groups, caption, testid) {
  const svg = svgElement('svg', { viewBox: '-1.08 -1.08 2.16 1.16', 'aria-hidden': 'true', focusable: 'false' });
  let seat = 0;
  for (const { id, color, seats } of groups) {
    for (let index = 0; index < seats && seat < SEAT_POSITIONS.length; index++, seat++) {
      const { x, y } = SEAT_POSITIONS[seat];
      svg.append(svgElement('circle', { cx: x.toFixed(4), cy: (-y).toFixed(4), r: 0.052, fill: color, 'data-party': id }));
    }
  }
  for (; seat < SEAT_POSITIONS.length; seat++) {
    const { x, y } = SEAT_POSITIONS[seat];
    svg.append(svgElement('circle', { cx: x.toFixed(4), cy: (-y).toFixed(4), r: 0.052, class: 'polls-hemicycle-empty' }));
  }
  return el('figure', { className: 'polls-hemicycle', 'data-testid': testid }, [
    svg, el('figcaption', {}, caption),
  ]);
}

const simulations = new Map();

function simulationFor(series, wave, parties) {
  const key = `${series}:${wave.id}:${wave.end}`;
  if (!simulations.has(key)) {
    simulations.set(key, simulateSeats(parties, wave.sample.effectiveVoters, { seed: seedFrom(key) }));
  }
  return simulations.get(key);
}

export function chance(value) {
  if (value <= 0) return '0%';
  if (value >= 1) return '100%';
  if (value < 0.01) return '<1%';
  if (value > 0.99) return '>99%';
  return `${Math.round(value * 100)}%`;
}

/**
 * Seats at the selected wave: the modified d'Hondt allocation of the published
 * shares, its 95% range from sampling error, and a majority checker.
 */
export function pollSeatsPanel(data, series, wave, context = null) {
  const parties = pollSeatParties(data, wave);
  const seats = allocateSeats(parties);
  const simulation = simulationFor(series, wave, parties);
  const named = data.parties
    .map((party, index) => ({ ...party, index, share: parties[index].share, seats: seats[party.id], range: simulation.parties[party.id] }))
    .filter(({ other }) => !other)
    .sort((a, b) => b.seats - a.seats || b.share - a.share);
  const seated = named.filter(({ seats: won }) => won > 0);
  // Today's seats are the voting-bloc counts in data/meta.json: the number
  // majority arithmetic uses. Non-affiliated members with no party are their
  // own bucket and never join a party's count.
  const today = context?.votingBloc ?? null;
  const order = new Map(named.map(({ id }, index) => [id, index]));
  const todayGroups = today ? [
    ...Object.entries(today).filter(([id]) => order.has(id))
      .sort(([a], [b]) => order.get(a) - order.get(b))
      .map(([id, count]) => ({ id, seats: count, color: named[order.get(id)].color })),
    { id: 'unaligned', seats: today.unaligned ?? 0, color: context.unalignedColor ?? '#808080' },
  ] : null;
  const majorities = minimalMajorities(named.map(({ id, seats: won }) => ({ id, seats: won })), MAJORITY);
  const nameOf = new Map(named.map((party) => [party.id, party]));
  function majorityList(list, testid) {
    return el('ul', { className: 'polls-majorities', 'data-testid': testid }, list.map(({ members, total }) => {
      const odds = majorityChance(simulation, members.map(({ id }) => nameOf.get(id).index));
      return el('li', {}, [
        el('span', { className: 'polls-majority-parties' }, members.map(({ id }, index) => [
          index ? ' + ' : '',
          el('span', { className: 'polls-swatch', style: `background:${nameOf.get(id).color}`, 'aria-hidden': 'true' }),
          nameOf.get(id).name,
        ])),
        el('strong', {}, [`${total}`]),
        el('span', { className: 'polls-muted' }, [`${chance(odds)} chance of ${MAJORITY}+`]),
      ]);
    }));
  }

  const bar = el('div', { className: 'polls-seat-bar', 'aria-hidden': 'true' }, [
    ...seated.map(({ id, color, seats: won }) => el('span', {
      'data-party': id, style: `width:${won / TOTAL_SEATS * 100}%;background:${color}`,
    })),
    el('span', { className: 'polls-seat-majority', style: `left:${MAJORITY / TOTAL_SEATS * 100}%` }),
  ]);

  const table = el('table', { className: 'polls-seat-table' }, [
    el('caption', {}, [`Projected seats from fieldwork ending ${formatDate(wave.end)}`]),
    el('thead', {}, [el('tr', {}, [
      el('th', { scope: 'col' }, ['Party']),
      el('th', { scope: 'col' }, ['Poll']),
      el('th', { scope: 'col' }, ['Seats']),
      el('th', { scope: 'col' }, ['95% range']),
      el('th', { scope: 'col' }, ['Wins seats']),
      today ? el('th', { scope: 'col' }, ['Today']) : null,
    ])]),
    el('tbody', {}, named.map(({ id, name, color, share, seats: won, range }) => el('tr', { 'data-party': id }, [
      el('th', { scope: 'row' }, [
        el('span', { className: 'polls-swatch', style: `background:${color}`, 'aria-hidden': 'true' }), name,
      ]),
      el('td', {}, [percentage(share * data.scale, data.scale)]),
      el('td', { className: 'polls-seat-count' }, [String(won)]),
      el('td', {}, [range.low === range.high ? String(range.low) : `${range.low}–${range.high}`]),
      el('td', {}, [chance(range.inParliament)]),
      today ? el('td', { className: 'polls-seat-today' }, [String(today[id] ?? 0)]) : null,
    ]))),
    today ? el('tfoot', {}, [el('tr', {}, [
      el('th', { scope: 'row' }, ['Unaligned, with no party']),
      el('td', {}, ['']), el('td', {}, ['–']), el('td', {}, ['']), el('td', {}, ['']),
      el('td', { className: 'polls-seat-today' }, [String(today.unaligned ?? 0)]),
    ])]) : null,
  ]);

  const selected = new Set();
  const result = el('p', { className: 'polls-coalition-result', role: 'status', 'data-testid': 'polls-coalition' });
  function update() {
    const chosen = named.filter(({ id }) => selected.has(id));
    if (!chosen.length) {
      replace(result, 'Choose parties to see whether they would reach 51 seats.');
      return;
    }
    const total = chosen.reduce((sum, { seats: won }) => sum + won, 0);
    const odds = majorityChance(simulation, chosen.map(({ index }) => index));
    replace(result,
      el('strong', {}, [`${total} of ${TOTAL_SEATS} seats`]),
      total >= MAJORITY ? ` · a majority at this poll, ${total - MAJORITY} to spare. ` : ` · ${MAJORITY - total} short of a majority at this poll. `,
      `Chance of ${MAJORITY} or more seats: ${chance(odds)}.`,
    );
  }
  const picker = el('fieldset', { className: 'polls-coalition' }, [
    el('legend', {}, ['Check a majority']),
    ...named.filter(({ range }) => range.inParliament > 0).map(({ id, name, color, seats: won }) => el('label', {}, [
      el('input', {
        type: 'checkbox',
        onchange: (event) => {
          if (event.target.checked) selected.add(id);
          else selected.delete(id);
          update();
        },
      }),
      el('span', { className: 'polls-swatch', style: `background:${color}`, 'aria-hidden': 'true' }),
      `${name} (${won})`,
    ])),
  ]);
  update();

  return el('section', { className: 'polls-card polls-seats', 'aria-labelledby': 'polls-seats-title', 'data-testid': 'polls-seats' }, [
    el('h2', { id: 'polls-seats-title' }, ['Seats at this poll']),
    el('p', { className: 'polls-muted' }, [
      `If the election had been held during fieldwork (${formatDate(wave.start)} – ${formatDate(wave.end)}). `,
      `${MAJORITY} of ${TOTAL_SEATS} seats is a majority.`,
    ]),
    bar,
    el('div', { className: 'polls-hemicycles' }, [
      todayGroups ? hemicycle(todayGroups, [el('strong', {}, ['Today']), ' · seats by voting bloc']
        , 'polls-hemicycle-today') : null,
      hemicycle(seated, [el('strong', {}, ['At this poll']), ` · ${formatDate(wave.end)}`], 'polls-hemicycle-poll'),
    ]),
    el('div', { className: 'polls-table-scroll polls-seat-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Projected seats' }, [table]),
    picker,
    result,
    el('h3', { className: 'polls-group-title' }, [`Every combination that just reaches ${MAJORITY}`]),
    el('p', { className: 'polls-muted' }, ['Each needs all of its parties: drop any one and it falls short. Arithmetic only, not a judgement of who would govern together.']),
    majorityList(majorities.slice(0, SHOWN_MAJORITIES), 'polls-majorities'),
    majorities.length > SHOWN_MAJORITIES ? el('details', { className: 'polls-disclosure' }, [
      el('summary', {}, [`Show ${majorities.length - SHOWN_MAJORITIES} more`]),
      majorityList(majorities.slice(SHOWN_MAJORITIES)),
    ]) : null,

    el('details', { className: 'polls-disclosure' }, [
      el('summary', {}, ['How seats are calculated']),
      el('p', {}, [
        'Parties with at least 5% share the 101 seats by the modified d’Hondt method the Riigikogu Election Act uses for national compensation mandates (divisors 1, 2^0.9, 3^0.9 …). ',
        'The calculation is nationwide only; a party with a strongly regional vote can occasionally end up a seat away from it.',
      ]),
      el('p', {}, [
        `The range and the chances come from ${simulation.draws.toLocaleString('en-GB')} redraws of this poll from its effective sample of ${wave.sample.effectiveVoters.toLocaleString('en-GB')} respondents. `,
        'They measure sampling error only, not how opinion may move before election day. This is not a forecast.',
      ]),
    ]),
  ]);
}
