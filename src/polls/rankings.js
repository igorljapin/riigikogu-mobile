import { el, replace } from '../dom.js';
import { marginOfError, pollMovements, pollSnapshot } from '../lib/poll-insights.js';
import { pollHistory, pollValue, SOURCE_URL } from '../lib/polls.js';
import { segmented, sparkline } from './controls.js';

const longDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
export const formatDate = (value) => longDate.format(new Date(value));
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "9 Nov – 6 Dec 2026", with the year only once when both dates share it. */
export function formatRange(start, end) {
  const first = start.slice(0, 4) === end.slice(0, 4) ? dayMonth.format(new Date(start)) : formatDate(start);
  return `${first} – ${formatDate(end)}`;
}
export function percentage(value, scale, digits = 1) {
  if (value === null) return 'Unavailable';
  const power = 10 ** digits;
  return `${(Math.round(value * power / scale) / power).toFixed(digits)}%`;
}

export function changeLabel(change, scale) {
  if (change === null) return 'Unavailable';
  const magnitude = (Math.round(Math.abs(change) * 10 / scale) / 10).toFixed(1);
  const sign = Number(magnitude) === 0 ? '' : change > 0 ? '+' : '−';
  return `${sign}${magnitude} pp`;
}

/** Percentage points from an unscaled number: "+1.2 pp", "−0.4 pp". */
export function points(value, { signed = true } = {}) {
  const magnitude = (Math.round(Math.abs(value) * 10) / 10).toFixed(1);
  const sign = !signed || Number(magnitude) === 0 ? '' : value > 0 ? '+' : '−';
  return `${sign}${magnitude} pp`;
}

const COMPARE_OPTIONS = [['previous', 'Previous'], ['month', '4 weeks'], ['year', '1 year']];

function movementText(finding, compared) {
  const since = compared ? formatDate(compared.end) : '';
  switch (finding.kind) {
    case 'lead':
      return finding.clear
        ? `${finding.leader.name} leads ${finding.second.name} by ${points(finding.gap, { signed: false })}, a lead larger than the margin of error.`
        : `${finding.leader.name} leads ${finding.second.name} by ${points(finding.gap, { signed: false })}, within the margin of error: the order is not certain.`;
    case 'move':
      return `Biggest move: ${finding.party.name} ${points(finding.change)} since ${since}, larger than sampling error` +
        (finding.count > 1 ? ` (${finding.count} parties moved beyond it).` : '.');
    case 'steady':
      return `No party moved beyond sampling error since ${since}. The largest change is ${finding.party.name} ${points(finding.change)}.`;
    case 'threshold': {
      const side = finding.distance >= 0 ? 'above' : 'below';
      return `${finding.party.name} is ${points(Math.abs(finding.distance), { signed: false })} ${side} the 5% threshold` +
        (finding.clear ? '.' : `, inside its ±${finding.party.moe.toFixed(1)} pp margin of error.`);
    }
    default:
      return '';
  }
}

function rankingRow(data, waves, row, maximum, onParty) {
  const { id, name, value, change, color, moe, significant } = row;
  const history = pollHistory(waves, 12).map((wave) => pollValue(data, wave, id));
  const scaled = (amount) => `${Math.max(0, Math.min(100, amount / maximum * 100))}%`;
  const share = value === null ? null : value / data.scale;
  const label = changeLabel(change, data.scale);
  return el('li', { 'data-party': id }, [
    id === 'other' || !onParty
      ? el('span', { className: 'polls-party-name' }, [name])
      : el('button', {
        type: 'button', className: 'polls-party-name polls-party-link',
        'aria-label': `${name}: party details`, onclick: () => onParty(id),
      }, [name]),
    el('strong', { className: 'polls-value' }, [percentage(value, data.scale)]),
    el('span', {
      className: `polls-change${significant ? ' polls-change-significant' : ''}`,
      'aria-label': `Change ${label}${change === null ? '' : significant ? ', larger than sampling error' : ', within sampling error'}`,
    }, [label]),
    sparkline(history.map((point) => point === null ? null : point / data.scale), color,
      { threshold: id === 'other' ? null : 5 }),
    el('div', { className: 'polls-bar', 'aria-hidden': 'true', hidden: value === null }, [
      el('span', { style: `width:${scaled(share ?? 0)};background:${color}` }),
      moe === null ? null : el('i', {
        className: 'polls-moe-range',
        style: `left:${scaled(share - moe)};width:calc(${scaled(share + moe)} - ${scaled(share - moe)})`,
      }),
      id === 'other' ? null : el('i', { className: 'polls-threshold-tick', style: `left:${scaled(5)}` }),
    ]),
    el('span', { className: 'polls-moe', title: '95% margin of error' }, [moe === null ? '' : `±${moe.toFixed(1)} pp`]),
  ]);
}

