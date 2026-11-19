import { expect, test, type Page } from '@playwright/test';
import type { View } from '@visualspec/protocol';
import { SAFE, SYNTHETIC, TOKEN } from '../playwright.config';

/**
 * Controllo delle prestazioni delle tappe 4 e 5 di PLAN-1 (Requisito 16; ADR-003 D2, ADR-005 D3): si trascina il nodo
 * più collegato del grafo sintetico (300 requisiti, 50 ADR) nella vista d'insieme, con il nodo selezionato e il suo
 * pannello di dettaglio aperto, e si contano i fotogrammi.
 * L'obiettivo è 60 al secondo; la soglia del test è più bassa per tollerare macchine lente, e si può cambiare con
 * VISUALSPEC_MIN_FPS. La misura è riportata nelle annotazioni del test.
 * Con SAFE_DOCS (playwright.config.ts) la stessa misura si fa anche sui documenti di quel progetto, nella vista
 * d'insieme e in quella di tutte le decisioni (PLAN-1, tappa 8).
 */
const MIN_FPS = Number(process.env['VISUALSPEC_MIN_FPS'] ?? 45);

const CASES = [
  { name: 'del grafo grande', base: SYNTHETIC, view: 'all' },
  ...(SAFE
    ? [
        { name: "dei documenti di SAFE, vista d'insieme", base: SAFE, view: 'all' },
        { name: 'dei documenti di SAFE, vista delle decisioni', base: SAFE, view: 'decisions' },
      ]
    : []),
];

for (const c of CASES)
  test(`trascinare il nodo più collegato ${c.name} resta fluido`, async ({ page }) => {
    await measure(page, c.base, c.view);
  });

async function measure(page: Page, base: string, viewId: string) {
  test.setTimeout(120_000);
  await page.goto(`${base}/?token=${TOKEN}`);
  const view = (await (await page.request.get(`${base}/api/view?id=${viewId}`)).json()) as View;
  const degree = new Map<string, number>();
  for (const l of view.links) {
    degree.set(l.from, (degree.get(l.from) ?? 0) + 1);
    degree.set(l.to, (degree.get(l.to) ?? 0) + 1);
  }
  const [hub, links] = [...degree].sort((a, b) => b[1] - a[1])[0]!;

  const start = performance.now();
  await page.goto(`${base}/?view=${viewId}&focus=${encodeURIComponent(hub)}`);
  const graph = page.getByTestId('graph');
  await expect(graph).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const firstDraw = performance.now() - start;
  // Il nodo arriva selezionato: il pannello di dettaglio è aperto durante il trascinamento.
  await expect(page.getByTestId('detail')).toContainText(hub);

  const box = (await page.locator(`[model-id="${hub}"]`).boundingBox())!;
  const x = box.x + 20;
  const y = box.y + 10;
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    const tick = (t: number) => {
      w.__frames.push(t);
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 120; i++) await page.mouse.move(x + i * 3, y + Math.sin(i / 10) * 40);
  await page.mouse.up();
  const frames = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__stop = true;
    return w.__frames;
  });

  const duration = frames.at(-1)! - frames[0]!;
  const fps = ((frames.length - 1) * 1000) / duration;
  const intervals = frames.slice(1).map((t, i) => t - frames[i]!);
  const worst = Math.max(...intervals);
  test.info().annotations.push({
    type: 'prestazioni',
    description:
      `nodo ${hub} con ${links} collegamenti, ${view.nodes.length} nodi e ${view.links.length} collegamenti; ` +
      `primo disegno ${Math.round(firstDraw)} ms; trascinamento ${fps.toFixed(1)} fotogrammi/s, ` +
      `fotogramma più lungo ${worst.toFixed(1)} ms`,
  });
  console.log(test.info().annotations.at(-1)!.description);
  // Il nodo si è spostato davvero.
  const moved = (await page.locator(`[model-id="${hub}"]`).boundingBox())!;
  expect(moved.x - box.x).toBeGreaterThan(100);
  expect(fps).toBeGreaterThanOrEqual(MIN_FPS);
}
