import { el, replace } from '../dom.js';
import { pollMonthly } from '../lib/poll-insights.js';
import { pollValue } from '../lib/polls.js';
import { segmented } from './controls.js';
import { formatDate, points } from './rankings.js';

const MONTHS = 24;
const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const monthLong = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const RISE = '#2563eb';
const FALL = '#ea580c';

/**
 * Every party, month by month, for two years — from each month's last
 * four-week aggregate. Share or monthly change; a click pins a cell's reading.
 */
export function pollHeatmapPanel(data) {
  const monthly = pollMonthly(data.series.fourWeek, MONTHS + 1);
  const shown = monthly.slice(-MONTHS);
  const latest = data.series.fourWeek.at(-1);
  const rows = data.parties.filter((party) => !party.other)
    .map(({ id, name, color }) => ({ id, name, color }))
    .sort((a, b) => (pollValue(data, latest, b.id) ?? -1) - (pollValue(data, latest, a.id) ?? -1));
  rows.push({ id: 'other', name: 'Other', color: '#64748b' });

  const cells = rows.map((row) => shown.map(({ month, wave }) => {
    const index = monthly.findIndex((entry) => entry.month === month);
    const before = index > 0 ? monthly[index - 1] : null;
    const value = pollValue(data, wave, row.id);
    const prior = before ? pollValue(data, before.wave, row.id) : null;
    return {
      row, month, wave, before,
      share: value === null ? null : value / data.scale,
      change: value === null || prior === null ? null : (value - prior) / data.scale,
    };
  }));
  const maximum = Math.max(1, ...cells.flat().map(({ share }) => share ?? 0));

  let mode = 'share';
  let pinned = null;
  const readout = el('output', { className: 'polls-heatmap-readout', 'data-testid': 'polls-heatmap-readout' });
  const table = el('table', { className: 'polls-heatmap-table' });

  const describe = (cell) => {
    const date = Date.parse(`${cell.month}-01`);
    const share = cell.share === null ? 'unavailable' : `${cell.share.toFixed(1)}%`;
    const change = cell.change === null ? 'no earlier month' :
      `${points(cell.change)} from ${monthLong.format(Date.parse(`${cell.before.month}-01`))}`;
    return { title: `${cell.row.name}, ${monthLong.format(date)}`, share, change, fieldwork: `fieldwork to ${formatDate(cell.wave.end)}` };
  };
  function show(cell, isPinned) {
    if (!cell) {
      replace(readout, 'Point at or select a cell to read it. Select it again to unpin.');
      return;
    }
    const { title, share, change, fieldwork } = describe(cell);
    replace(readout, el('strong', {}, [title]), `: ${share}, ${change} (${fieldwork})`, isPinned ? ' · pinned' : '');
  }
  function fill(cell) {
    if (mode === 'share') {
      if (cell.share === null) return '';
      const strength = Math.round(8 + 52 * cell.share / maximum);
      return `background:color-mix(in srgb, ${cell.row.color} ${strength}%, var(--card))`;
    }
    if (cell.change === null) return '';
    const strength = Math.round(Math.min(1, Math.abs(cell.change) / 3) * 55 + (cell.change ? 5 : 0));
    return `background:color-mix(in srgb, ${cell.change >= 0 ? RISE : FALL} ${strength}%, var(--card))`;
  }
  const text = (cell) => mode === 'share'
    ? cell.share === null ? '–' : cell.share.toFixed(1)
    : cell.change === null ? '–' : points(cell.change).replace(' pp', '');

  function render() {
    replace(table,
      el('caption', {}, [mode === 'share'
        ? 'Support by month (%), from each month’s last four-week aggregate'
        : 'Change from the previous month (percentage points)']),
      el('thead', {}, [el('tr', {}, [
        el('th', { scope: 'col' }, ['Party']),
        ...shown.map(({ month }, index) => {
          const date = Date.parse(`${month}-01`);
          const year = index === 0 || month.endsWith('-01') ? ` ${month.slice(2, 4)}` : '';
          return el('th', { scope: 'col', title: monthLong.format(date) }, [`${monthShort.format(date)}${year}`]);
        }),
      ])]),
      el('tbody', {}, cells.map((row) => el('tr', { 'data-party': row[0].row.id }, [
        el('th', { scope: 'row' }, [
          el('span', { className: 'polls-swatch', style: `background:${row[0].row.color}`, 'aria-hidden': 'true' }), row[0].row.name,
        ]),
        ...row.map((cell) => {
          const isPinned = pinned === cell;
          const { title, share, change } = describe(cell);
          return el('td', { style: fill(cell) }, [el('button', {
            type: 'button', className: isPinned ? 'is-pinned' : '',
            'aria-pressed': String(isPinned),
            'aria-label': `${title}: ${share}, ${change}`,
            'data-month': cell.month,
            onclick: () => {
              pinned = pinned === cell ? null : cell;
              render();
            },
            onpointerenter: () => { if (!pinned) show(cell, false); },
            onfocus: () => { if (!pinned) show(cell, false); },
          }, [text(cell)])]);
        }),
      ]))),
    );
    show(pinned, Boolean(pinned));
  }
  table.addEventListener('pointerleave', () => { if (!pinned) show(null); });
  render();

  return el('section', { className: 'polls-card polls-heatmap', 'aria-labelledby': 'polls-heatmap-title', 'data-testid': 'polls-heatmap' }, [
    el('h2', { id: 'polls-heatmap-title' }, ['History by month']),
    el('div', { className: 'polls-chart-controls' }, [segmented({
      label: 'Show', testid: 'polls-heatmap-mode', value: mode,
      options: [['share', 'Share'], ['change', 'Monthly change']],
      onChange: (value) => { mode = value; render(); },
    })]),
    el('div', { className: 'polls-table-scroll polls-heatmap-scroll', tabIndex: 0, role: 'region', 'aria-label': 'History by month' }, [table]),
    readout,
    el('p', { className: 'polls-muted' }, [
      'Monthly change compares one month’s last four-week aggregate with the previous month’s. Blue is a rise, orange a fall. For the larger parties a monthly change under about 2 pp is usually within sampling error.',
    ]),
  ]);
}
