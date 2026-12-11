import DOMPurify from 'dompurify';

/**
 * Draws a Mermaid diagram as SVG, for the document view (ADR-004 D5): with `archyne-render`, which uses the positions
 * and vertices archyne saved in the `%% graph:...` comments; for the types it cannot draw or if it fails, with
 * Mermaid, without the saved positions. The libraries are loaded only when needed: a document without diagrams does
 * not download them. The SVG is cleaned like the documents' HTML. `dark` is the interface's dark theme
 * (Requirement 19).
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
    // Mermaid writes the labels inside `foreignObject`.
    ADD_TAGS: ['foreignObject'],
  });
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined;
let nextId = 0;

async function drawWithMermaid(code: string, dark: boolean): Promise<string> {
  mermaidReady ??= import('mermaid').then(({ default: mermaid }) => mermaid);
  const mermaid = await mermaidReady;
  // Mermaid's theme is global: it is set at every drawing, which may be in a different theme from the previous one.
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: dark ? 'dark' : 'default',
  });
  const { svg } = await mermaid.render(`vs-mermaid-${nextId++}`, code);
  return svg;
}
