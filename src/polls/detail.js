import { el, replace } from '../dom.js';
import { marginOfError, monthOf, pollMonthly, pollRank, termRange } from '../lib/poll-insights.js';
import { pollCalendarTicks, pollGap, pollHistory, pollValue } from '../lib/polls.js';
import { THRESHOLD } from '../lib/seats.js';
import { svgElement } from './controls.js';
import { formatDate, percentage } from './rankings.js';

const monthName = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const ordinal = (rank) => {
  const tens = rank % 100;
  if (tens >= 11 && tens <= 13) return `${rank}th`;
  return `${rank}${{ 1: 'st', 2: 'nd', 3: 'rd' }[rank % 10] ?? 'th'}`;
};

/**
 * One party over the last twelve months: every weekly poll as a dot, the
 * four-week aggregate as a line, and that aggregate's 95% margin as a band.
 */
function detailChart(data, party) {
  const width = 400;
  const height = 190;
  const plot = { left: 36, right: 392, top: 14, bottom: 160 };
  const aggregate = pollHistory(data.series.fourWeek, 12);
  if (aggregate.length < 2) return el('p', { className: 'polls-muted' }, ['Not enough history to draw this chart.']);
  const firstEnd = aggregate[0].end;
  const weekly = data.series.weekly.filter((wave) => wave.end >= firstEnd);
  const first = Date.parse(firstEnd);
  const last = Date.parse(aggregate.at(-1).end);
  const x = (time) => plot.left + (time - first) / Math.max(last - first, 1) * (plot.right - plot.left);
  const share = (wave) => {
    const value = pollValue(data, wave, party.id);
    return value === null ? null : value / data.scale;
  };
  const band = aggregate.map((wave) => {
    const value = share(wave);
    const moe = marginOfError(pollValue(data, wave, party.id), data.scale, wave.sample.effectiveVoters);
    return value === null ? null : { time: Date.parse(wave.end), value, low: Math.max(0, value - moe), high: value + moe };
  });
  const dots = weekly.map((wave) => ({ time: Date.parse(wave.end), value: share(wave) })).filter(({ value }) => value !== null);
  const peak = Math.max(THRESHOLD, ...band.filter(Boolean).map(({ high }) => high), ...dots.map(({ value }) => value));
  const top = Math.ceil(peak / 5) * 5;
  const y = (value) => plot.bottom - value / top * (plot.bottom - plot.top);

  const svg = svgElement('svg', { viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true', focusable: 'false' });
  const frame = el('div', { className: 'polls-chart polls-detail-chart', 'data-testid': 'polls-detail-chart' }, [svg]);
  const label = (text, left, topValue, placement) => frame.append(el('span', {
    className: `polls-axis ${placement}`, style: `left:${left / width * 100}%;top:${topValue / height * 100}%`,
  }, [text]));
  for (const value of [0, top / 2, top]) {
    svg.append(svgElement('line', { x1: plot.left, x2: plot.right, y1: y(value), y2: y(value), class: 'polls-gridline', 'vector-effect': 'non-scaling-stroke' }));
    label(`${value}%`, plot.left - 6, y(value), 'polls-axis-right');
  }
  pollCalendarTicks(first, last).forEach((tick, index) => {
    svg.append(svgElement('line', { x1: x(tick), x2: x(tick), y1: plot.top, y2: plot.bottom, class: 'polls-gridline polls-detail-gridline', 'vector-effect': 'non-scaling-stroke' }));
    if (index % 2 === 0) label(monthYear.format(tick), x(tick), 175, '');
  });
  if (THRESHOLD < top) {
    svg.append(svgElement('line', { x1: plot.left, x2: plot.right, y1: y(THRESHOLD), y2: y(THRESHOLD), class: 'polls-threshold-line', 'vector-effect': 'non-scaling-stroke' }));
  }

  // The band and the line break wherever the aggregate has a gap.
  const runs = [];
  band.forEach((point, index) => {
    if (!point) return;
    const joins = index > 0 && band[index - 1] && !pollGap(aggregate[index - 1], aggregate[index]);
    if (!joins) runs.push([]);
    runs.at(-1).push(point);
  });
  for (const run of runs) {
    const upper = run.map(({ time, high }) => `${x(time).toFixed(1)},${y(high).toFixed(1)}`);
    const lower = [...run].reverse().map(({ time, low }) => `${x(time).toFixed(1)},${y(low).toFixed(1)}`);
    svg.append(svgElement('polygon', { points: [...upper, ...lower].join(' '), fill: party.color, class: 'polls-detail-band' }));
  }
  for (const { time, value } of dots) {
    svg.append(svgElement('circle', { cx: x(time), cy: y(value), r: 2.4, fill: party.color, class: 'polls-detail-dot' }));
  }
  for (const run of runs) {
    svg.append(svgElement('path', {
      d: run.map(({ time, value }, index) => `${index ? 'L' : 'M'}${x(time).toFixed(1)} ${y(value).toFixed(1)}`).join(' '),
      fill: 'none', stroke: party.color, class: 'polls-series-line', 'vector-effect': 'non-scaling-stroke',
      'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    }));
  }
  return frame;
}

export function pollPartyDetail(data) {
  const latest = data.series.fourWeek.at(-1);
  const parties = data.parties.filter((party) => !party.other)
    .sort((a, b) => (pollValue(data, latest, b.id) ?? -1) - (pollValue(data, latest, a.id) ?? -1));
  let current = parties[0]?.id;
  const body = el('div', { className: 'polls-detail-body' });
  const heading = el('h2', { id: 'polls-detail-title', tabIndex: -1 }, ['Party in detail']);
  const picker = el('select', {
    id: 'polls-detail-party', 'data-testid': 'polls-detail-party',
    onchange: (event) => { current = event.target.value; render(); },
  }, parties.map(({ id, name }) => el('option', { value: id }, [name])));

  function render() {
    const party = parties.find(({ id }) => id === current);
    picker.value = party.id;
    const value = pollValue(data, latest, party.id);
    const moe = marginOfError(value, data.scale, latest.sample.effectiveVoters);
    const { high, low } = termRange(data, data.series.fourWeek, party.id);
    const months = pollMonthly(data.series.fourWeek, 12);
    const rank = pollRank(data, latest, party.id);
    const stat = (term, detail, extra) => el('div', {}, [el('dt', {}, [term]), el('dd', {}, [detail]), extra ? el('dd', { className: 'polls-muted' }, [extra]) : null]);
    replace(body,
      el('p', { className: 'polls-detail-now' }, [
        el('span', { className: 'polls-swatch', style: `background:${party.color}`, 'aria-hidden': 'true' }),
        el('strong', {}, [percentage(value, data.scale)]),
        ` ±${moe.toFixed(1)} pp · ${ordinal(rank)} of ${parties.length} · four-week aggregate to ${formatDate(latest.end)}`,
      ]),
      detailChart(data, party),
      el('p', { className: 'polls-muted' }, [
        'Last 12 months. Line: four-week aggregate. Band: its 95% margin of error. Dots: single weekly polls, which scatter more because each has about a quarter of the sample. Dashed line: the 5% threshold.',
      ]),
      el('dl', { className: 'polls-detail-stats', 'data-testid': 'polls-detail-stats' }, [
        stat('High this term', high ? percentage(high.value, data.scale) : 'Unavailable', high ? `to ${formatDate(high.wave.end)}` : null),
        stat('Low this term', low ? percentage(low.value, data.scale) : 'Unavailable', low ? `to ${formatDate(low.wave.end)}` : null),
        stat('Now', percentage(value, data.scale), `${ordinal(rank)} place`),
      ]),
      el('h3', { className: 'polls-group-title' }, ['Rank by month']),
      el('ol', { className: 'polls-rank-strip', 'data-testid': 'polls-rank-strip' }, months.map(({ month, wave }) => {
        const place = pollRank(data, wave, party.id);
        const date = Date.parse(`${month}-01`);
        return el('li', {
          'aria-label': `${monthYear.format(date)}: ${place === null ? 'unavailable' : ordinal(place)}`,
          className: place === 1 ? 'is-first' : '',
          'data-month': monthOf(wave),
        }, [el('strong', {}, [place === null ? '–' : String(place)]), el('span', {}, [monthName.format(date)])]);
      })),
      el('p', { className: 'polls-muted' }, ['“This term” counts four-week aggregates whose fieldwork began after the 5 March 2023 election. Ranks are among the named parties, from each month’s last four-week aggregate.']),
    );
  }
  render();

  const element = el('section', { className: 'polls-card polls-detail', 'aria-labelledby': 'polls-detail-title', 'data-testid': 'polls-party-detail' }, [
    heading,
    el('div', { className: 'polls-chart-controls' }, [el('label', { htmlFor: picker.id }, ['Party']), picker]),
    body,
  ]);
  return {
    element,
    show(id) {
      if (!parties.some((party) => party.id === id)) return;
      current = id;
      render();
      element.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      heading.focus({ preventScroll: true });
    },
  };
}
