import { el, replace } from '../dom.js';
import { isPollOverdue, pollRankings, SERIES } from '../lib/polls.js';
import { loadPolls } from '../polls-data.js';
import { segmented } from './controls.js';
import { pollPartyDetail } from './detail.js';
import { pollHeadline } from './headline.js';
import { pollHeatmapPanel } from './heatmap.js';
import { pollMethodology, pollRankingsPanel } from './rankings.js';
import { pollSeatsPanel } from './seats.js';
import { pollTrendsPanel } from './trends.js';

const SERIES_SHORT = { fourWeek: 'Four-week', weekly: 'Weekly' };

/**
 * What the Polls screens need from the parliament data: today's voting-bloc
 * seats and which parties govern. Read from `data/meta.json` and
 * `data/alignment.json` through the app's loader — never typed in here.
 */
export function pollContext(data) {
  if (!data?.meta || !data?.alignment) return null;
  return {
    votingBloc: data.meta.votingBloc,
    blocs: data.alignment.blocs,
    unalignedColor: data.parties?.find(({ id }) => id === 'independent')?.color ?? '#808080',
  };
}

function notice(text, warning = false) {
  return el('p', {
    className: `polls-notice${warning ? ' polls-warning' : ''}`,
    role: 'status', 'data-testid': 'polls-status',
  }, [text]);
}

/**
 * The shared Polls screen. `layout` receives the panels by name and returns
 * the surface's arrangement; it may leave out the ones it does not show
 * (mobile shows no headline row and no heatmap).
 */
export function pollScreen(layout, context = null) {
  const content = el('div', { className: 'polls-content', 'data-testid': 'polls-content' });

  async function refresh() {
    replace(content, notice('Loading polling data…'));
    try {
      const { data, cached, offline } = await loadPolls();
      if (!data) {
        replace(content, offline ? notice('You’re offline. Connect to load polling results.', true) :
          notice('No polling results are available yet.'), retry);
        return;
      }
      let series = 'fourWeek';
      const body = el('div', { className: 'polls-results' });
      const select = segmented({
        label: 'Polling series', testid: 'polls-series', value: series, className: 'polls-series-switch',
        options: Object.keys(SERIES).map((id) => [id, SERIES_SHORT[id] ?? SERIES[id]]),
        onChange: (value) => { series = value; renderSeries(); },
      });
      // The party detail and the heatmap read both series themselves, so
      // they are built once per snapshot and survive a series switch.
      const detail = pollPartyDetail(data);
      let heatmap = null;
      const panels = {
        get heatmap() { return heatmap ?? (heatmap = pollHeatmapPanel(data)); },
      };
      function renderSeries() {
        const wave = data.series[series].at(-1);
        if (!wave) {
          replace(body, notice('No results are available for this series.'));
          return;
        }
        const overdue = isPollOverdue(wave, Date.now()) ? notice('Update overdue. The latest available fieldwork is shown below.', true) : null;
        const rows = pollRankings(data, series);
        replace(body, overdue, layout({
          rankings: pollRankingsPanel(data, series, { onParty: (id) => detail.show(id) }),
          trends: pollTrendsPanel(data, series, rows),
          methodology: pollMethodology(wave),
          seats: pollSeatsPanel(data, series, wave, context),
          detail: detail.element,
          get headline() { return pollHeadline(data, series, context); },
          get heatmap() { return panels.heatmap; },
        }));
      }
      renderSeries();
      replace(content,
        cached ? notice(offline ? 'Offline results from this device.' :
          'The latest snapshot could not be loaded. Showing saved results.', true) : null,
        cached ? retry : null,
        el('div', { className: 'polls-series' }, [el('span', { 'aria-hidden': 'true' }, ['Polling series']), select]),
        body,
      );
    } catch {
      replace(content, notice('Polling results could not be loaded. Please try again.', true), retry);
    }
  }

  const retry = el('button', { className: 'polls-retry', type: 'button', onclick: refresh }, ['Retry']);
  refresh();
  return content;
}
