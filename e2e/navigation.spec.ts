import { expect, test, type Page } from '@playwright/test';
import { TOKEN } from '../playwright.config';

// Browsing spec/ in the graph view (PLAN-1, stage 4; Requirements 3, 4 and 10).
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

test('the requirements folder view opens, with the hierarchy and the ADRs as external nodes', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
  await expect(node(page, 'Req-1')).toBeVisible();
  await expect(node(page, 'Req-1.1')).toBeAttached();
  await expect(page.locator('[model-id="Req-1>containment>Req-1.1"]')).toBeAttached();
  await expect(node(page, 'ADR-001')).toHaveAttribute('data-external', 'true');
});

test('from the file list an ADR opens, and from an external node the view of its document', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  await entry(page, /^ADR-004 /).click();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004/D1')).toBeVisible();
  await expect(page.locator('.where')).toContainText('ADR-004');

  // The external node Req-15 opens its file's view, with Req-15 selected.
  await node(page, 'Req-15').click();
  await ready(page, 'Req-15');
  await expect(page).toHaveURL(/focus=Req-15/);
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await expect(node(page, 'Req-15')).toBeInViewport();

  // Back to the previous view.
  await page.getByRole('button', { name: '← Back' }).click();
  await ready(page, 'ADR-004');
});

test('selecting a node highlights the linked ones', async ({ page }) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await node(page, 'ADR-004/D2').click();
  await expect(node(page, 'ADR-004/D2')).toHaveClass(/vs-selected/);
  await expect(node(page, 'ADR-004')).toHaveClass(/vs-related/);
  await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-dim/);
  await expect(page.getByTestId('detail')).toContainText('ADR-004/D2');
});

test('the overview chooses which elements it contains', async ({ page }) => {
  await entry(page, 'Overview').click();
  await ready(page, 'all');
  await expect(node(page, 'ADR-004')).toBeAttached();
  await expect(node(page, 'ADR-004/D1')).toHaveCount(0); // no decisions in the overview
  // The options are the format's types that are not parts, with the name the format gives them (Requirement 3).
  await page.getByRole('checkbox', { name: 'ADRs', exact: true }).click();
  await expect(page).toHaveURL(/without=adr/);
  await expect(node(page, 'ADR-004')).toHaveCount(0);
  await expect(node(page, 'Req-1')).toBeAttached();
});

test('the Graph / Document switch goes to the document view and back to the graph', async ({
  page,
}) => {
  await page.goto('/?view=Req-1');
  await ready(page, 'Req-1');
  await page.getByText('Document', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page.getByTestId('document')).toHaveAttribute(
    'data-path',
    'requirements/REQ-01-lettura-dei-requisiti.md',
  );
  await page.getByText('Graph', { exact: true }).click();
  await ready(page, 'Req-1');
});

// Fixes after the stage 4 review.

const transform = (page: Page) =>
  page.locator('[data-testid=graph] .joint-layers').first().getAttribute('transform');

test('an external node opens the whole view, with the element selected also in the shell', async ({
  page,
}) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await node(page, 'Req-15').click();
  await ready(page, 'Req-15');
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await expect(page.getByTestId('detail')).toContainText('Req-15');
  // The view is shown whole, as when opened from the file list (Requirement 4): all the nodes fit in the canvas left
  // beside the detail panel, which opens after the drawing.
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
  // As when opening the view with the element already selected, with the panel open.
  await page.goto('/?view=Req-15&focus=Req-15');
  await ready(page, 'Req-15');
  await expect(page.getByTestId('detail')).toContainText('Req-15');
  await expect.poll(rounded).toBe(fromNode);
});

