import { memo, useMemo } from 'react';
import { EdgeLabelRenderer, useEdges, useInternalNode, type EdgeProps, type InternalNode } from '@xyflow/react';
import { CROW_DECO, EDGE_KINDS, geomOf, type DEdge, type Deco, type NodeData, type Notation } from '../model';
import { endLabelPos, route, selfLoop, type Box, type EndPoint } from '../geometry';
import { useDiagram } from '../context';

const STROKE = '#1f2328';

function toBox(n: InternalNode, notation: Notation): Box {
  const data = n.data as NodeData;
  return {
    x: n.internals.positionAbsolute.x,
    y: n.internals.positionAbsolute.y,
    w: n.measured.width ?? n.width ?? 100,
    h: n.measured.height ?? n.height ?? 50,
    geom: geomOf(data.kind, notation),
  };
}

/** Dibuja la terminación de una línea. El eje x local apunta desde el nodo hacia afuera. */
function Decoration({ deco, end }: { deco: Deco; end: EndPoint }) {
  if (deco === 'none') return null;
  const angle = (Math.atan2(-end.dir.y, -end.dir.x) * 180) / Math.PI;
  const tr = `translate(${end.p.x} ${end.p.y}) rotate(${angle})`;
  const common = { stroke: STROKE, strokeWidth: 1.5, strokeLinejoin: 'miter' as const };
  let el: React.ReactNode = null;
  switch (deco) {
    case 'openArrow':
      el = <polyline points="13,-6.5 0,0 13,6.5" fill="none" {...common} />;
      break;
    case 'filledArrow':
      el = <polygon points="0,0 12,-5.5 12,5.5" fill={STROKE} {...common} />;
      break;
    case 'hollowTriangle':
      el = <polygon points="0,0 16,-9 16,9" fill="#fff" {...common} />;
      break;
    case 'hollowDiamond':
      el = <polygon points="0,0 11,-6.5 22,0 11,6.5" fill="#fff" {...common} />;
      break;
    case 'filledDiamond':
      el = <polygon points="0,0 11,-6.5 22,0 11,6.5" fill={STROKE} {...common} />;
      break;
    case 'cfOne':
      el = (
        <g {...common} fill="none">
          <line x1={8} y1={-8} x2={8} y2={8} />
          <line x1={14} y1={-8} x2={14} y2={8} />
        </g>
      );
      break;
    case 'cfZeroOrOne':
      el = (
        <g {...common}>
          <line x1={8} y1={-8} x2={8} y2={8} />
          <circle cx={20} cy={0} r={5} fill="#fff" />
        </g>
      );
      break;
    case 'cfMany':
      el = (
        <g {...common} fill="none">
          <polyline points="0,-8 13,0 0,8" />
        </g>
      );
      break;
    case 'cfOneOrMany':
      el = (
        <g {...common} fill="none">
          <polyline points="0,-8 13,0 0,8" />
          <line x1={17} y1={-8} x2={17} y2={8} />
        </g>
      );
      break;
    case 'cfZeroOrMany':
      el = (
        <g {...common}>
          <polyline points="0,-8 13,0 0,8" fill="none" />
          <circle cx={19} cy={0} r={5} fill="#fff" />
        </g>
      );
      break;
  }
  return <g transform={tr}>{el}</g>;
}

function RelationEdge({ id, source, target, data, selected }: EdgeProps<DEdge>) {
  const { notation } = useDiagram();
  const sn = useInternalNode(source);
  const tn = useInternalNode(target);
  const edges = useEdges<DEdge>();

  // Relaciones paralelas entre el mismo par de nodos: se separan para que no se encimen.
  const { index, count, flipped } = useMemo(() => {
    const same = edges.filter((e) => (e.source === source && e.target === target) || (e.source === target && e.target === source));
    const i = same.findIndex((e) => e.id === id);
    return { index: i, count: same.length, flipped: source > target };
  }, [edges, id, source, target]);

  if (!sn || !tn || !data) return null;
  const def = EDGE_KINDS[data.kind];
  const sb = toBox(sn, notation);
  const tb = toBox(tn, notation);

  let r;
  if (source === target) {
    r = selfLoop(sb, index);
  } else {
    let offset = (index - (count - 1) / 2) * 22;
    if (flipped) offset = -offset; // misma referencia geométrica sin importar el sentido
    r = route(sb, tb, data.routing ?? 'straight', offset);
  }

  let start = def.start;
  let end = def.end;
  let dashed = def.dashed;
  if (data.kind === 'crowRel') {
    start = CROW_DECO[data.sourceCard ?? 'one'];
    end = CROW_DECO[data.targetCard ?? 'zeroOrMany'];
    dashed = !data.identifying;
  }

  const strokeColor = selected ? '#0b6bcb' : STROKE;
  const dash = dashed ? '7 5' : undefined;
  const total = data.kind === 'erLine' && data.total;

  const sl = data.sourceLabel?.trim();
  const tl = data.targetLabel?.trim();
  const label = data.label?.trim();
  const sPos = endLabelPos(r.source, 1);
  const tPos = endLabelPos(r.target, -1);

  return (
    <>
      {/* zona invisible amplia para poder seleccionar fácilmente */}
      <path d={r.path} fill="none" stroke="transparent" strokeWidth={16} className="react-flow__edge-interaction" />
      {total ? (
        <>
          <path d={r.path} fill="none" stroke={strokeColor} strokeWidth={5} />
          <path d={r.path} fill="none" stroke="#fff" strokeWidth={1.6} />
        </>
      ) : (
        <path d={r.path} fill="none" stroke={strokeColor} strokeWidth={selected ? 2.2 : 1.5} strokeDasharray={dash} />
      )}
      <Decoration deco={start} end={r.source} />
      <Decoration deco={end} end={r.target} />
      <EdgeLabelRenderer>
        {label && (
          <div className={`edge-label ${selected ? 'selected' : ''}`} style={{ transform: `translate(-50%, -50%) translate(${r.label.x}px, ${r.label.y}px)` }}>
            {label}
          </div>
        )}
        {sl && (
          <div className="edge-end-label" style={{ transform: `translate(-50%, -50%) translate(${sPos.x}px, ${sPos.y}px)` }}>
            {sl}
          </div>
        )}
        {tl && (
          <div className="edge-end-label" style={{ transform: `translate(-50%, -50%) translate(${tPos.x}px, ${tPos.y}px)` }}>
            {tl}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

export default memo(RelationEdge);
