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

test('si apre la vista della cartella dei requisiti, con la gerarchia e gli ADR come nodi esterni', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
  await expect(node(page, 'Req-1')).toBeVisible();
  await expect(node(page, 'Req-1.1')).toBeAttached();
  await expect(page.locator('[model-id="Req-1>containment>Req-1.1"]')).toBeAttached();
  await expect(node(page, 'ADR-001')).toHaveAttribute('data-external', 'true');
});

test("dall'elenco dei file si apre un ADR, e da un nodo esterno la vista del suo documento", async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  await entry(page, /^ADR-004 /).click();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004/D1')).toBeVisible();
  await expect(page.locator('.where')).toContainText('ADR-004');

  // Il nodo esterno Req-15 apre la vista del suo file, con Req-15 selezionato.
  await node(page, 'Req-15').click();
  await ready(page, 'Req-15');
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
  await expect(page.getByTestId('detail')).toContainText('ADR-004/D2');
});

test("la vista d'insieme sceglie quali elementi contiene", async ({ page }) => {
  await entry(page, "Vista d'insieme").click();
  await ready(page, 'all');
  await expect(node(page, 'ADR-004')).toBeAttached();
  await expect(node(page, 'ADR-004/D1')).toHaveCount(0); // niente decisioni nella vista d'insieme
  // Le opzioni sono i tipi del formato che non sono parti, con il nome che dà loro il formato (Requisito 3).
  await page.getByRole('checkbox', { name: 'ADR', exact: true }).click();
  await expect(page).toHaveURL(/without=adr/);
  await expect(node(page, 'ADR-004')).toHaveCount(0);
  await expect(node(page, 'Req-1')).toBeAttached();
});

test('il selettore Grafo / Documento passa alla vista documento e torna al grafo', async ({
  page,
}) => {
  await page.goto('/?view=Req-1');
  await ready(page, 'Req-1');
  await page.getByText('Documento', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page.getByTestId('document')).toHaveAttribute(
    'data-path',
    'requirements/REQ-01-lettura-dei-requisiti.md',
  );
  await page.getByText('Grafo', { exact: true }).click();
  await ready(page, 'Req-1');
});

// Correzioni dopo la review della tappa 4.

const transform = (page: Page) =>
  page.locator('[data-testid=graph] .joint-layers').first().getAttribute('transform');

test('un nodo esterno apre la vista intera, con l’elemento selezionato anche nel guscio', async ({
  page,
}) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await node(page, 'Req-15').click();
  await ready(page, 'Req-15');
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await expect(page.getByTestId('detail')).toContainText('Req-15');
  // La vista si presenta intera, come aprendola dall'elenco dei file (Requisito 4): tutti i nodi stanno nella tela
  // rimasta accanto al pannello di dettaglio, che si apre dopo il disegno.
  const inside = async () => {
    const area = (await graph(page).boundingBox())!;
    const boxes = await page
      .locator('[data-testid=graph] [model-id]:not(.joint-link)')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
    return boxes.every(
      (b) =>
        b.left >= area.x - 1 &&
        b.top >= area.y - 1 &&
        b.right <= area.x + area.width + 1 &&
        b.bottom <= area.y + area.height + 1,
    );
  };
  await expect.poll(inside).toBe(true);
  const rounded = async () =>
    (await transform(page))?.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, (n) => String(Math.round(+n)));
  const fromNode = await rounded();
  // Come aprendo la vista con l'elemento già selezionato, con il pannello aperto.
  await page.goto('/?view=Req-15&focus=Req-15');
  await ready(page, 'Req-15');
  await expect(page.getByTestId('detail')).toContainText('Req-15');
  await expect.poll(rounded).toBe(fromNode);
});