test('on the same view, a place without an element removes the selection and Back finds the frame again', async ({
  page,
}) => {
  await page.goto('/?view=dir:requirements&focus=Req-15');
  await ready(page, 'dir:requirements');
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomed = await transform(page);

  // The same view from the file list: no element, hence no selection.
  await page.locator('[data-key="dir:requirements"]').click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(node(page, 'Req-15')).not.toHaveClass(/vs-selected/);
  await expect(page.getByTestId('detail')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fit' }).click();
  expect(await transform(page)).not.toBe(zoomed);

  await page.getByRole('button', { name: '← Back' }).click();
  await expect(page).toHaveURL(/focus=Req-15/);
  await expect(node(page, 'Req-15')).toHaveClass(/vs-selected/);
  expect(await transform(page)).toBe(zoomed);
});

test('selected nodes are in the history: Back returns to the previous selection, with its frame', async ({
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
  await page.getByRole('button', { name: 'Fit' }).click();
  const fitted = await transform(page);

  // Back: D1 selected again, with the same frame, without redoing the layout.
  await page.goBack();
  await expect(page).toHaveURL(/focus=ADR-004%2FD1/);
  await expect(node(page, 'ADR-004/D1')).toHaveClass(/vs-selected/);
  await expect(node(page, 'ADR-004/D2')).not.toHaveClass(/vs-selected/);
  await expect(detail).toContainText('ADR-004/D1');
  expect(await transform(page)).toBe(first);

  // Forward: D2 as it was left, that is fitted, not as when it was selected.
  await page.goForward();
  await expect(node(page, 'ADR-004/D2')).toHaveClass(/vs-selected/);
  expect(await transform(page)).toBe(fitted);

  // Removing the selection changes the address without a new entry and without moving the view.
  await detail.getByRole('button', { name: 'Close' }).click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(detail).toHaveCount(0);
  expect(await transform(page)).toBe(fitted);
  await page.goBack();
  await expect(page).toHaveURL(/focus=ADR-004%2FD1/);
  await expect(node(page, 'ADR-004/D1')).toHaveClass(/vs-selected/);

  // D1 was selected starting from the view without selection: removing it goes back to that entry, instead of
  // leaving two equal ones, and Back leaves the view.
  await detail.getByRole('button', { name: 'Close' }).click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect(page).toHaveURL(/view=ADR-004/);
  await expect(detail).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/view=dir%3Arequirements/);
});

test('a click on the old view, while the new one arrives, does not enter the history', async ({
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
  await page.getByRole('button', { name: '← Back' }).click();
  await ready(page, 'dir:requirements');
  await expect(page).not.toHaveURL(/focus=/);
});

test('a view that does not exist does not leave the previous view drawn', async ({ page }) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  // A new place in the history, as a link or the Forward button would reach it.
  await page.evaluate(() => {
    history.pushState({ depth: 1 }, '', '?view=ADR-999');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText('View not found')).toBeVisible();
  await expect(graph(page)).toHaveCount(0);
});

test('while the new view arrives, the old view does not move to its element', async ({ page }) => {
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

test('if the layout worker does not load, the view reports it', async ({ page }) => {
  await page.context().route(/\/worker-[^/]*\.js$/, (route) => route.abort());
  await page.goto('/?view=ADR-004');
  await expect(graph(page)).toHaveAttribute('data-ready', 'error');
  await expect(page.getByText('Unable to lay out the view')).toBeVisible();
});

test('the wheel zooms around the pointer, Shift + wheel pans the view', async ({ page }) => {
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

test('the language switch goes to Italian, also in the node labels, and the choice stays', async ({
  page,
}) => {
  await page.goto('/?view=ADR-004');
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accepted');
  await page.getByText('IT', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(entry(page, 'Requisiti')).toBeVisible();
  await expect(entry(page, "Vista d'insieme")).toBeVisible();
  await expect(page.getByRole('button', { name: '← Indietro' })).toBeVisible();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accettato');
  await expect(node(page, 'ADR-004')).toContainText('decisioni');
  await page.reload();
  await ready(page, 'ADR-004');
  await expect(node(page, 'ADR-004')).toContainText('accettato');
  await page.getByText('EN', { exact: true }).click();
  await expect(entry(page, 'Overview')).toBeVisible();
});

test('the theme switch goes to the dark theme, also in the graph view, and the choice stays', async ({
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
  await page.getByTitle('Dark theme', { exact: true }).click();
  await expect(html).toHaveClass(/dark/);
  await expect.poll(fill).not.toBe(light);
  // The redrawn view stays where it was.
  await ready(page, 'ADR-004');
  expect(await transform(page)).toBe(before);
  await page.reload();
  await ready(page, 'ADR-004');
  await expect(html).toHaveClass(/dark/);
  // The system theme follows the browser preference.
  await page.getByTitle('System theme', { exact: true }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
  await expect.poll(fill).not.toBe(light);
});

test('the overview at the top; a folder with elements opens its view (Requirement 4.2)', async ({
  page,
}) => {
  await ready(page, 'dir:requirements');
  const views = page.locator('[role=treeitem] .entry[data-key^="view:"]');
  await expect(views).toHaveText([/Overview/]);
  await expect(page.locator('[role=treeitem].vs-last-view [data-key="view:all"]')).toBeAttached();
  // Folders have their icon; a file of elements the elements icon, with the colour of its type.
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

test('the file list is used by keyboard and filtered', async ({ page }) => {
  await ready(page, 'dir:requirements');
  const tree = page.getByRole('tree', { name: 'Project files' });
  const selected = tree.locator('[role=treeitem][aria-selected=true] > div > .entry');
  await expect(selected).toHaveAttribute('data-key', 'dir:requirements');

  // Left arrow closes the focused folder, right arrow reopens it.
  const adr = tree.locator('[role=treeitem]:has(> div > [data-key="dir:decisions"])');
  await tree.locator('[data-key="dir:decisions"]').click();
  await ready(page, 'dir:decisions');
  await expect(selected).toHaveAttribute('data-key', 'dir:decisions');
  await page.keyboard.press('ArrowLeft');
  await expect(adr).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ArrowRight');
  await expect(adr).toHaveAttribute('aria-expanded', 'true');

  // Right arrow enters the open folder, and Enter opens its first ADR; left arrow goes back to the folder.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await ready(page, 'ADR-001');
  await expect(selected).toHaveAttribute('data-key', /^file:decisions\/ADR-001-/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await ready(page, 'ADR-002');
  await page.keyboard.press('ArrowLeft');

  // With the folder closed, down arrow and Enter open the next folder's view.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await ready(page, 'dir:plans');
  await expect(selected).toHaveAttribute('data-key', 'dir:plans');

  // The filter shows only the matching entries, with the folders containing them open.
  await expect(adr).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('searchbox', { name: 'Filter files' }).fill('archyne');
  await expect(adr).toHaveAttribute('aria-expanded', 'true');
  await expect(entry(page, /^ADR-004 /)).toBeVisible();
  await expect(tree.locator('[data-key="file:proposal.md"]')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Filter files' }).fill('');
  await expect(tree.locator('[data-key="file:proposal.md"]')).toHaveCount(1);
});

test('the file list widens by dragging the handle, and the width stays', async ({ page }) => {
  await page.goto(`/?token=${TOKEN}`);
  const files = page.locator('aside.files');
  const handle = page.getByRole('separator', { name: 'File list width' });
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

  // With the keyboard, and a double click goes back to the initial width.
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await files.boundingBox())!.width).toBeCloseTo(widened - 16, 0);
  await handle.dblclick();
  await expect.poll(async () => (await files.boundingBox())!.width).toBeCloseTo(before, 0);
});
