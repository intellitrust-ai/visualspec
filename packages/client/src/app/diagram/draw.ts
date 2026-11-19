import DOMPurify from 'dompurify';

/**
 * Disegna un diagramma Mermaid come SVG, per la vista documento (ADR-004 D5): con `archyne-render`, che usa le
 * posizioni e gli snodi salvati da archyne nei commenti `%% graph:...`; per i tipi che non sa disegnare o se non
 * riesce, con Mermaid, senza le posizioni salvate. Le librerie si caricano solo
 * quando serve: un documento senza diagrammi non le scarica. L'SVG è ripulito come l'HTML dei documenti. `dark` è il
 * tema scuro dell'interfaccia (Requisito 19).
 */
export async function drawDiagram(code: string, dark = false): Promise<string> {
  let svg: string;
  try {
    const { render } = await import('archyne-render/mermaid');
    ({ svg } = await render(code, { theme: dark ? 'dark' : 'light', background: false }));
  } catch {
    svg = await drawWithMermaid(code, dark);
  }
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true, html: true },
    // Mermaid scrive le etichette dentro `foreignObject`.
    ADD_TAGS: ['foreignObject'],
  });
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined;
let nextId = 0;

async function drawWithMermaid(code: string, dark: boolean): Promise<string> {
  mermaidReady ??= import('mermaid').then(({ default: mermaid }) => mermaid);
  const mermaid = await mermaidReady;
  // Il tema di Mermaid è globale: lo si imposta a ogni disegno, che può essere in un tema diverso dal precedente.
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: dark ? 'dark' : 'default',
  });
  const { svg } = await mermaid.render(`vs-mermaid-${nextId++}`, code);
  return svg;
}
