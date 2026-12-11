import { expect, test, type Page } from '@playwright/test';
import type { View } from '@visualspec/protocol';
import { SAFE, SYNTHETIC, TOKEN } from '../playwright.config';

/**
 * Performance check of PLAN-1 stages 4 and 5 (Requirement 16; ADR-003 D2, ADR-005 D3): the most linked node of the
 * synthetic graph (300 requirements, 50 ADRs) is dragged in the overview, with the node selected and its detail panel
 * open, and the frames are counted.
 * The target is 60 per second; the test threshold is lower to tolerate slow machines, and can be changed with
 * VISUALSPEC_MIN_FPS. The measure is reported in the test annotations.
 * With SAFE_DOCS (playwright.config.ts) the same measure is also taken on that project's documents, in the overview
 * and in the decisions folder view (PLAN-1, stage 8).
 */
const MIN_FPS = Number(process.env['VISUALSPEC_MIN_FPS'] ?? 45);

const CASES = [
  { name: 'of the large graph', base: SYNTHETIC, view: 'all' },
  ...(SAFE
    ? [
        { name: 'of the SAFE documents, overview', base: SAFE, view: 'all' },
        { name: 'of the SAFE documents, decisions view', base: SAFE, view: 'dir:decisions' },
      ]
    : []),
];

for (const c of CASES)
  test(`dragging the most linked node ${c.name} stays smooth`, async ({ page }) => {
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
  // The node arrives selected: the detail panel is open during the drag.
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
    type: 'performance',
    description:
      `node ${hub} with ${links} links, ${view.nodes.length} nodes and ${view.links.length} links; ` +
      `first drawing ${Math.round(firstDraw)} ms; drag ${fps.toFixed(1)} frames/s, ` +
      `longest frame ${worst.toFixed(1)} ms`,
  });
  console.log(test.info().annotations.at(-1)!.description);
  // The node really moved.
  const moved = (await page.locator(`[model-id="${hub}"]`).boundingBox())!;
  expect(moved.x - box.x).toBeGreaterThan(100);
  expect(fps).toBeGreaterThanOrEqual(MIN_FPS);
}
