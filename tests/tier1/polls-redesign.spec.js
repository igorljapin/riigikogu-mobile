const { test, expect } = require('@playwright/test');
// A frozen copy of the published snapshot of 9 December 2026, so every
// number below is fixed. Today's seats are read from data/ at run time,
// because they move with the roster.
const history = require('../fixtures/polls/history-2026-12.json');
const meta = require('../../data/meta.json');
const alignment = require('../../data/alignment.json');

async function open(page, url, nav, viewport) {
  if (viewport) await page.setViewportSize(viewport);
  await page.clock.setFixedTime(new Date(history.source.retrievedAt));
  await page.route('**/data/polls.json', (route) => route.fulfill({ json: history }));
  await page.goto(url);
  await page.getByTestId(nav).click();
  await expect(page.getByTestId('polls-rankings')).toBeVisible();
}

test('the snapshot summarises fieldwork, explains movements and compares over three horizons', async ({ page }) => {
  await open(page, '/', 'tab-polls');
  const summary = page.getByTestId('polls-summary');
  await expect(summary).toContainText('9 Nov – 6 Dec 2026');
  await expect(summary).toContainText('4,000 asked');
  await expect(summary).toContainText('±1.6 pp');

  const movements = page.getByTestId('polls-movements').locator('li');
  await expect(movements).toHaveCount(3);
  await expect(movements.nth(0)).toHaveText('Center leads Isamaa by 6.1 pp, a lead larger than the margin of error.');
  await expect(movements.nth(1)).toHaveText('No party moved beyond sampling error since 29 Nov 2026. The largest change is Isamaa −0.9 pp.');
  await expect(movements.nth(2)).toHaveText('Parempoolsed is 0.3 pp above the 5% threshold, inside its ±0.8 pp margin of error.');

  const rankings = page.getByTestId('polls-rankings');
  await expect(rankings.locator('li').first()).toContainText('Center25.6%+0.1 pp±1.6 pp');
  await expect(rankings.locator('.polls-change-significant')).toHaveCount(0);
  const compare = page.getByTestId('polls-compare');
  await expect(compare.getByRole('radio', { name: 'Previous' })).toBeChecked();
  await compare.getByRole('radio', { name: '1 year' }).check();
  await expect(movements.nth(1)).toHaveText('Biggest move: Isamaa −9.6 pp since 29 Nov 2025, larger than sampling error (6 parties moved beyond it).');
  await expect(rankings.locator('[data-party="isamaa"] .polls-change')).toHaveText('−9.6 pp');
  await expect(rankings.locator('[data-party="isamaa"] .polls-change')).toHaveClass(/polls-change-significant/);
  await expect(rankings.locator('[data-party="ekre"] .polls-change')).toHaveText('−1.3 pp');
  await expect(rankings.locator('[data-party="ekre"] .polls-change')).not.toHaveClass(/polls-change-significant/);
  await compare.getByRole('radio', { name: '4 weeks' }).check();
  await expect(page.getByText(/^Changes since 8 Nov 2026/)).toBeVisible();

  // Parties under 5% sit in their own group, with Other last.
  const above = rankings.getByRole('list', { name: 'Parties at or above the 5% threshold' });
  const below = rankings.getByRole('list', { name: 'Below the 5% threshold' });
  await expect(above.locator('li')).toHaveCount(6);
  await expect(below.locator('li')).toHaveCount(3);
  await expect(below.locator('li').last()).toHaveAttribute('data-party', 'other');
  await expect(rankings.locator('[data-party="center"] .polls-moe-range')).toHaveCount(1);
  await expect(rankings.locator('[data-party="center"] .polls-threshold-tick')).toHaveCount(1);
  await expect(rankings.locator('[data-party="center"] .polls-spark path')).toHaveCount(1);
});

test('a party opens its detail: weekly dots, the aggregate band, term high and low, monthly rank', async ({ page }) => {
  await open(page, '/', 'tab-polls');
  await page.getByRole('button', { name: 'Isamaa: party details' }).click();
  const detail = page.getByTestId('polls-party-detail');
  await expect(detail).toBeInViewport();
  await expect(page.getByTestId('polls-detail-party')).toHaveValue('isamaa');
  await expect(detail).toContainText('19.5% ±1.5 pp · 2nd of 8');
  const chart = page.getByTestId('polls-detail-chart');
  expect(await chart.locator('.polls-detail-dot').count()).toBeGreaterThan(40);
  expect(await chart.locator('.polls-detail-band').count()).toBeGreaterThan(0);
  const stats = page.getByTestId('polls-detail-stats');
  await expect(stats).toContainText('High this term');
  await expect(stats).toContainText('Low this term');
  const ranks = page.getByTestId('polls-rank-strip').locator('li');
  await expect(ranks).toHaveCount(12);
  await expect(ranks.last()).toHaveAttribute('aria-label', 'Dec 2026: 2nd');
  await expect(ranks.first()).toHaveAttribute('aria-label', 'Jan 2026: 1st');
  await page.getByTestId('polls-detail-party').selectOption('center');
  await expect(ranks.last()).toHaveAttribute('aria-label', 'Dec 2026: 1st');
});

