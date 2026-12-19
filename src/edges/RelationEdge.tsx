import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { EdgeLabelRenderer, useEdges, useInternalNode, useReactFlow, type EdgeProps, type InternalNode } from '@xyflow/react';
import { CROW_DECO, EDGE_KINDS, geomOf, type DEdge, type Deco, type NodeData, type Notation } from '../model';
import { bendOrigin, endLabelPos, norm, route, selfLoop, type Box, type EndPoint, type Routed } from '../geometry';
import { labelStore, type LabelInfo } from '../labels';
import { useDiagram } from '../context';

const STROKE = 'var(--ink)';
const PAPER = 'var(--paper)';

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
  const common = { strokeWidth: 1.5, strokeLinejoin: 'miter' as const };
  const ink = { stroke: STROKE, fill: STROKE };
  const hollow = { stroke: STROKE, fill: PAPER };
  const open = { stroke: STROKE, fill: 'none' };
  let el: React.ReactNode = null;
  switch (deco) {
    case 'openArrow':
      el = <polyline points="13,-6.5 0,0 13,6.5" {...common} style={open} />;
      break;
    case 'filledArrow':
      el = <polygon points="0,0 12,-5.5 12,5.5" {...common} style={ink} />;
      break;
    case 'hollowTriangle':
      el = <polygon points="0,0 16,-9 16,9" {...common} style={hollow} />;
      break;
    case 'hollowDiamond':
      el = <polygon points="0,0 11,-6.5 22,0 11,6.5" {...common} style={hollow} />;
      break;
    case 'filledDiamond':
      el = <polygon points="0,0 11,-6.5 22,0 11,6.5" {...common} style={ink} />;
      break;
    case 'cfOne':
      el = (
        <g {...common} style={open}>
          <line x1={8} y1={-8} x2={8} y2={8} />
          <line x1={14} y1={-8} x2={14} y2={8} />
        </g>
      );
      break;
    case 'cfZeroOrOne':
      el = (
        <g {...common} style={open}>
          <line x1={8} y1={-8} x2={8} y2={8} />
          <circle cx={20} cy={0} r={5} style={hollow} />
        </g>
      );
      break;
    case 'cfMany':
      el = (
        <g {...common} style={open}>
          <polyline points="0,-8 13,0 0,8" />
        </g>
      );
      break;
    case 'cfOneOrMany':
      el = (
        <g {...common} style={open}>
          <polyline points="0,-8 13,0 0,8" />
          <line x1={17} y1={-8} x2={17} y2={8} />
        </g>
      );
      break;
    case 'cfZeroOrMany':
      el = (
        <g {...common} style={open}>
          <polyline points="0,-8 13,0 0,8" />
          <circle cx={19} cy={0} r={5} style={hollow} />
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
  const rf = useReactFlow();

  // Relaciones paralelas entre el mismo par de nodos: se separan para que no se encimen.
  const { index, count, flipped } = useMemo(() => {
    const same = edges.filter((e) => (e.source === source && e.target === target) || (e.source === target && e.target === source));
    const i = same.findIndex((e) => e.id === id);
    return { index: i, count: same.length, flipped: source > target };
  }, [edges, id, source, target]);

  const sb = sn ? toBox(sn, notation) : null;
  const tb = tn ? toBox(tn, notation) : null;

  let r: Routed | null = null;
  if (sb && tb && data) {
    if (source === target) {
      r = selfLoop(sb, index);
    } else {
      let offset = (index - (count - 1) / 2) * 22;
      if (flipped) offset = -offset; // misma referencia geométrica sin importar el sentido
      r = route(sb, tb, data.routing ?? 'straight', offset, data.bend);
    }
  }

  // Publicamos las etiquetas para que la capa de etiquetas las acomode sin superponerse.
  const infos: LabelInfo[] = [];
  if (r && data) {
    const along = norm({ x: r.target.p.x - r.source.p.x, y: r.target.p.y - r.source.p.y });
    const off = data.labelOffsets ?? {};
    const label = data.label?.trim();
    const sl = data.sourceLabel?.trim();
    const tl = data.targetLabel?.trim();
    const sel = !!selected;
    if (label) infos.push({ edgeId: id, part: 'label', text: label, base: r.label, normal: r.normal, along, offset: off.label, selected: sel, main: true });
    if (sl) {
      const out = { x: -r.source.dir.x, y: -r.source.dir.y };
      infos.push({ edgeId: id, part: 'source', text: sl, base: endLabelPos(r.source, 1), normal: { x: -out.y, y: out.x }, along: out, offset: off.source, selected: sel, main: false });
    }
    if (tl) {
      const out = { x: -r.target.dir.x, y: -r.target.dir.y };
      infos.push({ edgeId: id, part: 'target', text: tl, base: endLabelPos(r.target, -1), normal: { x: out.y, y: -out.x }, along: out, offset: off.target, selected: sel, main: false });
    }
  }
  const infoKey = JSON.stringify(infos);
  useLayoutEffect(() => {
    labelStore.set(id, JSON.parse(infoKey));
  }, [id, infoKey]);
  useLayoutEffect(() => () => labelStore.remove(id), [id]);

  // Arrastre del punto de curvatura
  const dragging = useRef(false);
  const onHandleDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: React.PointerEvent) => {
    if (!dragging.current || !sb || !tb) return;
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const o = bendOrigin(sb, tb);
    rf.updateEdgeData(id, { bend: { x: Math.round(p.x - o.x), y: Math.round(p.y - o.y) } });
  };

  if (!r || !data) return null;
  const def = EDGE_KINDS[data.kind];

  let start = def.start;
  let end = def.end;
  let dashed = def.dashed;
  if (data.kind === 'crowRel') {
    start = CROW_DECO[data.sourceCard ?? 'one'];
    end = CROW_DECO[data.targetCard ?? 'zeroOrMany'];
    dashed = !data.identifying;
  }

  const strokeColor = selected ? 'var(--accent)' : STROKE;
  const dash = dashed ? '7 5' : undefined;
  const double = (data.kind === 'erLine' && data.total) || def.double;

  return (
    <>
      {/* zona invisible amplia para poder seleccionar fácilmente */}
      <path d={r.path} fill="none" stroke="transparent" strokeWidth={16} className="react-flow__edge-interaction" />
      {double ? (
        <>
          <path d={r.path} fill="none" style={{ stroke: strokeColor }} strokeWidth={5} />
          <path d={r.path} fill="none" style={{ stroke: 'var(--canvas)' }} strokeWidth={1.6} />
        </>
      ) : (
        <path d={r.path} fill="none" style={{ stroke: strokeColor }} strokeWidth={selected ? 2.2 : 1.5} strokeDasharray={dash} />
      )}
      <Decoration deco={start} end={r.source} />
      <Decoration deco={end} end={r.target} />
      {selected && r.handle && (
        <EdgeLabelRenderer>
          <div
            className="bend-handle nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${r.handle.x}px, ${r.handle.y}px)` }}
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={() => (dragging.current = false)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              rf.updateEdgeData(id, { bend: undefined });
            }}
            title="Arrastrá para curvar o quebrar la línea · Doble clic para volver a la forma automática"
          />
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export default memo(RelationEdge);
