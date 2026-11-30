import { expect, test } from '@playwright/test';
import { TOKEN } from '../playwright.config';

test('con il token si apre il client, che riceve la versione dal server', async ({ page }) => {
  await page.goto(`/?token=${TOKEN}`);
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
  expect(page.url()).not.toContain('token'); // il token è stato tolto dall'indirizzo
  await expect(page.getByRole('heading', { name: 'VisualSpec' })).toBeVisible();
  await expect(page.getByText(/^v\d/)).toBeVisible();
});

test('senza token il server rifiuta anche le pagine (ADR-002 D3)', async ({ request }) => {
  expect((await request.get('/')).status()).toBe(403);
  expect((await request.get('/api/health')).status()).toBe(403);
});