export function pollRankingsPanel(data, series, { onParty } = {}) {
  const waves = data.series[series];
  const wave = waves.at(-1);
  let mode = 'previous';
  const movements = el('ul', { className: 'polls-movements', 'data-testid': 'polls-movements', 'aria-label': 'Key movements' });
  const lists = el('div', { className: 'polls-ranking-groups', 'data-testid': 'polls-rankings' });
  const note = el('p', { className: 'polls-muted' });

  function render() {
    const snapshot = pollSnapshot(data, series, mode);
    const maximum = Math.max(1, ...snapshot.rows.map(({ value, moe }) => value === null ? 0 : value / data.scale + (moe ?? 0)));
    replace(movements, pollMovements(data, snapshot).map((finding) =>
      el('li', { 'data-kind': finding.kind }, [movementText(finding, snapshot.compared)])));
    const row = (entry) => rankingRow(data, waves, entry, maximum, onParty);
    const above = snapshot.rows.filter(({ aboveThreshold }) => aboveThreshold);
    const below = snapshot.rows.filter(({ aboveThreshold }) => !aboveThreshold);
    replace(lists,
      el('ul', { className: 'polls-rankings', 'aria-label': 'Parties at or above the 5% threshold' }, above.map(row)),
      below.length ? el('h3', { className: 'polls-group-title' }, ['Below the 5% threshold']) : null,
      below.length ? el('ul', { className: 'polls-rankings polls-rankings-below', 'aria-label': 'Below the 5% threshold' }, below.map(row)) : null,
    );
    replace(note, snapshot.compared
      ? `Changes since ${formatDate(snapshot.compared.end)} in percentage points (pp). Dark changes are larger than sampling error; grey ones are within it. `
      : 'No earlier result is available for this comparison. ',
    'The shaded whisker on each bar is the 95% margin of error; the tick marks the 5% threshold. Lines show the last 12 months.');
  }
  render();

  const n = wave.sample.effectiveVoters;
  const largest = Math.max(...data.parties.filter(({ other }) => !other)
    .map(({ id }) => marginOfError(wave.values[id], data.scale, n) ?? 0));
  return el('section', { className: 'polls-card', 'aria-labelledby': 'polls-latest' }, [
    el('h2', { id: 'polls-latest' }, ['Latest ratings']),
    el('dl', { className: 'polls-summary', 'data-testid': 'polls-summary' }, [
      el('div', {}, [el('dt', {}, ['Fieldwork']), el('dd', { className: 'polls-fieldwork' }, [
        el('time', { dateTime: wave.start }, [formatRange(wave.start, wave.end).split(' – ')[0]]), ' – ',
        el('time', { dateTime: wave.end }, [formatDate(wave.end)]),
      ])]),
      el('div', {}, [el('dt', {}, ['Sample']), el('dd', {}, [
        `${wave.sample.total.toLocaleString('en-GB')} asked`,
      ])]),
      el('div', {}, [el('dt', {}, ['Largest margin of error']), el('dd', {}, [`±${largest.toFixed(1)} pp`])]),
    ]),
    el('p', { className: 'polls-muted' }, [
      'Norstat Eesti for the Institute for the Study of Societal Issues (Ühiskonnauuringute Instituut). ',
      el('a', { href: SOURCE_URL }, ['Reitingud.ee']),
      '. ',
      wave.published ? `Published ${formatDate(wave.published)}` :
        `Source snapshot retrieved ${formatDate(data.source.retrievedAt)}`,
    ]),
    movements,
    segmented({
      label: 'Compare with', options: COMPARE_OPTIONS, value: mode, testid: 'polls-compare',
      className: 'polls-compare',
      onChange: (value) => { mode = value; render(); },
    }),
    lists,
    note,
    el('details', { className: 'polls-disclosure' }, [
      el('summary', {}, ['What’s included in Other']),
      el('ul', { className: 'polls-parts' },
        data.parties.filter((party) => party.other).map(({ id, name }) => el('li', {}, [
          el('span', {}, [name]),
          el('strong', {}, [percentage(pollValue(data, wave, id), data.scale)]),
        ]))),
    ]),
  ]);
}

export function pollMethodology(wave) {
  const formatCount = (value) => value === null ? 'Unavailable' : value.toLocaleString('en-GB');
  return el('details', { className: 'polls-card polls-disclosure', 'data-testid': 'polls-methodology' }, [
    el('summary', {}, ['Methodology']),
    el('p', {}, ['Support percentages are calculated among respondents who expressed a party preference.']),
    el('dl', { className: 'polls-sample' }, [
      el('dt', {}, ['Total respondents']),
      el('dd', {}, [formatCount(wave.sample.total)]),
      el('dt', {}, ['Respondents with a party preference']),
      el('dd', {}, [formatCount(wave.sample.voters)]),
    ]),
    el('p', {}, ['Adjacent four-week aggregates share most of their fieldwork. Small movements can reflect sampling variation.']),
  ]);
}
