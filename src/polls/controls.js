import { el } from '../dom.js';

let groups = 0;

/**
 * A segmented control: native radio buttons styled as one row of buttons, so
 * arrow keys, screen readers and form semantics come for free.
 *
 * @param {{label: string, options: Array<[string|number, string]>, value: string|number,
 *   onChange: (value: string) => void, testid?: string, className?: string}} options
 */
export function segmented({ label, options, value, onChange, testid, className = '' }) {
  const name = `polls-segment-${++groups}`;
  return el('div', {
    className: `polls-segmented ${className}`.trim(),
    role: 'radiogroup',
    'aria-label': label,
    'data-testid': testid,
  }, options.map(([optionValue, text]) => el('label', { className: 'polls-segment' }, [
    el('input', {
      type: 'radio', name, value: String(optionValue),
      checked: String(optionValue) === String(value),
      onchange: (event) => { if (event.target.checked) onChange(event.target.value); },
    }),
    el('span', {}, [text]),
  ])));
}

/** A checkbox styled as a toggle chip, labelled by its visible text. */
export function chip({ text, color, checked, onChange }) {
  return el('label', { className: 'polls-chip' }, [
    el('input', { type: 'checkbox', checked, onchange: (event) => onChange(event.target.checked) }),
    color ? el('span', { className: 'polls-swatch', style: `background:${color}`, 'aria-hidden': 'true' }) : null,
    el('span', {}, [text]),
  ]);
}

export function svgElement(tag, attributes = {}, label = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (label) node.textContent = label;
  return node;
}

/** A 12-month sparkline of one party, as an aria-hidden SVG. */
export function sparkline(points, color, { width = 64, height = 22, threshold = null, top = null } = {}) {
  const values = points.filter((value) => value !== null);
  const svg = svgElement('svg', { viewBox: `0 0 ${width} ${height}`, class: 'polls-spark', 'aria-hidden': 'true', focusable: 'false' });
  if (values.length < 2) return svg;
  const high = top ?? Math.max(...values, threshold ?? 0);
  const low = Math.min(...values, threshold ?? Infinity);
  const span = Math.max(high - low, 1e-9);
  const x = (index) => 1 + index / (points.length - 1) * (width - 2);
  const y = (value) => height - 2 - (value - low) / span * (height - 4);
  if (threshold !== null && threshold >= low && threshold <= high) {
    svg.append(svgElement('line', { x1: 0, x2: width, y1: y(threshold), y2: y(threshold), class: 'polls-spark-threshold' }));
  }
  const path = points.map((value, index) => value === null ? '' :
    `${index && points[index - 1] !== null ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ');
  svg.append(svgElement('path', { d: path, fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const last = points.length - 1;
  if (points[last] !== null) svg.append(svgElement('circle', { cx: x(last), cy: y(points[last]), r: 2, fill: color }));
  return svg;
}
