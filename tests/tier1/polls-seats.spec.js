const { test, expect } = require('@playwright/test');
const fixture = require('../fixtures/polls/normalized.json');

const testDate = new Date('2026-11-18T17:00:00Z');

for (const surface of [
  { name: 'mobile', url: '/', nav: 'tab-polls' },
  { name: 'desktop', url: '/desktop/', nav: 'nav-polls' },
]) {
  test(`${surface.name} Polls projects seats for the selected wave and checks majorities`, async ({ page }) => {
    await page.clock.setFixedTime(testDate);
    await page.route('**/data/polls.json', (route) => route.fulfill({ json: fixture }));
    await page.goto(surface.url);
    await page.getByTestId(surface.nav).click();

    const panel = page.getByTestId('polls-seats');
    await expect(panel.getByRole('heading', { name: 'Seats at this poll' })).toBeVisible();
    const table = panel.getByRole('table', { name: /Projected seats from fieldwork ending 15 Nov 2026/ });
    const seats = table.locator('.polls-seat-count');
    const counts = (await seats.allTextContents()).map(Number);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(101);
    await expect(table.locator('tbody tr').first()).toContainText('Center25.3%2826–31100%');
    await expect(table.locator('[data-party="parempoolsed"]')).toContainText('96%');

    const result = panel.getByTestId('polls-coalition');
    await expect(result).toHaveText('Choose parties to see whether they would reach 51 seats.');
    await panel.getByRole('checkbox', { name: 'Center (28)' }).check();
    await expect(result).toContainText('28 of 101 seats · 23 short of a majority at this poll.');
    await panel.getByRole('checkbox', { name: 'Isamaa (24)' }).check();
    await expect(result).toContainText('52 of 101 seats · a majority at this poll, 1 to spare.');
    await expect(result).toContainText('Chance of 51 or more seats: 93%.');

    // The weekly series has its own, smaller sample and therefore wider ranges.
    await page.getByTestId('polls-series').getByRole('radio', { name: 'Weekly' }).check();
    await expect(panel.locator('tr[data-party="center"]')).toContainText('2824–32');
    await expect(panel.getByTestId('polls-coalition')).toHaveText('Choose parties to see whether they would reach 51 seats.');

    await panel.getByText('How seats are calculated').click();
    await expect(panel).toContainText('effective sample of 674 respondents');
    await expect(panel).toContainText('This is not a forecast.');
  });
}
