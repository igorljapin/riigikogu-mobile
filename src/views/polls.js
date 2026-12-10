import { el } from '../dom.js';
import { pollContext, pollScreen } from '../polls/screen.js';

export default function renderPolls(data) {
  return el('section', { className: 'polls-page polls-mobile' }, [
    el('header', { className: 'screen-head' }, [
      el('h2', { className: 'screen-title' }, ['Party support']),
    ]),
    pollScreen(({ rankings, seats, trends, detail, methodology }) =>
      el('div', { className: 'polls-stack' }, [rankings, trends, seats, detail, methodology]), pollContext(data)),
  ]);
}
