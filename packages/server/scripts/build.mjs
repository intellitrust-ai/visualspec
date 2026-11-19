// Build del pacchetto pubblicato (ADR-009 D2): server in un unico file, client compilato e licenze accanto.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notices } from './notices.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = join(here, '..');
const root = join(pkgDir, '../..');
const dist = join(pkgDir, 'dist');
const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const { metafile } = await build({
  entryPoints: [join(pkgDir, 'src/cli/main.ts')],
  outfile: join(dist, 'visualspec.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  define: { __VERSION__: JSON.stringify(version) },
  // Le librerie CommonJS incluse nel file usano require: lo si ricrea in ESM.
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);",
  },
  // I testi completi delle licenze sono in THIRD-PARTY-NOTICES.md; nel file restano i commenti brevi.
  legalComments: 'eof',
  metafile: true,
});

const client = join(root, 'packages/client/dist/client/browser');
if (existsSync(client)) cpSync(client, join(dist, 'public'), { recursive: true });
else
  console.warn(
    'Client non compilato: il pacchetto conterrà solo il server (eseguire prima la build del client).',
  );

// L'editor dei diagrammi (ADR-004 D2, ADR-010 D5): l'applicazione compilata di archyne, con la sua licenza e le note
// sulle terze parti, servita su /archyne/.
const archyne = join(root, 'node_modules/archyne');
cpSync(join(archyne, 'dist'), join(dist, 'archyne'), { recursive: true });
for (const f of ['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.md'])
  if (existsSync(join(archyne, f))) cpSync(join(archyne, f), join(dist, 'archyne', f));

cpSync(join(root, 'LICENSE'), join(pkgDir, 'LICENSE'));
writeFileSync(
  join(pkgDir, 'THIRD-PARTY-NOTICES.md'),
  notices({ version, metafile, root, cwd: process.cwd() }),
);
console.log(`visualspec ${version}: ${dist}`);
