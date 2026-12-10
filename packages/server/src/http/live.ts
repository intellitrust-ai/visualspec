import type { Project } from '../project/project';
import { watchProject } from '../project/watch';
import type { AppState } from './api';

/**
 * Cambia il progetto aperto (Requisito 7) e, con l'aggiornamento automatico attivo (`state.live`), smette di osservare
 * la cartella del progetto precedente, osserva quella del nuovo e avvisa le schede (ADR-008). L'osservazione parte in
 * background: la prima scansione di chokidar può durare secondi (progetti grandi, `--poll`, dischi di rete) e aprire il
 * progetto non deve aspettarla; `state.watching` si risolve quando l'osservazione è pronta (o non è riuscita).
 */
export async function setProject(
  state: AppState,
  project: Project | undefined,
  source?: string,
): Promise<void> {
  const stop = state.stopWatching;
  state.stopWatching = undefined;
  state.watching = undefined;
  state.project = project;
  await stop?.();
  const live = state.live;
  if (!live) return;
  live.events.send({ type: 'apertura', ...(source ? { source } : {}) });
  if (project) state.watching = watch(state, project, live);
}

async function watch(
  state: AppState,
  project: Project,
  live: NonNullable<AppState['live']>,
): Promise<void> {
  const failed = (reason: string) => {
    project.watchWarnings = [{ kind: 'osservazione-non-riuscita', params: { reason }, path: '' }];
    if (state.project === project) live.events.send({ type: 'progetto', paths: [] });
  };
  try {
    const stopWatching = await watchProject(project.folder, {
      home: project.home,
      poll: live.poll,
      failed,
      changed: (paths) => {
        project.refresh(paths).then(
          (change) => {
            // Un aggiornamento finito dopo il cambio di progetto non riguarda più nessuno.
            if (state.project !== project) return;
            // Formati nuovi: per le schede è come riaprire il progetto (ADR-012 D4).
            if (change.formats) live.events.send({ type: 'apertura' });
            // Le informazioni sui formati sono nel progetto, che le schede rileggono a ogni notifica dei documenti.
            else if (change.documents.length || change.formatInfo || change.warnings)
              live.events.send({ type: 'progetto', paths: change.documents });
            if (change.layout) live.events.send({ type: 'layout', views: null });
            for (const path of change.diagrams) live.events.send({ type: 'diagramma', path });
          },
          (e: unknown) => console.error('visualspec: aggiornamento non riuscito', e),
        );
      },
    });
    // Nel frattempo può essere stato aperto un altro progetto.
    if (state.project === project) state.stopWatching = stopWatching;
    else await stopWatching();
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    failed(err.code ?? err.message);
  }
}
