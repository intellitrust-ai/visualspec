// Build of the published package (ADR-009 D2): the server in a single file, the compiled client and the licences beside it.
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
  // The CommonJS libraries bundled into the file use require: it is recreated in ESM.
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);",
  },
  // The full licence texts are in THIRD-PARTY-NOTICES.md; the short comments stay in the file.
  legalComments: 'eof',
  metafile: true,
});

const client = join(root, 'packages/client/dist/client/browser');
if (existsSync(client)) cpSync(client, join(dist, 'public'), { recursive: true });
else
  console.warn(
    'Client not built: the package will contain only the server (run the client build first).',
  );

// The diagram editor (ADR-004 D2, ADR-010 D5): archyne's compiled application, with its licence and third-party
// notices, served at /archyne/.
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