test('trends use party chips, range buttons, direct labels, the threshold and election markers', async ({ page }) => {
  await open(page, '/', 'tab-polls');
  const chart = page.getByTestId('polls-chart');
  const labels = chart.locator('.polls-line-label');
  await expect(labels).toHaveCount(3);
  await expect(chart.locator('.polls-line-label[data-party="center"]')).toContainText('Center');
  await expect(chart.locator('.polls-threshold-line')).toHaveCount(1);
  await expect(chart.locator('.polls-election-label')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Center', exact: true }).uncheck();
  await expect(labels).toHaveCount(2);
  await page.getByRole('checkbox', { name: 'EKRE', exact: true }).check();
  await expect(chart.locator('.polls-line-label[data-party="ekre"]')).toHaveCount(1);
  const boxes = await labels.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
  boxes.sort((a, b) => a.top - b.top);
  for (let index = 1; index < boxes.length; index++) expect(boxes[index].top).toBeGreaterThanOrEqual(boxes[index - 1].bottom - 1);

  await page.getByRole('radiogroup', { name: 'Date range' }).getByRole('radio', { name: 'Since 2019' }).check();
  await expect(chart.locator('.polls-election-label')).toHaveText(['2019 election', '2021 local elections', '2023 election', '2025 local elections']);
  await page.getByRole('radiogroup', { name: 'Date range' }).getByRole('radio', { name: '1 yr' }).check();
  await expect(chart.locator('.polls-election-label')).toHaveCount(0);
});

test('seats compare today’s voting blocs with this poll and list every minimal majority', async ({ page }) => {
  await open(page, '/', 'tab-polls');
  const panel = page.getByTestId('polls-seats');
  const today = panel.getByTestId('polls-hemicycle-today');
  const poll = panel.getByTestId('polls-hemicycle-poll');
  await expect(today.locator('circle')).toHaveCount(101);
  await expect(poll.locator('circle')).toHaveCount(101);
  for (const [id, seats] of Object.entries(meta.votingBloc)) {
    await expect(today.locator(`circle[data-party="${id}"]`)).toHaveCount(seats);
  }
  await expect(poll.locator('circle[data-party="center"]')).toHaveCount(29);
  const reformRow = panel.locator('tr[data-party="reform"]');
  await expect(reformRow.locator('.polls-seat-today')).toHaveText(String(meta.votingBloc.reform));
  await expect(panel.locator('tfoot .polls-seat-today')).toHaveText(String(meta.votingBloc.unaligned));

  const majorities = panel.getByTestId('polls-majorities').locator('li');
  await expect(majorities).toHaveCount(5);
  await expect(majorities.first()).toContainText('SDE + EKRE + Reform + Parempoolsed51');
  await panel.getByText('Show 7 more').click();
  await expect(panel.locator('.polls-majorities li')).toHaveCount(12);
});

test('desktop adds headline figures and a pinnable monthly heatmap', async ({ page }) => {
  await open(page, '/desktop/', 'nav-polls', { width: 1440, height: 1000 });
  const headline = page.getByTestId('polls-headline');
  await expect(headline.locator('[data-kpi="leader"]')).toContainText('Center 25.6%');
  await expect(headline.locator('[data-kpi="leader"]')).toContainText('6.1 pp ahead of Isamaa');
  await expect(headline.locator('[data-kpi="mover"]')).toContainText('Isamaa −2.5 pp');
  await expect(headline.locator('[data-kpi="mover"]')).toContainText('since 8 Nov 2026 · larger than sampling error');
  const wave = history.series.fourWeek.at(-1);
  const governing = history.parties.filter(({ id }) => alignment.blocs[id] === 'coalition');
  const total = governing.reduce((sum, { id }) => sum + wave.values[id], 0) / history.scale;
  await expect(headline.locator('[data-kpi="governing"]')).toContainText(`${total.toFixed(1)}%`);
  await expect(headline.locator('[data-kpi="governing"]')).toContainText(governing.map(({ name }) => name).join(' + '));
  await expect(headline.locator('[data-kpi="fieldwork"]')).toContainText('9 Nov – 6 Dec 2026');
  const headlineBox = await headline.boundingBox();
  const ratingsBox = await page.getByRole('heading', { name: 'Latest ratings' }).boundingBox();
  expect(headlineBox.y).toBeLessThan(ratingsBox.y);

  const heatmap = page.getByTestId('polls-heatmap');
  await expect(heatmap.locator('tbody tr')).toHaveCount(9);
  await expect(heatmap.locator('tbody tr').first().locator('button')).toHaveCount(24);
  await expect(heatmap.locator('thead th').nth(1)).toHaveText('Jan 25');
  const cell = heatmap.locator('tr[data-party="center"] button[data-month="2026-12"]');
  await expect(cell).toHaveText('25.6');
  await cell.click();
  await expect(cell).toHaveAttribute('aria-pressed', 'true');
  const readout = page.getByTestId('polls-heatmap-readout');
  await expect(readout).toHaveText('Center, December 2026: 25.6%, +0.1 pp from November 2026 (fieldwork to 6 Dec 2026) · pinned');
  await heatmap.locator('tr[data-party="isamaa"] button[data-month="2025-06"]').hover();
  await expect(readout).toContainText('Center, December 2026');
  await page.getByTestId('polls-heatmap-mode').getByRole('radio', { name: 'Monthly change' }).check();
  await expect(cell).toHaveText('+0.1');
  await cell.click();
  await expect(cell).toHaveAttribute('aria-pressed', 'false');
  await expect(readout).not.toContainText('pinned');
  await page.mouse.move(5, 5);
  await expect(readout).toHaveText('Point at or select a cell to read it. Select it again to unpin.');
});

test('the mobile screen leaves out the desktop-only panels', async ({ page }) => {
  await open(page, '/', 'tab-polls');
  await expect(page.getByTestId('polls-headline')).toHaveCount(0);
  await expect(page.getByTestId('polls-heatmap')).toHaveCount(0);
  await expect(page.getByTestId('polls-party-detail')).toHaveCount(1);
});
