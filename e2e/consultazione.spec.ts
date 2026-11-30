import { expect, test, type Page } from '@playwright/test';
import { TOKEN, WARNINGS } from '../playwright.config';

// Consultazione di spec/ (PLAN-1, tappa 5): vista documento, dettaglio, ricerca, filtri e avvisi (Requisiti 4.3, 10,
// 11 e 14).
const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);
const detail = (page: Page) => page.getByTestId('detail');
const documentView = (page: Page) => page.getByTestId('document');
const element = (page: Page, id: string) => documentView(page).locator(`[data-element="${id}"]`);

async function ready(page: Page, view: string) {
  await expect(graph(page)).toHaveAttribute('data-view', view);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

test.describe('su spec/', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/?token=${TOKEN}`);
    await ready(page, 'dir:requirements');
  });

  test("dal grafo al documento sullo stesso elemento, da un riferimento all'elemento citato, e di nuovo al grafo", async ({
    page,
  }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    await node(page, 'ADR-004/D2').click();
    await page.getByText('Documento', { exact: true }).click();
    await expect(page).toHaveURL(/mode=document.*focus=ADR-004%2FD2/);
    await expect(element(page, 'ADR-004/D2')).toHaveClass(/vs-target/);
    await expect(element(page, 'ADR-004/D2')).toBeInViewport();

    // Un riferimento nel testo apre il documento dell'elemento citato, nel punto in cui inizia.
    await element(page, 'ADR-004/D2')
      .locator('xpath=following-sibling::ul[1]')
      .locator('[data-ref="ADR-002/D3"]')
      .click();
    await expect(documentView(page)).toHaveAttribute('data-path', /ADR-002-/);
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);

    // Il comando accanto all'elemento lo mostra nella vista grafica, selezionato.
    await element(page, 'ADR-002/D3')
      .getByRole('button', { name: /Mostra nel grafo/ })
      .click();
    await ready(page, 'ADR-002');
    await expect(node(page, 'ADR-002/D3')).toHaveClass(/vs-selected/);
    await expect(detail(page)).toContainText('ADR-002/D3');

    // Indietro si torna al documento.
    await page.getByRole('button', { name: '← Indietro' }).click();
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);
  });

  test("tornando a un documento dall'editor dei diagrammi si ritrova il punto in cui lo si leggeva", async ({
    page,
  }) => {
    await page.goto('/?doc=requirements%2Fmodel.md');
    const third = page.locator('.vs-diagram').nth(2);
    await expect(third.locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
    // Il terzo diagramma un po' sotto il bordo alto, come lo si lascerebbe leggendo.
    await page.locator('app-document-view').evaluate((host) => {
      const block = host.querySelectorAll('.vs-diagram')[2]!;
      host.scrollTop += block.getBoundingClientRect().top - host.getBoundingClientRect().top - 150;
    });
    const top = async () => (await third.boundingBox())!.y;
    const before = await top();

    await third.getByRole('button', { name: 'Modifica' }).click();
    await expect(page).toHaveURL(/diagram=2&edit=1/);
    await expect(page.locator('app-diagram-editor iframe')).toBeVisible();

    await page.goBack();
    await expect(page).not.toHaveURL(/edit=1/);
    await expect(third.locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThan(2);

    // Ricaricando la pagina i diagrammi si disegnano di nuovo, dopo il testo, e cambiano l'altezza di ciò che precede
    // il punto: si resta comunque lì.
    const diagrams = await page.locator('.vs-diagram').count();
    // Senza la compensazione del browser (scroll anchoring), che non tutti i browser hanno: lo stile c'è prima che
    // la pagina si disegni.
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

    // Uno scorrimento senza rotella, clic o tasti (es. la ricerca del browser) è dell'utente: ridisegnando i
    // diagrammi in un altro tema, il documento non torna al punto di prima.
    const host = page.locator('app-document-view');
    await host.evaluate((h) => (h.scrollTop = 0));
    await page.getByTitle('Tema scuro', { exact: true }).click();
    await expect(page.locator('.vs-diagram[data-drawn^="dark"].vs-drawn')).toHaveCount(diagrams);
    await expect(page.locator('.vs-diagram-svg svg')).toHaveCount(diagrams, { timeout: 15000 });
    await page.waitForTimeout(300);
    expect(await host.evaluate((h) => h.scrollTop)).toBe(0);
  });

  test("dal documento al grafo si arriva sull'elemento che si sta leggendo", async ({ page }) => {
    await page.goto('/?view=ADR-004&mode=document&focus=ADR-004%2FD5');
    await expect(element(page, 'ADR-004/D5')).toBeInViewport();
    await page.getByText('Grafo', { exact: true }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-selected/);
  });

  test('il pannello di dettaglio porta agli elementi collegati e al documento', async ({
    page,
  }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    await node(page, 'ADR-004/D2').click();
    await expect(detail(page)).toContainText('Relazioni in uscita');
    await expect(detail(page).getByTestId('relations-outgoing')).toContainText('Citazione');

    // Un elemento della stessa vista si seleziona e si centra lì.
    await detail(page)
      .getByTestId('relations-outgoing')
      .getByRole('button', { name: 'ADR-004/D6', exact: true })
      .click();
    await expect(page).toHaveURL(/view=ADR-004&focus=ADR-004%2FD6/);
    await expect(node(page, 'ADR-004/D6')).toHaveClass(/vs-selected/);
    await expect(node(page, 'ADR-004/D6')).toBeInViewport();
    await expect(detail(page)).toContainText('Archyne viene dal fork del PO');

    // Un elemento di un altro documento apre la sua vista.
    await node(page, 'ADR-004/D2').click();
    await detail(page).getByRole('button', { name: 'ADR-002/D3', exact: true }).click();
    await ready(page, 'ADR-002');
    await expect(node(page, 'ADR-002/D3')).toHaveClass(/vs-selected/);

    // Dal pannello si apre il documento che contiene l'elemento.
    await detail(page).getByRole('button', { name: 'Apri nel documento' }).click();
    await expect(element(page, 'ADR-002/D3')).toHaveClass(/vs-target/);

    // Chiudendo il pannello si toglie la selezione.
    await page.getByText('Grafo', { exact: true }).click();
    await ready(page, 'ADR-002');
    await detail(page).getByRole('button', { name: 'Chiudi' }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(node(page, 'ADR-002/D3')).not.toHaveClass(/vs-selected/);
  });

  test('selezionare un nodo apre il pannello senza spostare la vista', async ({ page }) => {
    // Un nodo nella metà sinistra, che il pannello non copre.
    const target = node(page, 'Req-1');
    const center = async () => {
      const b = (await target.boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const before = await center();
    await target.click();
    await expect(detail(page)).toContainText('Req-1');
    await expect(target).toHaveClass(/vs-selected/);
    // Il bordo della selezione è più spesso: si confronta il centro.
    const after = await center();
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  });

  test('un nodo che il pannello coprirebbe resta visibile, anche dopo Indietro', async ({
    page,
  }) => {
    // Il nodo più a destra della vista: il pannello, che si apre a destra, lo coprirebbe.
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

    // Un altro nodo visibile, poi Indietro.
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

  test("tornando a un nodo con un'inquadratura in cui il pannello lo coprirebbe, la vista scorre", async ({
    page,
  }) => {
    // Il nodo più a destra della vista, che il pannello aperto coprirebbe.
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

    // Una voce della cronologia con il nodo e l'inquadratura di adesso, come la ritroverebbero Indietro o Avanti.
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

  test('il pannello di dettaglio si allarga con la maniglia, e la larghezza resta', async ({
    page,
  }) => {
    await page.goto('/?view=ADR-004&focus=ADR-004%2FD2');
    await ready(page, 'ADR-004');
    await expect(detail(page)).toContainText('ADR-004/D2');
    const handle = page.getByRole('separator', { name: 'Larghezza del pannello di dettaglio' });
    const width = async () => (await detail(page).boundingBox())!.width;
    const initial = await width();
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x - 150, box.y + 100, { steps: 5 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(initial + 140);
    const wide = await width();
    // Con le frecce: verso il pannello lo si restringe.
    await handle.press('ArrowRight');
    await expect.poll(width).toBeLessThan(wide);
    await page.reload();
    await ready(page, 'ADR-004');
    await expect.poll(width).toBeGreaterThan(initial + 100);
    // Il doppio clic torna alla larghezza iniziale.
    await handle.dblclick();
    await expect.poll(width).toBeCloseTo(initial, 0);
  });

  test('dalla vista di una cartella, il pannello apre la vista di un elemento interno', async ({
    page,
  }) => {
    await node(page, 'Req-3').click();
    await expect(detail(page)).toContainText('Req-3');
    await detail(page).getByRole('button', { name: 'Apri la sua vista' }).click();
    await ready(page, 'Req-3');
    await expect(node(page, 'Req-3')).toHaveClass(/vs-selected/);
  });

  test('la ricerca evidenzia i risultati nella vista e nei file, e apre un risultato', async ({
    page,
  }) => {
    await page.getByRole('combobox', { name: 'Cerca negli elementi' }).fill('archyne-render');
    const results = page.getByTestId('search-results');
    await expect(results).toContainText('ADR-004/D5');
    await expect(node(page, 'ADR-004')).toHaveClass(/vs-match/);
    await expect(node(page, 'Req-4')).not.toHaveClass(/vs-match/);
    await expect(
      page.getByRole('treeitem', { name: /^ADR-004 / }).getByRole('img', { name: /risultati/ }),
    ).toBeVisible();

    await results.getByRole('option', { name: /ADR-004\/D5/ }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-selected/);
    await expect(node(page, 'ADR-004/D5')).toHaveClass(/vs-match/);
    await expect(results).toHaveCount(0);
  });

  test('i filtri mostrano le citazioni e attenuano gli elementi esclusi, in tutte le viste', async ({
    page,
  }) => {
    await page.goto('/?view=ADR-004');
    await ready(page, 'ADR-004');
    const citations = page.locator('[data-testid=graph] [data-type="citation"]');
    await expect(citations).toHaveCount(0);
    await page.getByRole('button', { name: 'Filtri' }).click();
    await page.getByRole('checkbox', { name: 'Citazioni' }).click();
    await ready(page, 'ADR-004');
    await expect(citations.first()).toBeAttached();

    await page.getByRole('checkbox', { name: 'Requisiti', exact: true }).click();
    await ready(page, 'ADR-004');
    await expect(node(page, 'Req-15')).toHaveAttribute('opacity', '0.3');
    await expect(node(page, 'ADR-004')).not.toHaveAttribute('opacity', '0.3');
    await expect(page.getByRole('button', { name: /Filtri/ })).toContainText('2');

    // I filtri restano passando a un'altra vista.
    await page.keyboard.press('Escape');
    await page
      .getByRole('treeitem', { name: /^ADR-002 / })
      .locator('.entry')
      .first()
      .click();
    await ready(page, 'ADR-002');
    await expect(citations.first()).toBeAttached();

    await page.getByRole('button', { name: /Filtri/ }).click();
    await page.getByRole('button', { name: 'Ripristina' }).click();
    await ready(page, 'ADR-002');
    await expect(citations).toHaveCount(0);
  });
});

test.describe('su un progetto con avvisi', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${WARNINGS}/?token=${TOKEN}`);
    await ready(page, 'doc:requirements.md');
  });

  test("l'elenco degli avvisi porta all'elemento coinvolto o al punto del documento", async ({
    page,
  }) => {
    const button = page.getByRole('button', { name: /avvisi/ });
    await expect(button).toContainText('4 avvisi');
    await button.click();
    const list = page.getByTestId('warnings');
    await expect(list).toContainText('Nessun ADR trovato nella cartella delle specifiche');
    await expect(list).toContainText('Stato non riconosciuto: "boh"');

    // Un avviso con un elemento porta all'elemento, con il dettaglio e i suoi avvisi.
    await list.getByRole('button', { name: /Req-9 non esiste/ }).click();
    await ready(page, 'doc:requirements.md');
    await expect(node(page, 'Req-1')).toHaveClass(/vs-selected/);
    await expect(detail(page)).toContainText('Req-9 non esiste: il riferimento non è risolto');

    // Un avviso senza elemento porta alla sua riga nel documento.
    await button.click();
    await list.getByRole('button', { name: /"Note libere" non è il titolo/ }).click();
    await expect(page).toHaveURL(/mode=document.*line=9/);
    await expect(documentView(page).locator('[data-line="9"]')).toHaveClass(/vs-target/);
  });

  test('tornando a un documento si ritrova il punto anche vicino o dentro una sezione a scomparsa', async ({
    page,
  }) => {
    await page.goto(`${WARNINGS}/?doc=spec%2Flettura.md`);
    const host = page.locator('app-document-view');
    const details = documentView(page).locator('details');
    const away = async () => {
      await page
        .getByRole('treeitem', { name: /Requisiti/ })
        .locator('.entry')
        .first()
        .click();
      await ready(page, 'doc:requirements.md');
      await page.goBack();
      await expect(documentView(page)).toBeVisible();
    };
    /** Porta un blocco a `at` pixel dal bordo alto della vista. */
    const scrollTo = (selector: string, at: number) =>
      host.evaluate(
        (h, { selector, at }) => {
          const el = h.querySelector(selector)!;
          h.scrollTop += el.getBoundingClientRect().top - h.getBoundingClientRect().top - at;
        },
        { selector, at },
      );
    const y = async (text: string) => (await documentView(page).getByText(text).boundingBox())!.y;

    // La sezione chiusa appena sotto il bordo alto: il punto non è un paragrafo nascosto nella sezione.
    await expect(details).toBeVisible();
    await scrollTo('details', -5);
    const summary = details.locator('summary');
    const before = (await summary.boundingBox())!.y;
    await away();
    await expect(details).not.toHaveAttribute('open');
    await expect
      .poll(async () => Math.abs((await summary.boundingBox())!.y - before))
      .toBeLessThan(2);

    // Dentro la sezione aperta: tornandoci, la sezione (chiusa nel documento disegnato di nuovo) si riapre.
    await summary.click();
    await expect(details).toHaveAttribute('open');
    await scrollTo('details p:nth-of-type(5)', 30);
    const inside = await y('Dentro 5:');
    await away();
    await expect(details).toHaveAttribute('open');
    await expect.poll(async () => Math.abs((await y('Dentro 5:')) - inside)).toBeLessThan(2);
  });

  test("gli avvisi sono nella lingua dell'interfaccia", async ({ page }) => {
    await page.getByText('EN', { exact: true }).click();
    await page.getByRole('button', { name: /warnings/ }).click();
    await expect(page.getByTestId('warnings')).toContainText('Unrecognized status: "boh"');
    await expect(page.getByTestId('warnings')).toContainText('No ADRs found');
  });
});
