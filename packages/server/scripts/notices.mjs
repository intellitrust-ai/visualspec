// Il file delle licenze e delle note sulle terze parti del pacchetto pubblicato (ADR-009 D2).
//
// Raccoglie tre parti:
// - le librerie riunite nel file del server, ricavate dal metafile di esbuild;
// - le librerie del client, dal file `3rdpartylicenses.txt` che la build di Angular scrive accanto al client, più le
//   parti che quel file non vede (il CSS generato da Tailwind, il codice copiato di Spartan UI, le icone di Lucide);
// - l'applicazione di archyne, che ha già le sue note: il file vi rimanda.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

/** Il nome del pacchetto e la sua cartella da un percorso dentro node_modules (l'ultimo node_modules conta). */
function packageOf(path) {
  const m = /^(.*node_modules\/)((?:@[^/]+\/)?[^/]+)\//.exec(path.replaceAll('\\', '/'));
  return m ? { name: m[2], dir: m[1] + m[2] } : undefined;
}

function sourceUrl(pkg) {
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  if (!repo) return pkg.homepage;
  const short = /^(?:github:)?([\w-]+\/[\w.-]+)$/.exec(repo);
  if (short) return `https://github.com/${short[1]}`;
  return repo
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/\.git$/, '');
}

/** Nome, versione, licenza, sorgente e testo della licenza del pacchetto nella cartella `dir`. */
function describe(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const file = readdirSync(dir).find((f) => LICENSE_FILE.test(f));
  const text = file ? readFileSync(join(dir, file), 'utf8').trim() : undefined;
  // Senza il campo license (es. khroma) si riconosce la licenza MIT dalla prima riga del suo file.
  const license =
    (typeof pkg.license === 'string' ? pkg.license : pkg.license?.type) ??
    pkg.licenses?.map((l) => l.type).join(' OR ') ??
    (text && /^(The )?MIT License/i.test(text) ? 'MIT' : undefined);
  return {
    name: pkg.name,
    version: pkg.version,
    license: license ?? 'see license text',
    // I pacchetti di archyne vengono dalla release del fork (ADR-004 D6), non dal progetto originale.
    source: /intellitrust/.test(pkg.version)
      ? 'https://github.com/intellitrust-ai/archyne'
      : sourceUrl(pkg),
    text,
  };
}

/** I pacchetti di node_modules usati dal file del server (metafile di esbuild), una volta per versione. */
export function serverPackages(metafile, cwd) {
  const dirs = new Map();
  for (const input of Object.keys(metafile.inputs)) {
    const p = packageOf(join(cwd, input));
    if (p) dirs.set(p.dir, p.name);
  }
  return dedupe([...dirs.keys()].map(describe));
}

/** I pacchetti nominati nel file delle licenze di Angular, cercati in node_modules per la sorgente. */
function clientPackages(angularFile, root) {
  const names = new Set();
  for (const m of readFileSync(angularFile, 'utf8').matchAll(/^Package: (.+)$/gm))
    names.add(m[1].trim());
  const found = [];
  for (const name of names) {
    const dir = [
      join(root, 'packages/client/node_modules', name),
      join(root, 'node_modules', name),
    ].find((d) => existsSync(join(d, 'package.json')));
    found.push(dir ? describe(dir) : { name, license: '', source: undefined });
  }
  return found;
}

function dedupe(list) {
  const seen = new Set();
  return list
    .filter((p) => {
      const key = `${p.name}@${p.version}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const row = (p) => `| ${p.name} | ${p.version ?? ''} | ${p.license} | ${p.source ?? ''} |`;
const table = (list) => [
  '| Package | Version | License | Source |',
  '|---|---|---|---|',
  ...list.map(row),
];

/** Il testo del file THIRD-PARTY-NOTICES.md. */
export function notices({ version, metafile, root, cwd }) {
  const server = serverPackages(metafile, cwd);
  const angularFile = join(root, 'packages/client/dist/client/3rdpartylicenses.txt');
  const client = existsSync(angularFile) ? clientPackages(angularFile, root) : [];
  const extra = [
    describe(join(root, 'node_modules/tailwindcss')),
    describe(join(root, 'node_modules/tw-animate-css')),
  ];
  const out = [
    `# Third-party notices for visualspec ${version}`,
    '',
    'VisualSpec is distributed under the MIT License (see `LICENSE`). The package includes the third-party',
    'software listed below, each under its own license. No third-party file has been modified; the source code of',
    'every component is available at the address given in its table.',
    '',
    '## Server (`dist/visualspec.mjs`)',
    '',
    'Bundled into a single file with esbuild.',
    '',
    ...table(server),
    '',
  ];
  for (const p of server) {
    out.push(
      `### ${p.name} ${p.version}`,
      '',
      `License: ${p.license}. Source: ${p.source ?? 'n/a'}`,
      '',
    );
    if (p.text) out.push('````text', p.text, '````', '');
  }
  out.push(
    '## Client (`dist/public/`)',
    '',
    'Compiled by the Angular build. The full license texts, as collected by the Angular build, follow the tables.',
    '',
    ...table(dedupe(client)),
    '',
    'Also included, outside the list collected by the Angular build:',
    '',
    ...table([
      ...extra.map((p) => ({ ...p, name: `${p.name} (generated CSS)` })),
      {
        name: 'Spartan UI helm components (copied into the client source)',
        license: 'MIT',
        source: 'https://github.com/spartan-ng/spartan',
      },
      {
        name: 'Lucide icons `check`, `loader-2`, `monitor`, `sun` and `moon` (SVG paths written into the client source)',
        license: 'ISC; `check`, `monitor` and `moon` derive from Feather (MIT)',
        source: 'https://github.com/lucide-icons/lucide',
      },
    ]),
    '',
  );
  for (const p of extra) out.push(`### ${p.name} ${p.version}`, '', '````text', p.text, '````', '');
  out.push(
    '### Spartan UI',
    '',
    '````text',
    readFileSync(join(here, 'licenses/spartan-ui.txt'), 'utf8').trim(),
    '````',
    '',
    '### Lucide',
    '',
    '````text',
    readFileSync(join(here, 'licenses/lucide.txt'), 'utf8').trim(),
    '````',
    '',
  );
  if (existsSync(angularFile))
    out.push(
      '### License texts collected by the Angular build',
      '',
      '````text',
      readFileSync(angularFile, 'utf8').trim(),
      '````',
      '',
    );
  const archyne = describe(join(root, 'node_modules/archyne'));
  out.push(
    '## Diagram editor (`dist/archyne/`)',
    '',
    `archyne ${archyne.version} (${archyne.license}), from the fork https://github.com/intellitrust-ai/archyne`,
    '(original project: https://github.com/archyne/archyne), copied as built. Its license and the notices for the',
    'software it includes are in `dist/archyne/LICENSE`, `dist/archyne/NOTICE` and',
    '`dist/archyne/THIRD-PARTY-NOTICES.md`.',
    '',
  );
  return out.join('\n');
}
