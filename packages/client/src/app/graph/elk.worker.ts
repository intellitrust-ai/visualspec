// Web worker of the automatic layout (ADR-007 D1). The elkjs worker, loaded in a web worker, answers `elk-api`'s
// messages by itself: importing it is enough.
import 'elkjs/lib/elk-worker.min.js';
