// Build del pacchetto pubblicato (ADR-009 D2): server in un unico file, client compilato e licenze accanto.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = join(here, '..');
const root = join(pkgDir, '../..');
const dist = join(pkgDir, 'dist');
const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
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
  legalComments: 'linked',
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
console.log(`visualspec ${version}: ${dist}`);
