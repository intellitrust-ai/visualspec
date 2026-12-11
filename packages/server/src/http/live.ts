import type { Project } from '../project/project';
import { watchProject } from '../project/watch';
import type { AppState } from './api';

/**
 * Changes the open project (Requirement 7) and, with auto refresh on (`state.live`), stops watching the previous
 * project's folder, watches the new one's and notifies the tabs (ADR-008). Watching starts in the background:
 * chokidar's first scan can take seconds (large projects, `--poll`, network disks) and opening the project must not
 * wait for it; `state.watching` resolves when watching is ready (or failed).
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
  live.events.send({ type: 'opened', ...(source ? { source } : {}) });
  if (project) state.watching = watch(state, project, live);
}

async function watch(
  state: AppState,
  project: Project,
  live: NonNullable<AppState['live']>,
): Promise<void> {
  const failed = (reason: string) => {
    project.watchWarnings = [{ kind: 'watch-failed', params: { reason }, path: '' }];
    if (state.project === project) live.events.send({ type: 'project', paths: [] });
  };
  try {
    const stopWatching = await watchProject(project.folder, {
      home: project.home,
      poll: live.poll,
      failed,
      changed: (paths) => {
        project.refresh(paths).then(
          (change) => {
            // A refresh finished after the project changed no longer concerns anyone.
            if (state.project !== project) return;
            // New formats: for the tabs it is like reopening the project (ADR-012 D4).
            if (change.formats) live.events.send({ type: 'opened' });
            // The format information is in the project, which the tabs reread at every documents notice.
            else if (change.documents.length || change.formatInfo || change.warnings)
              live.events.send({ type: 'project', paths: change.documents });
            if (change.layout) live.events.send({ type: 'layout', views: null });
            for (const path of change.diagrams) live.events.send({ type: 'diagram', path });
          },
          (e: unknown) => console.error('visualspec: refresh failed', e),
        );
      },
    });
    // Another project may have been opened in the meantime.
    if (state.project === project) state.stopWatching = stopWatching;
    else await stopWatching();
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    failed(err.code ?? err.message);
  }
}
