// The reading kit: the target of relative links, shared by all formats.

/** The path, relative to the project, of the file a relative link points to; `undefined` if it is not relative. */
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
      if (!dir.length) return undefined; // outside the project
      dir.pop();
    } else dir.push(seg);
  }
  return dir.join('/');
}
