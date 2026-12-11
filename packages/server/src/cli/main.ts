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

// Replaced by esbuild with the package version (scripts/build.mjs).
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
    console.error(`VisualSpec requires Node 22.22 or later; this is Node ${process.version}.`);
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

  // The compiled client sits beside the server file in the published package (ADR-009 D2); during development
  // (server run with tsx from src/cli) the client build in the workspace is used.
  const here = dirname(fileURLToPath(import.meta.url));
  const publicDir = [join(here, 'public'), join(here, '../../../client/dist/client/browser')].find(
    (d) => existsSync(d),
  );
  // archyne's application (ADR-004 D2): copied beside the server in the package (ADR-009 D2), during development
  // the one installed in the workspace.
  const archyneDir = [
    join(here, 'archyne'),
    join(here, '../../../../node_modules/archyne/dist'),
  ].find((d) => existsSync(join(d, 'index.html')));
  // Only for end-to-end tests: a fixed token instead of the random one.
  const token = process.env.VISUALSPEC_TOKEN ?? randomBytes(24).toString('base64url');

  // With the folder on the command line the project opens at once; without it, it is chosen from the interface (ADR-002 D2).
  const project = options.folder ? await Project.open(options.folder) : undefined;
  const state: AppState = {
    version: VERSION,
    project: undefined,
    cwd: process.cwd(),
    live: { events: new Events(), poll: options.poll },
  };
  // The project folder is watched from the start: auto refresh works even before a tab is opened.
  if (project) await setProject(state, project);
  const { port } = await startServer({ token, publicDir, archyneDir, state }, options.port);
  const url = `http://127.0.0.1:${port}/?token=${token}`;
  console.log(`VisualSpec ${VERSION}: ${url}`);
  if (project) {
    const { elements, warnings } = project.resolved;
    console.log(
      `Project: ${project.folder} (${elements.size} elements, ${warnings.length} warnings)`,
    );
  }
  if (options.open) openBrowser(url);

  // Closing the program writes the layout changes still pending (ADR-001 D3), also those of a project opened before
  // the current one; without projects the program closes at once.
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
