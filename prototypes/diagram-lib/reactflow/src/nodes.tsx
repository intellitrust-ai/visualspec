import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { Element } from './types';

const SIDES = [
  { id: 't', pos: Position.Top }, { id: 'r', pos: Position.Right },
  { id: 'b', pos: Position.Bottom }, { id: 'l', pos: Position.Left },
];
// in ConnectionMode.Loose tutte le maniglie fanno da origine e da destinazione
const SideHandles = () => <>{SIDES.map((s) => <Handle key={s.id} id={s.id} type="source" position={s.pos} />)}</>;

const prioColor: Record<string, string> = { alta: '#c0392b', media: '#d68910', bassa: '#7f8c8d' };
const status = (v = '') => v.replace(/[^\p{L} ]/gu, '').trim().toLowerCase();
const statusColor = (s: string) => (s.startsWith('accettat') ? '#1e8449' : s.startsWith('propost') ? '#b7950b' : '#566573');

export type ElNode = Node<{ el: Element }>;

export function RequirementNode({ data }: NodeProps<ElNode>) {
  const { el } = data;
  const prio = (el.attrs['Priorità'] ?? '').toLowerCase();
  const st = status(el.attrs['Stato']);
  return (
    <div className="node req">
      <SideHandles />
      <div className="head"><b>{el.id}</b>
        <span className="badge" style={{ background: prioColor[prio] ?? '#999' }}>{prio || '?'}</span>
        <span className="badge" style={{ background: statusColor(st) }}>{st || '?'}</span>
      </div>
      <div className="title" title={el.title}>{el.title}</div>
    </div>
  );
}

export function AdrNode({ data }: NodeProps<ElNode>) {
  const { el } = data;
  const st = status(el.attrs['Stato']);
  return (
    <div className="node adr">
      <SideHandles />
      <div className="head"><b>{el.id}</b><span className="badge" style={{ background: statusColor(st) }}>{st || '?'}</span></div>
      <div className="title" title={el.title}>{el.title}</div>
      <div className="compartment">
        {el.decisions?.map((d) => {
          const k = d.id.split('/')[1];
          return (
            <div className="row" key={d.id} title={d.title}>
              {/* una maniglia per lato su ogni riga: le relazioni delle decisioni si agganciano qui */}
              <Handle id={`${k}:l`} type="source" position={Position.Left} className="row-handle" />
              <span className="row-text"><b>{k}</b> {d.title}</span>
              <Handle id={`${k}:r`} type="source" position={Position.Right} className="row-handle" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
