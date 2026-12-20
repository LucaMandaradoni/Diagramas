import { EDGE_KINDS, NODE_KINDS, paletteFor, type DiagramType, type EdgeKind, type NodeData, type NodeKind, type Notation, type PaletteItem } from '../model';

const st = { stroke: '#1f2328', strokeWidth: 1.4, fill: '#fff' } as const;

function Icon({ item, notation }: { item: PaletteItem; notation: Notation }) {
  const v = item.defaults?.variant;
  switch (item.kind) {
    case 'class':
    case 'interface':
    case 'enum':
      return (
        <svg viewBox="0 0 36 28">
          <rect x={2} y={2} width={32} height={24} {...st} />
          <line x1={2} y1={10} x2={34} y2={10} {...st} />
          <line x1={2} y1={18} x2={34} y2={18} {...st} />
        </svg>
      );
    case 'table':
      return (
        <svg viewBox="0 0 36 28">
          <rect x={2} y={2} width={32} height={24} {...st} />
          <rect x={2} y={2} width={32} height={7} fill="#dbe4ee" stroke="#1f2328" strokeWidth={1.4} />
          <line x1={11} y1={9} x2={11} y2={26} {...st} />
        </svg>
      );
    case 'note':
      return (
        <svg viewBox="0 0 36 28">
          <path d="M3 3 H26 L33 10 V25 H3 Z" {...st} fill="#fffbe6" />
          <path d="M26 3 V10 H33" {...st} fill="none" />
        </svg>
      );
    case 'actor':
      return (
        <svg viewBox="0 0 36 28">
          <g {...st} fill="none">
            <circle cx={18} cy={5} r={3.5} />
            <line x1={18} y1={9} x2={18} y2={18} />
            <line x1={11} y1={12} x2={25} y2={12} />
            <line x1={18} y1={18} x2={12} y2={26} />
            <line x1={18} y1={18} x2={24} y2={26} />
          </g>
        </svg>
      );
    case 'usecase':
      return (
        <svg viewBox="0 0 36 28">
          <ellipse cx={18} cy={14} rx={16} ry={9} {...st} />
        </svg>
      );
    case 'boundary':
      return (
        <svg viewBox="0 0 36 28">
          <rect x={3} y={2} width={30} height={24} {...st} fill="none" />
          <line x1={8} y1={7} x2={20} y2={7} {...st} />
        </svg>
      );
    case 'process':
      return notation === 'gane' ? (
        <svg viewBox="0 0 36 28">
          <rect x={6} y={2} width={24} height={24} rx={4} {...st} />
          <line x1={6} y1={9} x2={30} y2={9} {...st} />
        </svg>
      ) : (
        <svg viewBox="0 0 36 28">
          <circle cx={18} cy={14} r={11} {...st} />
        </svg>
      );
    case 'external':
      return notation === 'gane' ? (
        <svg viewBox="0 0 36 28">
          <rect x={6} y={6} width={26} height={20} fill="#9aa4ae" />
          <rect x={3} y={3} width={26} height={20} {...st} />
        </svg>
      ) : (
        <svg viewBox="0 0 36 28">
          <rect x={3} y={5} width={30} height={18} {...st} />
        </svg>
      );
    case 'unknown':
      return (
        <svg viewBox="0 0 36 28">
          <circle cx={18} cy={14} r={11} {...st} />
          <text x={18} y={19} textAnchor="middle" fontSize={15} fontWeight={700} fill="currentColor">
            ?
          </text>
        </svg>
      );
    case 'store':
      return notation === 'gane' ? (
        <svg viewBox="0 0 36 28">
          <path d="M34 8 H3 V20 H34" {...st} fill="none" />
          <line x1={10} y1={8} x2={10} y2={20} {...st} />
        </svg>
      ) : (
        <svg viewBox="0 0 36 28">
          <line x1={2} y1={8} x2={34} y2={8} {...st} />
          <line x1={2} y1={20} x2={34} y2={20} {...st} />
          <line x1={10} y1={8} x2={10} y2={20} {...st} />
        </svg>
      );
    case 'entity':
    case 'weakEntity':
      return (
        <svg viewBox="0 0 36 28">
          <rect x={3} y={6} width={30} height={16} {...st} />
          {item.kind === 'weakEntity' && <rect x={6} y={9} width={24} height={10} {...st} fill="none" />}
        </svg>
      );
    case 'relationship':
    case 'identifyingRelationship':
      return (
        <svg viewBox="0 0 36 28">
          <polygon points="18,2 34,14 18,26 2,14" {...st} />
          {item.kind === 'identifyingRelationship' && <polygon points="18,6 29,14 18,22 7,14" {...st} fill="none" />}
        </svg>
      );
    case 'attribute':
      return (
        <svg viewBox="0 0 36 28">
          <ellipse cx={18} cy={14} rx={15} ry={9} {...st} strokeDasharray={v === 'derived' ? '3 2' : undefined} />
          {v === 'multivalued' && <ellipse cx={18} cy={14} rx={11.5} ry={6} {...st} fill="none" />}
          {v === 'key' && <line x1={11} y1={17} x2={25} y2={17} {...st} />}
        </svg>
      );
  }
}

