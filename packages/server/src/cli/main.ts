import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppState } from '../http/api';
import { Events } from '../http/events';
import { setProject } from '../http/live';
import { startServer } from '../http/server';
import { Project } from '../project/project';
import { nodeVersionOk, parseCommand, USAGE } from './args';

// Sostituita da esbuild con la versione del pacchetto (scripts/build.mjs).
declare const __VERSION__: string | undefined;
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '0.0.0-dev';

function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

async function main() {
  if (!nodeVersionOk(process.version)) {
    console.error(`VisualSpec richiede Node 22.22 o successivo; questo è Node ${process.version}.`);
    process.exit(1);
  }
  const command = parseCommand(process.argv.slice(2));
  if (command.kind === 'help') return console.log(USAGE);
  if (command.kind === 'version') return console.log(VERSION);
  if (command.kind === 'error') {
    console.error(`${command.message}\n\n${USAGE}`);
    process.exit(2);
  }
  const { options } = command;

  // Il client compilato sta accanto al file del server nel pacchetto pubblicato (ADR-009 D2); durante lo sviluppo
  // (server eseguito con tsx da src/cli) si usa la build del client nel workspace.
  const here = dirname(fileURLToPath(import.meta.url));
  const publicDir = [join(here, 'public'), join(here, '../../../client/dist/client/browser')].find(
    (d) => existsSync(d),
  );
  // L'applicazione di archyne (ADR-004 D2): copiata accanto al server nel pacchetto (ADR-009 D2), durante lo sviluppo
  // quella installata nel workspace.
  const archyneDir = [
    join(here, 'archyne'),
    join(here, '../../../../node_modules/archyne/dist'),
  ].find((d) => existsSync(join(d, 'index.html')));
  // Solo per i test end-to-end: un token fisso al posto di quello casuale.
  const token = process.env.VISUALSPEC_TOKEN ?? randomBytes(24).toString('base64url');

  // Con la cartella sulla riga di comando il progetto si apre subito; senza, lo si sceglie dall'interfaccia (ADR-002 D2).
  const project = options.folder ? await Project.open(options.folder) : undefined;
  const state: AppState = {
    version: VERSION,
    project: undefined,
    cwd: process.cwd(),
    live: { events: new Events(), poll: options.poll },
  };
  // Si osserva la cartella del progetto da subito: l'aggiornamento automatico vale anche prima che si apra una scheda.
  if (project) await setProject(state, project);
  const { port } = await startServer({ token, publicDir, archyneDir, state }, options.port);
  const url = `http://127.0.0.1:${port}/?token=${token}`;
  console.log(`VisualSpec ${VERSION}: ${url}`);
  if (project) {
    const { elements, warnings } = project.resolved;
    console.log(
      `Progetto: ${project.folder} (${elements.size} elementi, ${warnings.length} avvisi)`,
    );
  }
  if (options.open) openBrowser(url);

  // Chiudendo il programma si scrivono le modifiche del layout ancora in attesa (ADR-001 D3), anche quelle di un
  // progetto aperto prima di quello attuale; senza progetti il programma si chiude subito.
  const stop = () => {
    void Project.flushAll().finally(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((err: unknown) => {
  console.error((err as Error).message);
  process.exit(1);
});
