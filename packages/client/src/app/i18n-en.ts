// The English texts of the interface (Requirement 18). Format terms come from the format description.

import type { WarningParams } from '@visualspec/protocol';
import type { Messages } from './i18n';

function duplicateEn(id: string, first: WarningParams['duplicate-adr']['first']) {
  return first
    ? `${id} is already defined in ${first.path} (line ${first.line}): that one applies`
    : `${id} appears more than once in the file: the first one applies`;
}

export const EN: Messages = {
  langName: 'English',
  theme: { label: 'Theme', system: 'System theme', light: 'Light theme', dark: 'Dark theme' },
  serverUnreachable: 'server unreachable',
  changeProject: 'Change project',
  changeProjectHint: 'Closes this project and goes back to choosing the folder',
  serverNotResponding: 'The server is not responding',
  back: '← Back',
  overviewContent: 'Overview content',
  modes: { graph: 'Graph', document: 'Document' },
  views: { all: 'Overview' },
  formats: {
    button: 'Format',
    hint: 'The document format: choose to change it',
    title: 'Document format',
    question:
      'The project documents are recognised by more than one format. Choose which one to use: the choice is saved in visualspec.settings.',
    change:
      'Choose the format used to read the documents: the choice is saved in visualspec.settings.',
    current: 'in use',
    choose: 'Use this format',
    cancel: 'Cancel',
    none: 'No other format recognises the project documents.',
    failed: (reason) => `The choice could not be saved: ${reason}`,
  },
  loading: 'Loading',
  loadingView: 'Loading the view',
  viewNotFound: 'View not found',
  removedDocument: (path) => `The document ${path} no longer exists: back to the initial view`,
  removedView: (view) => `The view ${view} no longer exists: back to the initial view`,
  dismiss: 'Close',
  document: {
    notFound: 'Document not found',
    showInGraph: 'Show in the graph',
    diagram: 'Diagram',
    editDiagram: 'Edit',
  },
  detail: {
    label: 'Element detail',
    close: 'Close',
    resize: 'Detail panel width',
    resizeHint: 'Drag to widen or narrow; double-click for the initial width',
    openDocument: 'Open in the document',
    openView: 'Open its view',
    notFound: 'Element not found',
    date: 'Date',
    citation: 'Citation',
    attributes: 'Attributes',
    outgoing: 'Outgoing relations',
    incoming: 'Incoming relations',
    none: 'None',
    subtree: (id) => `from ${id}.*`,
    unresolved: 'Unresolved references',
    proposed: 'Text proposed by',
    warnings: 'Warnings',
  },
  search: {
    label: 'Search the elements',
    placeholder: 'Search by name, ID or text…',
    none: 'No results',
    results: (n) => (n === 1 ? '1 result' : `${n} results`),
    inFile: 'Contains search results',
    clear: 'Clear the search',
  },
  filters: {
    button: 'Filters',
    label: 'View filters',
    kinds: 'Element type',
    status: 'Status',
    unset: 'not set',
    relations: 'Relation type',
    citations: 'Citations',
    show: 'Show',
    external: 'External nodes',
    incoming: 'Incoming relations',
    reset: 'Reset',
  },
  warnings: {
    button: (n) => (n === 1 ? '1 warning' : `${n} warnings`),
    title: 'Warnings',
    none: 'No warnings',
    project: 'Project',
    line: (n) => `line ${n}`,
    kinds: {
      'duplicate-requirement': (p) => duplicateEn(p.id, p.first),
      'duplicate-adr': (p) => duplicateEn(p.id, p.first),
      'duplicate-plan': (p) => duplicateEn(p.id, p.first),
      'duplicate-decision': (p) => duplicateEn(p.id, undefined),
      'discontinuous-list': (p) =>
        `The numbered list does not continue the decision numbering (after D${p.after}): its items are not decisions`,
      'unresolved-reference': (p) => `${p.target} does not exist: the reference is unresolved`,
      'invalid-encoding': () =>
        'The file contains invalid UTF-8 sequences: the characters were replaced',
      'unreadable-file': (p) => `The file cannot be read: ${p.reason}`,
      'internal-error': (p) => `Internal error while reading the document: ${p.reason}`,
      'invalid-layout-line': () => 'Invalid layout line: it stays in the file but is not used',
      'duplicate-layout-entry': (p) =>
        `${p.key} already has an entry in the layout of view ${p.view}: the first one applies`,
      'watch-failed': (p) =>
        `Unable to watch the folder (${p.reason}): the views do not update by themselves`,
      'documents-folder-opened': (p) =>
        `You opened the documents folder (${p.folder}/): open the project folder that contains it, where the layout and settings are kept`,
      'missing-documents-folder': (p) =>
        `The documents folder named in the settings (${p.folder}) does not exist: the project folder was opened`,
      'ignored-file': (p) =>
        `This file is no longer used: the project's layout and settings are in ${p.expected}. Move it there, or delete it`,
      'invalid-settings': (p) =>
        p.format
          ? `visualspec.settings names a format that cannot be used here (${p.format}): the documents are recognised automatically`
          : 'visualspec.settings is not valid: the documents are recognised automatically',
      'format-mismatch': (p) =>
        `The documents are recognised by ${p.candidates.join(', ')}, but ${p.format} stays in use${p.saved ? ', as saved in the settings' : ''}: choose to change`,
    },
    reasons: {
      EACCES: 'permission denied',
      EPERM: 'permission denied',
      ENOENT: 'the file no longer exists',
      EISDIR: 'it is a folder',
      EMFILE: 'too many open files',
      EEXIST: 'the file already exists',
      EILSEQ: 'the file contains invalid UTF-8 sequences',
      ENOSPC: 'limit of watched files reached',
    },
  },
  files: {
    filter: 'Filter files',
    empty: 'No files',
    label: 'Project files',
    warnings: (n) => (n === 1 ? '1 warning' : `${n} warnings`),
    newDiagram: 'New diagram',
    newDiagramPath: 'Path of the new diagram',
    newDiagramName: 'diagram.mermaid',
    create: 'Create',
    cancel: 'Cancel',
    createFailed: (reason) => `Diagram not created: ${reason}`,
    invalidPath: 'invalid path (a .mermaid file in a folder that is not hidden)',
    resize: 'File list width',
    resizeHint: 'Drag to widen or narrow; double-click for the initial width',
  },
  graph: {
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fit: 'Fit',
    layoutFailed: 'Unable to lay out the view',
    layout: 'Layout',
    layoutModes: {
      manual: {
        short: 'manual',
        name: 'Manual layout',
        hint: 'Fixes the view as it is: positions stay until you change them',
      },
      up: {
        short: 'auto ↑',
        name: 'Automatic layout upwards',
        hint: 'Lays out the view from bottom to top, with arrows pointing up; forgets the saved positions',
      },
      right: {
        short: 'auto →',
        name: 'Automatic layout to the right',
        hint: 'Lays out the view from left to right; forgets the saved positions',
      },
      down: {
        short: 'auto ↓',
        name: 'Automatic layout downwards',
        hint: 'Lays out the view from top to bottom; forgets the saved positions',
      },
    },
    removeOrphans: (n) => (n === 1 ? 'Remove 1 orphan entry' : `Remove ${n} orphan entries`),
    removeOrphansHint:
      'Removes from the layout the positions of elements and links that no longer exist, in every view',
    route: 'Link route',
    straight: 'Straight',
    orthogonal: 'Orthogonal',
    linkHint: 'Drag the bends or the ends; click the line to add a bend, double-click to remove it',
    saveFailed: (reason) => `Layout not saved: ${reason}`,
    saveReasons: {
      offline: 'the server does not respond',
      stale: 'the view or the project is no longer open on the server',
      rejected: 'the server rejected the request',
      server: 'server error',
    },
    saving: 'Saving…',
    saved: 'Saved',
  },
  diagramEditor: {
    title: 'Diagram editor',
    loading: 'Loading…',
    saving: 'Saving…',
    saved: 'Saved',
    close: 'Close the editor',
    conflicts: {
      'diagram-changed':
        'The diagram changed on disk while you were editing it: your latest changes were not saved.',
      'diagram-external':
        'The diagram changed on disk and you have unsaved changes: choose which version to keep.',
      'diagram-missing':
        'The block can no longer be found in the document: the changes were not saved.',
      'diagram-invalid':
        'The text contains the line that closes the block in the document: it was not saved.',
    },
    useDisk: 'Use the version on disk',
    keepMine: 'Keep my version',
    saveFailed: (reason) => `Diagram not saved: ${reason}`,
    readFailed: (reason) => `Diagram not read: ${reason}`,
    retry: 'Retry',
    unsavedLeave:
      'The changes are not saved. Solve the problem shown, or repeat the command to leave anyway and lose them.',
  },
  documents: {
    title: 'Documents folder',
    question:
      'The project has no spec/ or openspec/ folder and no documents are recognised. Choose the folder that holds the requirements and decisions: the choice is saved in visualspec.settings.',
    choose: 'Use this folder',
    failed: (reason) => `The choice could not be saved: ${reason}`,
  },
  picker: {
    title: 'Choose the project folder',
    parent: 'Parent folder',
    contains: 'contains',
    noSubfolders: 'No subfolders',
    open: 'Open this folder',
    listFailed: 'Unable to list the folder',
    openFailed: (reason) => `Unable to open the folder: ${reason}`,
  },
  errors: {
    'not-a-folder': 'it is not a folder',
    'unreadable-folder': 'the folder cannot be read',
    'invalid-folder': 'the folder is not valid',
    'outside-project': 'the folder is not in the project',
    'invalid-format': 'unknown format',
    'invalid-path': 'the path is not valid',
    'no-project': 'no project is open',
    'opening-cancelled': 'another folder was chosen in the meantime',
  },
  notation: {
    lang: 'en',
    children: (n) => `+ ${n} ${n === 1 ? 'child' : 'children'}`,
    progress: (done, total) => `${done} of ${total} done`,
  },
};