function EdgeIcon({ kind }: { kind: EdgeKind }) {
  const d = EDGE_KINDS[kind];
  const s = { stroke: '#1f2328', strokeWidth: 1.4 } as const;
  const head = (deco: string, x: number, dir: 1 | -1) => {
    const p = (pts: number[][]) => pts.map(([a, b]) => `${x + a * dir},${b}`).join(' ');
    switch (deco) {
      case 'openArrow':
        return <polyline points={p([[-8, 3], [0, 8], [-8, 13]])} fill="none" {...s} />;
      case 'filledArrow':
        return <polygon points={p([[-8, 4], [0, 8], [-8, 12]])} fill="#1f2328" {...s} />;
      case 'hollowTriangle':
        return <polygon points={p([[-9, 3], [0, 8], [-9, 13]])} fill="#fff" {...s} />;
      case 'hollowDiamond':
        return <polygon points={p([[0, 8], [-6, 4], [-12, 8], [-6, 12]])} fill="#fff" {...s} />;
      case 'filledDiamond':
        return <polygon points={p([[0, 8], [-6, 4], [-12, 8], [-6, 12]])} fill="#1f2328" {...s} />;
      case 'cfOne':
        return (
          <g {...s}>
            <line x1={x - 4 * dir} y1={3} x2={x - 4 * dir} y2={13} />
            <line x1={x - 8 * dir} y1={3} x2={x - 8 * dir} y2={13} />
          </g>
        );
      case 'cfZeroOrMany':
        return (
          <g {...s}>
            <polyline points={p([[0, 3], [-8, 8], [0, 13]])} fill="none" />
            <circle cx={x - 12 * dir} cy={8} r={3} fill="#fff" />
          </g>
        );
      default:
        return null;
    }
  };
  return (
    <svg viewBox="0 0 44 16" className="edge-icon">
      <line x1={2} y1={8} x2={42} y2={8} {...s} strokeDasharray={d.dashed ? '4 3' : undefined} />
      {head(d.start, 2, -1)}
      {head(d.end, 42, 1)}
    </svg>
  );
}

type Props = {
  type: DiagramType;
  notation: Notation;
  edgeKinds: EdgeKind[];
  edgeKind: EdgeKind;
  onEdgeKind: (k: EdgeKind) => void;
  onAdd: (kind: NodeKind, defaults?: Partial<NodeData>) => void;
};

export default function Palette({ type, notation, edgeKinds, edgeKind, onEdgeKind, onAdd }: Props) {
  const items = paletteFor(type, notation);
  return (
    <aside className="palette">
      <h3>Elementos</h3>
      <p className="muted small">Clic para agregar, o arrastrá al lienzo.</p>
      <div className="palette-items">
        {items.map((it, i) => (
          <button
            key={i}
            className="palette-item"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/diagramador', JSON.stringify({ kind: it.kind, defaults: it.defaults }));
              e.dataTransfer.effectAllowed = 'move';
            }}
            onClick={() => onAdd(it.kind, it.defaults)}
            title={NODE_KINDS[it.kind].help}
          >
            <Icon item={it} notation={notation} />
            <span>{it.label}</span>
          </button>
        ))}
      </div>

      <h3>Relación al conectar</h3>
      <div className="edge-kinds">
        {edgeKinds.map((k) => (
          <label key={k} className={`edge-kind ${k === edgeKind ? 'active' : ''}`} title={EDGE_KINDS[k].help}>
            <input type="radio" name="edgeKind" checked={k === edgeKind} onChange={() => onEdgeKind(k)} />
            <EdgeIcon kind={k} />
            <span>{EDGE_KINDS[k].label}</span>
          </label>
        ))}
      </div>
      <p className="muted small help">{EDGE_KINDS[edgeKind].help}</p>
    </aside>
  );
}
