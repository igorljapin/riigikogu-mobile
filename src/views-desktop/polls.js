import { el } from '../dom.js';
import { pollContext, pollScreen } from '../polls/screen.js';

export default function renderPolls({ data } = {}) {
  return el('section', { className: 'polls-page polls-desktop', 'aria-label': 'Polling results' }, [
    pollScreen(({ headline, rankings, trends, seats, heatmap, detail, methodology }) =>
      el('div', { className: 'polls-stack' }, [
        headline,
        el('div', { className: 'polls-columns' }, [rankings, trends]),
        seats,
        heatmap,
        detail,
        methodology,
      ]), pollContext(data)),
  ]);
}
