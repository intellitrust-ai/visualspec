import { expect, test } from '@playwright/test';
import { TOKEN } from '../playwright.config';

test('with the token the client opens and receives the version from the server', async ({
  page,
}) => {
  await page.goto(`/?token=${TOKEN}`);
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
  expect(page.url()).not.toContain('token'); // the token was removed from the address
  await expect(page.getByRole('heading', { name: 'VisualSpec' })).toBeVisible();
  await expect(page.getByText(/^v\d/)).toBeVisible();
});

test('without the token the server also refuses the pages (ADR-002 D3)', async ({ request }) => {
  expect((await request.get('/')).status()).toBe(403);
  expect((await request.get('/api/health')).status()).toBe(403);
});
