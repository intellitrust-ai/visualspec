import { expect, test, type Page } from '@playwright/test';
import { TOKEN, WARNINGS } from '../playwright.config';

// Browsing spec/ (PLAN-1, stage 5): document view, detail, search, filters and warnings (Requirements 4.3, 10, 11 and
// 14).
const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);
const detail = (page: Page) => page.getByTestId('detail');
const documentView = (page: Page) => page.getByTestId('document');
const element = (page: Page, id: string) => documentView(page).locator(`[data-element="${id}"]`);

async function ready(page: Page, view: string) {
  await expect(graph(page)).toHaveAttribute('data-view', view);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

test.describe('on spec/', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/?token=${TOKEN}`);
    await ready(page, 'dir:requirements');
  });

  test('from the graph to the document on the same element, from a reference to the cited element, and back to the graph', async ({
    page,
  }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    await node(page, 'ADR-004/D2').click();
    await page.getByText('Document', { exact: true }).click();
    await expect(page).toHaveURL(/mode=document.*focus=ADR-004%2FD2/);
    await expect(element(page, 'ADR-004/D2')).toHaveClass(/vs-target/);
    await expect(element(page, 'ADR-004/D2')).toBeInViewport();

    // A reference in the text opens the cited element's document, at the point where it starts.
    await element(page, 'ADR-004/D2')
      .locator('xpath=following-sibling::ul[1]')
      .locator('[data-ref="ADR-002/D3"]')
      .click();
    await expect(documentView(page)).toHaveAttribute('data-path', /ADR-002-/);
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);

    // The command beside the element shows it in the graph view, selected.
    await element(page, 'ADR-002/D3')
      .getByRole('button', { name: /Show in the graph/ })
      .click();
    await ready(page, 'ADR-002');
    await expect(node(page, 'ADR-002/D3')).toHaveClass(/vs-selected/);
    await expect(detail(page)).toContainText('ADR-002/D3');

    // Back returns to the document.
    await page.getByRole('button', { name: '← Back' }).click();
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);
  });

  test('going back to a document from the diagram editor finds the point where it was being read', async ({
    page,
  }) => {
    await page.goto('/?doc=requirements%2Fmodel.md');
    const third = page.locator('.vs-diagram').nth(2);
    await expect(third.locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
    // The third diagram a little below the top edge, as one would leave it while reading.
    await page.locator('app-document-view').evaluate((host) => {
      const block = host.querySelectorAll('.vs-diagram')[2]!;
      host.scrollTop += block.getBoundingClientRect().top - host.getBoundingClientRect().top - 150;
    });
    const top = async () => (await third.boundingBox())!.y;
    const before = await top();

    await third.getByRole('button', { name: 'Edit' }).click();
    await expect(page).toHaveURL(/diagram=2&edit=1/);
    await expect(page.locator('app-diagram-editor iframe')).toBeVisible();

    await page.goBack();
    await expect(page).not.toHaveURL(/edit=1/);
    await expect(third.locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThan(2);

    // Reloading the page the diagrams are drawn again, after the text, and change the height of what precedes the
    // point: it stays there anyway.
    const diagrams = await page.locator('.vs-diagram').count();
    // Without the browser's compensation (scroll anchoring), which not all browsers have: the style is there before
    // the page is drawn.
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = 'app-document-view { overflow-anchor: none; }';
        document.head.append(style);
      }),
    );
    await page.reload();
    await expect(page.locator('.vs-diagram-svg svg')).toHaveCount(diagrams, { timeout: 15000 });
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThan(2);

    // A scroll without wheel, click or keys (e.g. the browser's find) is the user's: redrawing the diagrams in another
    // theme, the document does not go back to the previous point.
    const host = page.locator('app-document-view');
    await host.evaluate((h) => (h.scrollTop = 0));
    await page.getByTitle('Dark theme', { exact: true }).click();
    await expect(page.locator('.vs-diagram[data-drawn^="dark"].vs-drawn')).toHaveCount(diagrams);
    await expect(page.locator('.vs-diagram-svg svg')).toHaveCount(diagrams, { timeout: 15000 });
    await page.waitForTimeout(300);
    expect(await host.evaluate((h) => h.scrollTop)).toBe(0);
  });

  test('from the document to the graph one arrives on the element being read', async ({ page }) => {
    await page.goto('/?view=ADR-004&mode=document&focus=ADR-004%2FD5');
    await expect(element(page, 'ADR-004/D5')).toBeInViewport();
    await page.getByText('Graph', { exact: true }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-selected/);
  });

  test('the detail panel leads to the linked elements and to the document', async ({ page }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    await node(page, 'ADR-004/D2').click();
    await expect(detail(page)).toContainText('Outgoing relations');
    await expect(detail(page).getByTestId('relations-outgoing')).toContainText('Citation');

    // An element of the same view is selected and centred there.
    await detail(page)
      .getByTestId('relations-outgoing')
      .getByRole('button', { name: 'ADR-004/D6', exact: true })
      .click();
    await expect(page).toHaveURL(/view=ADR-004&focus=ADR-004%2FD6/);
    await expect(node(page, 'ADR-004/D6')).toHaveClass(/vs-selected/);
    await expect(node(page, 'ADR-004/D6')).toBeInViewport();
    await expect(detail(page)).toContainText('Archyne viene dai pacchetti del progetto originale');

    // An element of another document opens its view.
    await node(page, 'ADR-004/D2').click();
    await detail(page).getByRole('button', { name: 'ADR-002/D3', exact: true }).click();
    await ready(page, 'ADR-002');
    await expect(node(page, 'ADR-002/D3')).toHaveClass(/vs-selected/);

    // From the panel the document holding the element opens.
    await detail(page).getByRole('button', { name: 'Open in the document' }).click();
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);

    // Closing the panel removes the selection.
    await page.getByText('Graph', { exact: true }).click();
    await ready(page, 'ADR-002');
    await detail(page).getByRole('button', { name: 'Close' }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(node(page, 'ADR-002/D3')).not.toHaveClass(/vs-selected/);
  });

  test('selecting a node opens the panel without moving the view', async ({ page }) => {
    // A node in the left half, which the panel does not cover.
    const target = node(page, 'Req-1');
    const center = async () => {
      const b = (await target.boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const before = await center();
    await target.click();
    await expect(detail(page)).toContainText('Req-1');
    await expect(target).toHaveClass(/vs-selected/);
    // The selection border is thicker: the centre is compared.
    const after = await center();
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  });

  test('a node the panel would cover stays visible, also after Back', async ({ page }) => {
    // The rightmost node of the view: the panel, which opens on the right, would cover it.
    const id = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll(
          '[data-testid=graph] [data-element-type]:not([data-external])',
        ),
      ];
      const right = (e: Element) => e.getBoundingClientRect().right;
      const canvas = document.querySelector('[data-testid=graph]')!.getBoundingClientRect();
      return nodes
        .filter((e) => right(e) <= canvas.right)
        .sort((a, b) => right(b) - right(a))[0]!
        .getAttribute('model-id')!;
    });
    const target = node(page, id);
    await target.click();
    await expect(detail(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`focus=${encodeURIComponent(id)}`));
    const panel = (await detail(page).boundingBox())!;
    await expect
      .poll(async () => (await target.boundingBox())!.x + (await target.boundingBox())!.width)
      .toBeLessThanOrEqual(panel.x);

    // Another visible node, then Back.
    const other = await page.evaluate(
      ({ id, limit }) => {
        const canvas = document.querySelector('[data-testid=graph]')!.getBoundingClientRect();
        return [
          ...document.querySelectorAll(
            '[data-testid=graph] [data-element-type]:not([data-external])',
          ),
        ]
          .find((e) => {
            const b = e.getBoundingClientRect();
            return e.getAttribute('model-id') !== id && b.left > canvas.left && b.right < limit;
          })!
          .getAttribute('model-id')!;
      },
      { id, limit: panel.x },
    );
    await node(page, other).click();
    await expect(page).toHaveURL(new RegExp(`focus=${encodeURIComponent(other)}`));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`focus=${encodeURIComponent(id)}`));
    await expect(target).toHaveClass(/vs-selected/);
    expect(
      (await target.boundingBox())!.x + (await target.boundingBox())!.width,
    ).toBeLessThanOrEqual(panel.x);
  });

  test('going back to a node with a frame in which the panel would cover it, the view scrolls', async ({
    page,
  }) => {
    // The rightmost node of the view, which the open panel would cover.
    const id = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid=graph]')!.getBoundingClientRect();
      const right = (e: Element) => e.getBoundingClientRect().right;
      return [
        ...document.querySelectorAll(
          '[data-testid=graph] [data-element-type]:not([data-external])',
        ),
      ]
        .filter((e) => right(e) <= canvas.right)
        .sort((a, b) => right(b) - right(a))[0]!
        .getAttribute('model-id')!;
    });
    await node(page, 'Req-1').click();
    const panel = (await detail(page).boundingBox())!;
    const target = node(page, id);
    const right = async () => (await target.boundingBox())!.x + (await target.boundingBox())!.width;
    expect(await right()).toBeGreaterThan(panel.x);

    // A history entry with the node and the current frame, as Back or Forward would find it.
    await page.evaluate((id) => {
      const state = history.state as { depth: number; viewport?: unknown };
      history.pushState(
        { depth: state.depth + 1, viewport: state.viewport },
        '',
        `?view=dir:requirements&focus=${encodeURIComponent(id)}`,
      );
      dispatchEvent(new PopStateEvent('popstate'));
    }, id);
    await expect(target).toHaveClass(/vs-selected/);
    expect(await right()).toBeLessThanOrEqual(panel.x);
  });

  test('the detail panel widens with the handle, and the width stays', async ({ page }) => {
    await page.goto('/?view=ADR-004&focus=ADR-004%2FD2');
    await ready(page, 'ADR-004');
    await expect(detail(page)).toContainText('ADR-004/D2');
    const handle = page.getByRole('separator', { name: 'Detail panel width' });
    const width = async () => (await detail(page).boundingBox())!.width;
    const initial = await width();
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x - 150, box.y + 100, { steps: 5 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(initial + 140);
    const wide = await width();
    // With the arrows: towards the panel it narrows.
    await handle.press('ArrowRight');
    await expect.poll(width).toBeLessThan(wide);
    await page.reload();
    await ready(page, 'ADR-004');
    await expect.poll(width).toBeGreaterThan(initial + 100);
    // A double click goes back to the initial width.
    await handle.dblclick();
    await expect.poll(width).toBeCloseTo(initial, 0);
  });

  test('from a folder view, the panel opens the view of an internal element', async ({ page }) => {
    await node(page, 'Req-3').click();
    await expect(detail(page)).toContainText('Req-3');
    await detail(page).getByRole('button', { name: 'Open its view' }).click();
    await ready(page, 'Req-3');
    await expect(node(page, 'Req-3')).toHaveClass(/vs-selected/);
  });

  test('search highlights the results in the view and in the files, and opens a result', async ({
    page,
  }) => {
    await page.getByRole('combobox', { name: 'Search the elements' }).fill('archyne-render');
    const results = page.getByTestId('search-results');
    await expect(results).toContainText('ADR-004/D5');
    await expect(node(page, 'ADR-004')).toHaveClass(/vs-match/);
    await expect(node(page, 'Req-4')).not.toHaveClass(/vs-match/);
    await expect(
      page.getByRole('treeitem', { name: /^ADR-004 / }).getByRole('img', { name: /results/ }),
    ).toBeVisible();

    await results.getByRole('option', { name: /ADR-004\/D5/ }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-selected/);
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-match/);
    await expect(results).toHaveCount(0);
  });

  test('filters show citations and dim the excluded elements, in all views', async ({ page }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    const citations = page.locator('[data-testid=graph] [data-type="citation"]');
    await expect(citations).toHaveCount(0);
    await page.getByRole('button', { name: 'Filters' }).click();
    await page.getByRole('checkbox', { name: 'Citations' }).click();
    await ready(page, 'ADR-004');
    await expect(citations.first()).toBeAttached();

    await page.getByRole('checkbox', { name: 'Requirements', exact: true }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'Req-15')).toHaveAttribute('opacity', '0.3');
    await expect(node(page, 'ADR-004')).not.toHaveAttribute('opacity', '0.3');
    await expect(page.getByRole('button', { name: /Filters/ })).toContainText('2');

    // The filters stay when moving to another view.
    await page.keyboard.press('Escape');
    await page
      .getByRole('treeitem', { name: /^ADR-002 / })
      .locator('.entry')
      .first()
      .click();
    await ready(page, 'ADR-002');
    await expect(citations.first()).toBeAttached();

    await page.getByRole('button', { name: /Filters/ }).click();
    await page.getByRole('button', { name: 'Reset' }).click();
    await ready(page, 'ADR-002');
    await expect(citations).toHaveCount(0);
  });
});

test.describe('on a project with warnings', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${WARNINGS}/?token=${TOKEN}`);
    await ready(page, 'doc:requirements.md');
  });

  test('the warning list leads to the element involved or to the point of the document', async ({
    page,
  }) => {
    const button = page.getByRole('button', { name: /warnings/ });
    await expect(button).toContainText('4 warnings');
    await button.click();
    const list = page.getByTestId('warnings');
    await expect(list).toContainText('No ADRs found in the specification folder');
    await expect(list).toContainText('Unrecognized status: "boh"');

    // A warning with an element leads to the element, with the detail and its warnings.
    await list.getByRole('button', { name: /Req-9 does not exist/ }).click();
    await ready(page, 'doc:requirements.md');
    await expect(node(page, 'Req-1')).toHaveClass(/vs-selected/);
    await expect(detail(page)).toContainText('Req-9 does not exist: the reference is unresolved');

    // A warning without an element leads to its line in the document.
    await button.click();
    await list.getByRole('button', { name: /"Note libere" is not the heading/ }).click();
    await expect(page).toHaveURL(/mode=document.*line=9/);
    await expect(documentView(page).locator('[data-line="9"]')).toHaveClass(/vs-target/);
  });

  test('going back to a document finds the point also near or inside a collapsible section', async ({
    page,
  }) => {
    await page.goto(`${WARNINGS}/?doc=spec%2Flettura.md`);
    const host = page.locator('app-document-view');
    const details = documentView(page).locator('details');
    const away = async () => {
      await page
        .getByRole('treeitem', { name: /Requisiti/ }) // the document's title
        .locator('.entry')
        .first()
        .click();
      await ready(page, 'doc:requirements.md');
      await page.goBack();
      await expect(documentView(page)).toBeVisible();
    };
    /** Takes a block to `at` pixels from the top edge of the view. */
    const scrollTo = (selector: string, at: number) =>
      host.evaluate(
        (h, { selector, at }) => {
          const el = h.querySelector(selector)!;
          h.scrollTop += el.getBoundingClientRect().top - h.getBoundingClientRect().top - at;
        },
        { selector, at },
      );
    const y = async (text: string) => (await documentView(page).getByText(text).boundingBox())!.y;

    // The closed section just below the top edge: the point is not a paragraph hidden in the section.
    await expect(details).toBeVisible();
    await scrollTo('details', -5);
    const summary = details.locator('summary');
    const before = (await summary.boundingBox())!.y;
    await away();
    await expect(details).not.toHaveAttribute('open');
    await expect
      .poll(async () => Math.abs((await summary.boundingBox())!.y - before))
      .toBeLessThan(2);

    // Inside the open section: going back there, the section (closed in the redrawn document) reopens.
    await summary.click();
    await expect(details).toHaveAttribute('open');
    await scrollTo('details p:nth-of-type(5)', 30);
    const inside = await y('Dentro 5:');
    await away();
    await expect(details).toHaveAttribute('open');
    await expect.poll(async () => Math.abs((await y('Dentro 5:')) - inside)).toBeLessThan(2);
  });

  test('the warnings are in the interface language, also in Italian (Requirement 18)', async ({
    page,
  }) => {
    await page.getByText('IT', { exact: true }).click();
    await page.getByRole('button', { name: /avvisi/ }).click();
    await expect(page.getByTestId('warnings')).toContainText('Stato non riconosciuto: "boh"');
    await expect(page.getByTestId('warnings')).toContainText('Nessun ADR trovato');
  });
});
