import { el } from '../dom.js';
import { pollSnapshot } from '../lib/poll-insights.js';
import { pollSeatParties, pollValue } from '../lib/polls.js';
import { allocateSeats, MAJORITY, TOTAL_SEATS } from '../lib/seats.js';
import { formatDate, formatRange, percentage, points } from './rankings.js';

/**
 * Four headline figures: the leader, the biggest mover over four weeks, the
 * governing parties' combined support, and the fieldwork. The governing
 * parties are read from `data/alignment.json`'s blocs, never from memory.
 */
export function pollHeadline(data, series, context) {
  const waves = data.series[series];
  const wave = waves.at(-1);
  const now = pollSnapshot(data, series, 'previous').rows.filter(({ id, value }) => id !== 'other' && value !== null);
  let movers = pollSnapshot(data, series, 'month');
  if (!movers.compared) movers = pollSnapshot(data, series, 'previous');
  const mover = movers.rows.filter(({ id, change }) => id !== 'other' && change !== null)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];

  const card = (label, value, detail, testid) => el('div', { className: 'polls-kpi', 'data-kpi': testid }, [
    el('span', { className: 'polls-kpi-label' }, [label]),
    el('strong', { className: 'polls-kpi-value' }, value),
    el('span', { className: 'polls-kpi-detail' }, [detail]),
  ]);
  const [leader, second] = now;
  const cards = [
    card('Leader', [leader.name, ' ', el('span', {}, [percentage(leader.value, data.scale)])],
      second ? `${points((leader.value - second.value) / data.scale, { signed: false })} ahead of ${second.name}` : '', 'leader'),
  ];
  if (mover) {
    cards.push(card('Biggest mover', [mover.name, ' ', el('span', {}, [points(mover.change / data.scale)])],
      `since ${formatDate(movers.compared.end)} · ${mover.significant ? 'larger than' : 'within'} sampling error`, 'mover'));
  }
  const governing = data.parties.filter(({ id }) => context?.blocs?.[id] === 'coalition');
  if (governing.length) {
    const total = governing.reduce((sum, { id }) => sum + (pollValue(data, wave, id) ?? 0), 0);
    const seats = allocateSeats(pollSeatParties(data, wave));
    const won = governing.reduce((sum, { id }) => sum + (seats[id] ?? 0), 0);
    cards.push(card('Governing parties', [percentage(total, data.scale)],
      `${governing.map(({ name }) => name).join(' + ')} · ${won} of ${TOTAL_SEATS} seats at this poll (${MAJORITY} needed)`, 'governing'));
  }
  cards.push(card('Fieldwork', [formatRange(wave.start, wave.end)],
    `${wave.sample.total.toLocaleString('en-GB')} asked, ${wave.sample.voters.toLocaleString('en-GB')} with a party preference`, 'fieldwork'));
  return el('section', { className: 'polls-headline', 'aria-label': 'Headline figures', 'data-testid': 'polls-headline' }, cards);
}
