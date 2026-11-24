import type { LineScanner } from '../../kit/inline';
import { relativeFile } from '../../kit/links';
import type { DocumentContent } from '../../model/types';
import type { ReferenceScanner } from '../adapter';
import { capabilityId, normalizeName } from './ids';
import type { OsDocument } from './types';

/** Dove è scritto un link: il documento, il suo tipo e la sua capability. */
type Where = Pick<OsDocument, 'path' | 'type' | 'capability'>;

const SPEC_FILE = /(?:^|\/)openspec\/specs\/(.+)\/spec\.md$/;

/**
 * La destinazione di un link (ADR-014 D5): la capability se il link punta alla sua `spec.md`, il requisito se
 * l'ancora è il suo nome normalizzato. L'ancora che GitHub dà al titolo (`#requirement-user-login`) vale come il nome.
 * `from` è il documento in cui è scritto il link; un'ancora da sola indica un requisito della stessa capability.
 */
export function linkTarget(from: Where, href: string): string | undefined {
  const hash = href.indexOf('#');
  const anchor = hash < 0 ? '' : decoded(href.slice(hash + 1));
  let capability: string | undefined;
  if (href.startsWith('#')) {
    if (from.type !== 'capability') return undefined;
    capability = from.capability;
  } else {
    const file = relativeFile(from.path, href);
    capability = file === undefined ? undefined : SPEC_FILE.exec(file)?.[1];
  }
  if (capability === undefined) return undefined;
  const id = capabilityId(capability);
  const name = normalizeName(anchor).replace(/^requirement-/, '');
  return name ? `${id}#${name}` : id;
}

function decoded(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** OpenSpec non ha identificatori da scrivere nel testo: i riferimenti sono solo link (ADR-014 D5). */
export const scannerOf = (where: Where): LineScanner => ({
  identifiers: () => [],
  link: (href) => linkTarget(where, href),
});

/** Il riconoscimento dei riferimenti in un documento letto: lo stesso in ogni riga. */
export function documentScanner(document: DocumentContent): ReferenceScanner {
  const scanner = scannerOf(document as OsDocument);
  return { at: () => scanner };
}
