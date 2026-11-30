// Il kit di lettura: la destinazione dei link relativi, comune a tutti i formati.

/** Il percorso, relativo al progetto, del file indicato da un link relativo; `undefined` se non è relativo. */
export function relativeFile(from: string, href: string): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//') || href.startsWith('#')) {
    return undefined;
  }
  const pathPart = href.split('#')[0]!.split('?')[0]!;
  if (!pathPart) return undefined;
  const dir = pathPart.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const s of pathPart.split('/')) {
    let seg: string;
    try {
      seg = decodeURIComponent(s);
    } catch {
      seg = s;
    }
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!dir.length) return undefined; // fuori dal progetto
      dir.pop();
    } else dir.push(seg);
  }
  return dir.join('/');
}

/**
 * Un link relativo a un file markdown, come riferimento per percorso (ADR-012 D5): il percorso del file, relativo al
 * progetto, con l'ancora dopo `#` se c'è; `undefined` per gli altri link.
 */
export function fileLink(from: string, href: string): string | undefined {
  const file = relativeFile(from, href);
  if (!file || !file.toLowerCase().endsWith('.md')) return undefined;
  const hash = href.indexOf('#');
  let anchor = hash < 0 ? '' : href.slice(hash + 1);
  try {
    anchor = decodeURIComponent(anchor);
  } catch {
    // l'ancora resta com'è scritta
  }
  return anchor ? `${file}#${anchor}` : file;
}

/** Il file e l'ancora di un riferimento per percorso (`fileLink`). */
export function splitFileLink(target: string): { path: string; anchor: string } {
  const hash = target.indexOf('#');
  return hash < 0
    ? { path: target, anchor: '' }
    : { path: target.slice(0, hash), anchor: target.slice(hash + 1) };
}
