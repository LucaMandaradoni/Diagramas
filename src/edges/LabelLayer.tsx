import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ViewportPortal, useReactFlow } from '@xyflow/react';
import { labelStore, textWidth, type LabelInfo } from '../labels';
import type { DEdge, DNode, LabelPart } from '../model';

const H = 17;
type Placed = { info: LabelInfo; x: number; y: number; w: number };

const overlaps = (a: Placed, b: Placed) => Math.abs(a.x - b.x) * 2 < a.w + b.w + 4 && Math.abs(a.y - b.y) < H + 2;

/**
 * Ubica todas las etiquetas de relaciones juntas: si dos se pisan, corre una de ellas
 * hacia los costados de su línea. Las que el usuario movió a mano quedan donde las dejó.
 */
function layout(infos: LabelInfo[]): Placed[] {
  const placed: Placed[] = [];
  const fixed = infos.filter((i) => i.offset);
  const free = infos
    .filter((i) => !i.offset)
    .sort((a, b) => Number(b.main) - Number(a.main) || a.edgeId.localeCompare(b.edgeId) || a.part.localeCompare(b.part));
  for (const info of fixed) {
    placed.push({ info, x: info.base.x + info.offset!.x, y: info.base.y + info.offset!.y, w: textWidth(info.text) + 8 });
  }
  const steps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6];
  for (const info of free) {
    const w = textWidth(info.text) + 8;
    let best: Placed = { info, x: info.base.x, y: info.base.y, w };
    search: for (const dir of [info.normal, info.along]) {
      for (const k of steps) {
        const cand: Placed = { info, x: info.base.x + dir.x * k * 13, y: info.base.y + dir.y * k * 13, w };
        if (!placed.some((p) => overlaps(p, cand))) {
          best = cand;
          break search;
        }
      }
    }
    placed.push(best);
  }
  return placed;
}

const FIELD: Record<LabelPart, 'label' | 'sourceLabel' | 'targetLabel'> = { label: 'label', source: 'sourceLabel', target: 'targetLabel' };

export default function LabelLayer() {
  const version = useSyncExternalStore(labelStore.subscribe, labelStore.version);
  const placed = useMemo(() => layout(labelStore.all()), [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const rf = useReactFlow<DNode, DEdge>();
  const [editing, setEditing] = useState<{ edgeId: string; part: LabelPart; value: string } | null>(null);
  const drag = useRef<{ edgeId: string; part: LabelPart; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  const select = (edgeId: string) => {
    rf.setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    rf.setEdges((es) => es.map((e) => (e.selected !== (e.id === edgeId) ? { ...e, selected: e.id === edgeId } : e)));
  };

  const onPointerDown = (e: React.PointerEvent, p: Placed) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select(p.info.edgeId);
    drag.current = { edgeId: p.info.edgeId, part: p.info.part, sx: e.clientX, sy: e.clientY, ox: p.x - p.info.base.x, oy: p.y - p.info.base.y, moved: false };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const zoom = rf.getViewport().zoom;
    const dx = (e.clientX - d.sx) / zoom;
    const dy = (e.clientY - d.sy) / zoom;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    const off = { x: Math.round(d.ox + dx), y: Math.round(d.oy + dy) };
    rf.updateEdgeData(d.edgeId, (edge) => ({ labelOffsets: { ...edge.data?.labelOffsets, [d.part]: off } }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const commit = () => {
    if (!editing) return;
    rf.updateEdgeData(editing.edgeId, { [FIELD[editing.part]]: editing.value });
    setEditing(null);
  };

  return (
    <ViewportPortal>
      {placed.map((p) => {
        const isEditing = editing && editing.edgeId === p.info.edgeId && editing.part === p.info.part;
        return (
          <div
            key={`${p.info.edgeId}-${p.info.part}`}
            className={`edge-label nodrag nopan ${p.info.main ? 'main' : 'end'} ${p.info.selected ? 'selected' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)` }}
            onPointerDown={(e) => onPointerDown(e, p)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditing({ edgeId: p.info.edgeId, part: p.info.part, value: p.info.text });
            }}
            title="Arrastrá para mover la etiqueta · Doble clic para editar"
          >
            {isEditing ? (
              <input
                autoFocus
                className="inline-edit label-edit"
                value={editing.value}
                size={Math.max(4, editing.value.length + 1)}
                onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                onBlur={commit}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') commit();
                  if (e.key === 'Escape') setEditing(null);
                }}
              />
            ) : (
              p.info.text
            )}
          </div>
        );
      })}
    </ViewportPortal>
  );
}