test("sulla stessa vista, un luogo senza elemento toglie la selezione e Indietro ritrova l'inquadratura", async ({
  page,
}) => {
  await page.goto('/?view=dir:requirements&focus=Req-15');
  await ready(page, 'dir:requirements');
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await page.getByRole('button', { name: 'Ingrandisci' }).click();
  await page.getByRole('button', { name: 'Ingrandisci' }).click();
  const zoomed = await transform(page);

  // La stessa vista dall'elenco dei file: niente elemento, quindi niente selezione.
  await page.locator('[data-key="dir:requirements"]').click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(node(page, 'Req-15')).not.toHaveClass(/vs-selected/);
  await expect(page.getByTestId('detail')).toHaveCount(0);
  await page.getByRole('button', { name: 'Adatta' }).click();
  expect(await transform(page)).not.toBe(zoomed);

  await page.getByRole('button', { name: '← Indietro' }).click();
  await expect(page).toHaveURL(/focus=Req-15/);
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  expect(await transform(page)).toBe(zoomed);
});

test('i nodi selezionati sono nella cronologia: Indietro torna alla selezione di prima, con la sua inquadratura', async ({
  page,
}) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  const detail = page.getByTestId('detail');

  await node(page, 'ADR-004/D1').click();
  await expect(page).toHaveURL(/focus=ADR-004%2FD1/);
  await expect(detail).toContainText('ADR-004/D1');
  const first = await transform(page);

  await node(page, 'ADR-004/D2').click();
  await expect(page).toHaveURL(/focus=ADR-004%2FD2/);
  await expect(detail).toContainText('ADR-004/D2');
  await page.getByRole('button', { name: 'Adatta' }).click();
  const fitted = await transform(page);

  // Indietro: D1 di nuovo selezionata, con la stessa inquadratura, senza rifare il layout.
  await page.goBack();
  await expect(page).toHaveURL(/focus=ADR-004%2FD1/);
  await expect(node(page, 'ADR-004/D1')).toHaveClass(/vs-selected/);
  await expect(node(page, 'ADR-004/D2')).not.toHaveClass(/vs-selected/);
  await expect(detail).toContainText('ADR-004/D1');
  expect(await transform(page)).toBe(first);

  // Avanti: D2 come la si è lasciata, cioè adattata, non come quando la si è selezionata.
  await page.goForward();
  await expect(node(page, 'ADR-004/D2')).toHaveClass(/vs-selected/);
  expect(await transform(page)).toBe(fitted);

  // Togliere la selezione cambia l'indirizzo senza una voce nuova e senza spostare la vista.
  await detail.getByRole('button', { name: 'Chiudi' }).click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(detail).toHaveCount(0);
  expect(await transform(page)).toBe(fitted);
  await page.goBack();
  await expect(page).toHaveURL(/focus=ADR-004%2FD1/);
  await expect(node(page, 'ADR-004/D1')).toHaveClass(/vs-selected/);

  // D1 era stata selezionata partendo dalla vista senza selezione: togliendola si torna a quella voce, invece di
  // lasciarne due uguali, e Indietro esce dalla vista.
  await detail.getByRole('button', { name: 'Chiudi' }).click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(page).toHaveURL(/view=ADR-004/);
  await expect(detail).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
});

