import DOMPurify from 'dompurify';

/**
 * Disegna un diagramma Mermaid come SVG, per la vista documento (ADR-004 D5): con `archyne-render`, che usa le
 * posizioni e gli snodi salvati da archyne nei commenti `%% graph:...`; per i tipi che non sa disegnare (es. i
 * diagrammi dei requisiti SysML) o se non riesce, con Mermaid, senza le posizioni salvate. Le librerie si caricano solo
 * quando serve: un documento senza diagrammi non le scarica. L'SVG è ripulito come l'HTML dei documenti.
 */
export async function drawDiagram(code: string): Promise<string> {
  let svg: string;
  try {
    const { render } = await import('archyne-render/mermaid');
    ({ svg } = await render(code, { theme: 'light', background: false }));
  } catch {
    svg = await drawWithMermaid(code);
  }
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true, html: true },
    // Mermaid scrive le etichette dentro `foreignObject`.
    ADD_TAGS: ['foreignObject'],
  });
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined;
let nextId = 0;

async function drawWithMermaid(code: string): Promise<string> {
  mermaidReady ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
    return mermaid;
  });
  const mermaid = await mermaidReady;
  const { svg } = await mermaid.render(`vs-mermaid-${nextId++}`, code);
  return svg;
}
