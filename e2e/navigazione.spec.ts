import { expect, test, type Page } from '@playwright/test';
import { TOKEN } from '../playwright.config';

// Consultazione di spec/ nella vista grafica (PLAN-1, tappa 4; Requisiti 3, 4 e 10).
const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);
const entry = (page: Page, name: RegExp | string) =>
  page.getByRole('treeitem', { name }).locator('.entry').first();

async function ready(page: Page, view: string) {
  await expect(graph(page)).toHaveAttribute('data-view', view);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

test.beforeEach(async ({ page }) => {
  await page.goto(`/?token=${TOKEN}`);
});

test('si apre la vista dei requisiti, con la gerarchia e gli ADR come nodi esterni', async ({
  page,
}) => {
  await ready(page, 'requirements');
  await expect(page).toHaveURL(/view=requirements/);
  await expect(node(page, 'Req-1')).toBeVisible();
  await expect(node(page, 'Req-1.1')).toBeAttached();
  await expect(page.locator('[model-id="Req-1>contenimento>Req-1.1"]')).toBeAttached();
  await expect(node(page, 'ADR-001')).toHaveAttribute('data-external', 'true');
});

test("dall'elenco dei file si apre un ADR, e da un nodo esterno la vista del suo documento", async ({
  page,
}) => {
  await ready(page, 'requirements');
  await entry(page, /^ADR-004 /).click();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004/D1')).toBeVisible();
  await expect(page.locator('.where')).toContainText('ADR-004');

  // Il nodo esterno Req-15 apre la vista dei requisiti, con Req-15 selezionato.
  await node(page, 'Req-15').click();
  await ready(page, 'requirements');
  await expect(page).toHaveURL(/focus=Req-15/);
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await expect(node(page, 'Req-15')).toBeInViewport();

  // Si torna alla vista precedente.
  await page.getByRole('button', { name: '← Indietro' }).click();
  await ready(page, 'ADR-004');
});

test('selezionando un nodo si evidenziano quelli collegati', async ({ page }) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await node(page, 'ADR-004/D2').click();
  await expect(node(page, 'ADR-004/D2')).toHaveClass(/vs-selected/);
  await expect(node(page, 'ADR-004')).toHaveClass(/vs-related/);
  await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-dim/);
  await expect(page.getByTestId('selection')).toContainText('ADR-004/D2');
});

test("la vista d'insieme sceglie quali elementi contiene", async ({ page }) => {
  await entry(page, "Vista d'insieme").click();
  await ready(page, 'all');
  await expect(node(page, 'ADR-004')).toBeAttached();
  await expect(node(page, 'ADR-004/D1')).toHaveCount(0); // niente decisioni nella vista d'insieme
  await page.getByRole('checkbox', { name: 'ADR', exact: true }).click();
  await expect(page).toHaveURL(/adrs=0/);
  await expect(node(page, 'ADR-004')).toHaveCount(0);
  await expect(node(page, 'Req-1')).toBeAttached();
});

test('il selettore Grafo / Documento passa alla vista documento e torna al grafo', async ({
  page,
}) => {
  await ready(page, 'requirements');
  await page.getByText('Documento', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page.locator('code', { hasText: 'requirements.md' })).toBeVisible();
  await page.getByText('Grafo', { exact: true }).click();
  await ready(page, 'requirements');
});