test('un clic sulla vista vecchia, mentre arriva quella nuova, non entra nella cronologia', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  let held!: () => void;
  const requested = new Promise<void>((r) => (held = r));
  await page.route(/\/api\/view\?.*id=ADR-004/, async (route) => {
    held();
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await entry(page, /^ADR-004 /).click();
  await requested;
  await node(page, 'Req-1').click();
  await ready(page, 'ADR-004');
  await expect(page).not.toHaveURL(/focus=/);
  await page.getByRole('button', { name: '← Indietro' }).click();
  await ready(page, 'dir:requirements');
  await expect(page).not.toHaveURL(/focus=/);
});

test('una vista che non esiste non lascia disegnata la vista precedente', async ({ page }) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  // Un luogo nuovo nella cronologia, come lo raggiungerebbe un link o il tasto Avanti.
  await page.evaluate(() => {
    history.pushState({ depth: 1 }, '', '?view=ADR-999');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText('Vista non trovata')).toBeVisible();
  await expect(graph(page)).toHaveCount(0);
});

test('mentre arriva la vista nuova, la vista vecchia non si sposta sul suo elemento', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  let held!: () => void;
  const requested = new Promise<void>((r) => (held = r));
  await page.route(/\/api\/view\?.*id=ADR-001/, async (route) => {
    held();
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const before = await transform(page);
  await node(page, 'ADR-001').click();
  await requested;
  await page.waitForTimeout(300);
  await expect(graph(page)).toHaveAttribute('data-view', 'dir:requirements');
  await expect(node(page, 'ADR-001')).not.toHaveClass(/vs-selected/);
  expect(await transform(page)).toBe(before);
  await ready(page, 'ADR-001');
  await expect(node(page, 'ADR-001')).toHaveClass(/vs-selected/);
});

test('se il worker del layout non si carica, la vista lo segnala', async ({ page }) => {
  await page.context().route(/\/worker-[^/]*\.js$/, (route) => route.abort());
  await page.goto('/?view=ADR-004');
  await expect(graph(page)).toHaveAttribute('data-ready', 'error');
  await expect(page.getByText('Impossibile disporre la vista')).toBeVisible();
});

test('la rotella ingrandisce attorno al puntatore, Shift + rotella sposta la vista', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  const box = (await graph(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const scale = async () => (await transform(page))?.match(/matrix\(([-\d.e]+)/)?.[1];
  const before = Number(await scale());
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => Number(await scale())).toBeGreaterThan(before);
  const zoomed = await transform(page);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, 100);
  await page.keyboard.up('Shift');
  await expect.poll(() => transform(page)).not.toBe(zoomed);
  expect(Number(await scale())).toBeCloseTo(Number(zoomed?.match(/matrix\(([-\d.e]+)/)?.[1]));
});

test("il selettore della lingua passa all'inglese, anche nelle etichette dei nodi, e la scelta resta", async ({
  page,
}) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accettato');
  await page.getByText('EN', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(entry(page, 'Requirements')).toBeVisible();
  await expect(entry(page, 'Overview')).toBeVisible();
  await expect(page.getByRole('button', { name: '← Back' })).toBeVisible();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accepted');
  await expect(node(page, 'ADR-004')).toContainText('decisions');
  await page.reload();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accepted');
  await page.getByText('IT', { exact: true }).click();
  await expect(entry(page, "Vista d'insieme")).toBeVisible();
});

test('il selettore del tema passa al tema scuro, anche nella vista grafica, e la scelta resta', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  const html = page.locator('html');
  const fill = () => node(page, 'ADR-004').locator('[joint-selector=body]').getAttribute('fill');
  await expect(html).not.toHaveClass(/dark/);
  const light = await fill();
  const before = await transform(page);
  await page.getByTitle('Tema scuro', { exact: true }).click();
  await expect(html).toHaveClass(/dark/);
  await expect.poll(fill).not.toBe(light);
  // La vista ridisegnata resta dov'era.
  await ready(page, 'ADR-004');
  expect(await transform(page)).toBe(before);
  await page.reload();
  await ready(page, 'ADR-004');
  await expect(html).toHaveClass(/dark/);
  // Il tema del sistema segue la preferenza del browser.
  await page.getByTitle('Tema del sistema', { exact: true }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
  await expect.poll(fill).not.toBe(light);
});

test("in cima la vista d'insieme; una cartella con elementi apre la sua vista (Requisito 4.2)", async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  const views = page.locator('[role=treeitem] .entry[data-key^="view:"]');
  await expect(views).toHaveText([/Vista d'insieme/]);
  await expect(page.locator('[role=treeitem].vs-last-view [data-key="view:all"]')).toBeAttached();
  // Le cartelle hanno la loro icona; un file di elementi quella degli elementi, con il colore del suo tipo.
  const icon = (key: string) => page.locator(`[data-key="${key}"] app-category-icon`);
  const adrFile = 'file:decisions/ADR-004-diagrammi-con-archyne-incorporato.md';
  const reqFile = 'file:requirements/REQ-01-lettura-dei-requisiti.md';
  await expect(icon('dir:decisions').locator('[data-category=folder]')).toBeVisible();
  await expect(icon(adrFile).locator('[data-category=elements]')).toBeVisible();
  const color = (key: string) => icon(key).evaluate((e) => getComputedStyle(e).color);
  expect(await color(adrFile)).not.toBe(await color(reqFile));
  await expect(
    page.locator('[data-key="file:proposal.md"] [data-category=document]'),
  ).toBeVisible();

  await page.locator('[data-key="dir:decisions"]').click();
  await ready(page, 'dir:decisions');
  await expect(page.locator('.where')).toContainText('decisions');
  await expect(node(page, 'ADR-001')).not.toHaveAttribute('data-external');
  await expect(node(page, 'ADR-010')).not.toHaveAttribute('data-external');
  await expect(node(page, 'ADR-004/D1')).toBeAttached();
  await expect(page.locator('[model-id="ADR-004>containment>ADR-004/D1"]')).toBeAttached();
  await expect(node(page, 'PLAN-1')).toHaveAttribute('data-external', 'true');

  await page.locator('[data-key="dir:plans"]').click();
  await ready(page, 'dir:plans');
  await expect(node(page, 'PLAN-1')).not.toHaveAttribute('data-external');
  await expect(node(page, 'ADR-004')).toHaveAttribute('data-external', 'true');
});

test("l'elenco dei file si usa da tastiera e si filtra", async ({ page }) => {
  await ready(page, 'dir:requirements');
  const tree = page.getByRole('tree', { name: 'File del progetto' });
  const selected = tree.locator('[role=treeitem][aria-selected=true] > div > .entry');
  await expect(selected).toHaveAttribute('data-key', 'dir:requirements');

  // Freccia sinistra chiude la cartella che ha il focus, freccia destra la riapre.
  const adr = tree.locator('[role=treeitem]:has(> div > [data-key="dir:decisions"])');
  await tree.locator('[data-key="dir:decisions"]').click();
  await ready(page, 'dir:decisions');
  await expect(selected).toHaveAttribute('data-key', 'dir:decisions');
  await page.keyboard.press('ArrowLeft');
  await expect(adr).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ArrowRight');
  await expect(adr).toHaveAttribute('aria-expanded', 'true');

  // Freccia destra entra nella cartella aperta, e Invio apre il suo primo ADR; freccia sinistra torna alla cartella.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await ready(page, 'ADR-001');
  await expect(selected).toHaveAttribute('data-key', /^file:decisions\/ADR-001-/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await ready(page, 'ADR-002');
  await page.keyboard.press('ArrowLeft');

  // Chiusa la cartella, freccia giù e Invio aprono la vista della cartella successiva.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await ready(page, 'dir:plans');
  await expect(selected).toHaveAttribute('data-key', 'dir:plans');

  // Il filtro mostra solo le voci che corrispondono, con le cartelle che le contengono aperte.
  await expect(adr).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('searchbox', { name: 'Filtra i file' }).fill('archyne');
  await expect(adr).toHaveAttribute('aria-expanded', 'true');
  await expect(entry(page, /^ADR-004 /)).toBeVisible();
  await expect(tree.locator('[data-key="file:proposal.md"]')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Filtra i file' }).fill('');
  await expect(tree.locator('[data-key="file:proposal.md"]')).toHaveCount(1);
});

test("l'elenco dei file si allarga trascinando la maniglia, e la larghezza resta", async ({
  page,
}) => {
  await page.goto(`/?token=${TOKEN}`);
  const files = page.locator('aside.files');
  const handle = page.getByRole('separator', { name: "Larghezza dell'elenco dei file" });
  const before = (await files.boundingBox())!.width;
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await files.boundingBox())!.width).toBeGreaterThan(before + 100);
  const widened = (await files.boundingBox())!.width;

  await page.reload();
  await expect.poll(async () => (await files.boundingBox())!.width).toBeCloseTo(widened, 0);

  // Con la tastiera, e il doppio clic torna alla larghezza iniziale.
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await files.boundingBox())!.width).toBeCloseTo(widened - 16, 0);
  await handle.dblclick();
  await expect.poll(async () => (await files.boundingBox())!.width).toBeCloseTo(before, 0);
});
