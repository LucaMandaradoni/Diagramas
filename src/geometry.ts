import { Position, getSmoothStepPath } from '@xyflow/react';
import type { ShapeGeom } from './model';

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number; geom: ShapeGeom };

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const len = (a: Pt) => Math.hypot(a.x, a.y);
export const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x });

export const center = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Contorno de la figura como polígono (las elipses se aproximan). */
function outline(b: Box): Pt[] {
  const { x, y, w, h } = b;
  if (b.geom === 'rect')
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  if (b.geom === 'diamond')
    return [
      { x: x + w / 2, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y + h },
      { x, y: y + h / 2 },
    ];
  const c = center(b);
  const pts: Pt[] = [];
  const n = 72;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push({ x: c.x + (Math.cos(a) * w) / 2, y: c.y + (Math.sin(a) * h) / 2 });
  }
  return pts;
}

/**
 * Punto donde el rayo que sale de `from` (interior a la figura) en dirección a `toward`
 * cruza el borde de la figura. Así las flechas siempre tocan el contorno real.
 */
export function boundaryPoint(b: Box, from: Pt, toward: Pt): Pt {
  const d = sub(toward, from);
  if (len(d) < 1e-6) return center(b);
  const poly = outline(b);
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const e = sub(q, p);
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-9) continue;
    const w = sub(p, from);
    const t = (w.x * e.y - w.y * e.x) / den;
    const u = (w.x * d.y - w.y * d.x) / den;
    if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
  }
  if (!isFinite(best)) return center(b);
  return add(from, mul(d, best));
}

function clampInside(b: Box, p: Pt): Pt {
  return {
    x: Math.min(b.x + b.w * 0.9, Math.max(b.x + b.w * 0.1, p.x)),
    y: Math.min(b.y + b.h * 0.9, Math.max(b.y + b.h * 0.1, p.y)),
  };
}

export type EndPoint = {
  p: Pt;
  /** Dirección unitaria que apunta HACIA el nodo (para dibujar la punta). */
  dir: Pt;
};

export type Routed = {
  path: string;
  source: EndPoint;
  target: EndPoint;
  label: Pt;
  /** Normal (unitaria) de la línea en el punto de la etiqueta, para separar etiquetas. */
  normal: Pt;
  /** Punto que el usuario arrastra para curvar o quebrar la relación. */
  handle: Pt | null;
};

const sideVec: Record<Position, Pt> = {
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
};

function sideMid(b: Box, s: Position, shift: number): Pt {
  const c = center(b);
  const sx = Math.max(-b.w / 2 + 6, Math.min(b.w / 2 - 6, shift));
  const sy = Math.max(-b.h / 2 + 6, Math.min(b.h / 2 - 6, shift));
  switch (s) {
    case Position.Top:
      return { x: c.x + sx, y: b.y };
    case Position.Bottom:
      return { x: c.x + sx, y: b.y + b.h };
    case Position.Left:
      return { x: b.x, y: c.y + sy };
    case Position.Right:
      return { x: b.x + b.w, y: c.y + sy };
  }
}

/** Punto medio entre los centros: referencia para el punto de curvatura (así se mueve con los nodos). */
export const bendOrigin = (sb: Box, tb: Box): Pt => mul(add(center(sb), center(tb)), 0.5);

/**
 * Calcula el recorrido de una relación entre dos figuras.
 * `offset` separa relaciones paralelas entre el mismo par de nodos.
 * `bend` es el punto de curvatura elegido por el usuario (relativo a bendOrigin).
 */
export function route(
  sb: Box,
  tb: Box,
  routing: 'straight' | 'orthogonal' | 'curved',
  offset: number,
  bend?: Pt | null,
  shift?: { s?: Pt; t?: Pt },
): Routed {
  const sc = center(sb);
  const tc = center(tb);
  // Punto interior desde el que sale el rayo de cada extremo (corrido si hay puntas vecinas)
  const sa = shift?.s ? clampInside(sb, add(sc, shift.s)) : sc;
  const ta = shift?.t ? clampInside(tb, add(tc, shift.t)) : tc;
  const d = norm(sub(tc, sc));
  const n = perp(d);
  const origin = bendOrigin(sb, tb);

  if (routing === 'orthogonal') {
    const dx = tc.x - sc.x;
    const dy = tc.y - sc.y;
    const gapX = Math.abs(dx) - (sb.w + tb.w) / 2;
    const gapY = Math.abs(dy) - (sb.h + tb.h) / 2;
    let sp: Position, tp: Position;
    if (gapX >= gapY) {
      sp = dx >= 0 ? Position.Right : Position.Left;
      tp = dx >= 0 ? Position.Left : Position.Right;
    } else {
      sp = dy >= 0 ? Position.Bottom : Position.Top;
      tp = dy >= 0 ? Position.Top : Position.Bottom;
    }
    const s = sideMid(sb, sp, offset);
    const t = sideMid(tb, tp, offset);
    const w = bend ? add(origin, bend) : null;
    const [path, lx, ly] = getSmoothStepPath({
      sourceX: s.x,
      sourceY: s.y,
      sourcePosition: sp,
      targetX: t.x,
      targetY: t.y,
      targetPosition: tp,
      borderRadius: 0,
      offset: 16,
      centerX: w?.x,
      centerY: w?.y,
    });
    const horizontal = sp === Position.Left || sp === Position.Right;
    return {
      path,
      source: { p: s, dir: mul(sideVec[sp], -1) },
      target: { p: t, dir: mul(sideVec[tp], -1) },
      label: { x: lx, y: ly },
      normal: horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 },
      handle: { x: lx, y: ly },
    };
  }

  if (routing === 'curved') {
    const dist = len(sub(tc, sc));
    // W: punto por el que pasa la curva (su "panza")
    const w = bend ? add(origin, bend) : add(origin, mul(n, dist * 0.09 + offset * 0.8));
    const c0 = sub(mul(w, 2), origin);
    const s = boundaryPoint(sb, sa, c0);
    const t = boundaryPoint(tb, ta, c0);
    const c = sub(mul(w, 2), mul(add(s, t), 0.5));
    return {
      path: `M ${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}`,
      source: { p: s, dir: norm(sub(s, c)) },
      target: { p: t, dir: norm(sub(t, c)) },
      label: w,
      normal: perp(norm(sub(t, s))),
      handle: w,
    };
  }

  if (bend) {
    // Recta con un quiebre en el punto elegido
    const w = add(origin, bend);
    const s = boundaryPoint(sb, sa, w);
    const t = boundaryPoint(tb, ta, w);
    return {
      path: `M ${s.x} ${s.y} L ${w.x} ${w.y} L ${t.x} ${t.y}`,
      source: { p: s, dir: norm(sub(s, w)) },
      target: { p: t, dir: norm(sub(t, w)) },
      label: w,
      normal: perp(norm(sub(t, s))),
      handle: w,
    };
  }

  // Recta: desplazamos ambos centros en paralelo si hay varias relaciones
  const so = clampInside(sb, add(sa, mul(n, offset)));
  const to = clampInside(tb, add(ta, mul(n, offset)));
  const s = boundaryPoint(sb, so, to);
  const t = boundaryPoint(tb, to, so);
  const mid = mul(add(s, t), 0.5);
  return {
    path: `M ${s.x} ${s.y} L ${t.x} ${t.y}`,
    source: { p: s, dir: norm(sub(s, t)) },
    target: { p: t, dir: norm(sub(t, s)) },
    label: mid,
    normal: n,
    handle: mid,
  };
}

/** Relación reflexiva (de un nodo consigo mismo): un lazo en la esquina superior derecha. */
export function selfLoop(b: Box, index: number): Routed {
  const k = 26 + index * 16;
  const s = { x: b.x + b.w * 0.7, y: b.y };
  const t = { x: b.x + b.w, y: b.y + Math.min(b.h * 0.35, 40) };
  const path = `M ${s.x} ${s.y} L ${s.x} ${s.y - k} L ${t.x + k} ${s.y - k} L ${t.x + k} ${t.y} L ${t.x} ${t.y}`;
  return {
    path,
    source: { p: s, dir: { x: 0, y: 1 } },
    target: { p: t, dir: { x: -1, y: 0 } },
    label: { x: (s.x + t.x + k) / 2, y: s.y - k },
    normal: { x: 0, y: -1 },
    handle: null,
  };
}

/** Posición para una etiqueta de extremo (multiplicidad / rol). */
export function endLabelPos(e: EndPoint, side: 1 | -1 = 1): Pt {
  const out = mul(e.dir, -1);
  const n = perp(out);
  return add(add(e.p, mul(out, 20)), mul(n, 13 * side));
}

/* ------------------------------------------------------------------ */
/* Separación de las puntas que llegan a un mismo elemento             */
/* ------------------------------------------------------------------ */

export type PortEdge = { id: string; source: string; target: string; routing: 'straight' | 'orthogonal' | 'curved'; bend?: Pt | null; offset: number };
export type Ports = Map<string, { s?: Pt; t?: Pt }>;

const GAP = 18; // separación entre puntas vecinas (px)

/**
 * Si varias relaciones llegan a un elemento casi por el mismo lugar, sus puntas se encimarían.
 * Calcula, para cada extremo, un corrimiento perpendicular que las reparte a lo largo del borde,
 * ordenadas según la dirección de la que vienen (así no se cruzan cerca del elemento).
 */
export function computePorts(boxes: Map<string, Box>, edges: PortEdge[]): Ports {
  const ports: Ports = new Map();
  type Slot = { other: string; angle: number; dir: Pt; ends: { id: string; end: 's' | 't' }[] };
  const byNode = new Map<string, Map<string, Slot>>();
  for (const e of edges) {
    if (e.source === e.target || e.routing === 'orthogonal') continue;
    const sb = boxes.get(e.source);
    const tb = boxes.get(e.target);
    if (!sb || !tb) continue;
    const sc = center(sb);
    const tc = center(tb);
    const origin = bendOrigin(sb, tb);
    let refS: Pt = tc;
    let refT: Pt = sc;
    if (e.bend) refS = refT = add(origin, e.bend);
    else if (e.routing === 'curved') {
      const n = perp(norm(sub(tc, sc)));
      const w = add(origin, mul(n, len(sub(tc, sc)) * 0.09 + e.offset * 0.8));
      refS = refT = sub(mul(w, 2), origin);
    }
    for (const [node, other, ref, end] of [
      [e.source, e.target, refS, 's'],
      [e.target, e.source, refT, 't'],
    ] as const) {
      const b = boxes.get(node)!;
      const d = norm(sub(ref, center(b)));
      const m = byNode.get(node) ?? new Map<string, Slot>();
      const slot = m.get(other) ?? { other, angle: Math.atan2(d.y, d.x), dir: d, ends: [] };
      slot.ends.push({ id: e.id, end });
      m.set(other, slot);
      byNode.set(node, m);
    }
  }
  for (const [node, m] of byNode) {
    const slots = [...m.values()].sort((a, b) => a.angle - b.angle);
    if (slots.length < 2) continue;
    const b = boxes.get(node)!;
    const c = center(b);
    const radius = (s: Slot) => len(sub(boundaryPoint(b, c, add(c, s.dir)), c)) || Math.min(b.w, b.h) / 2;
    // Agrupar vecinos cercanos (recorrido circular)
    const close = (a: Slot, z: Slot) => {
      let da = Math.abs(z.angle - a.angle);
      if (da > Math.PI) da = 2 * Math.PI - da;
      return da * Math.min(radius(a), radius(z)) < GAP;
    };
    let start = 0;
    for (let i = 0; i < slots.length; i++) if (!close(slots[(i - 1 + slots.length) % slots.length], slots[i])) {
      start = i;
      break;
    }
    const ordered = [...slots.slice(start), ...slots.slice(0, start)];
    const clusters: Slot[][] = [];
    for (const s of ordered) {
      const last = clusters[clusters.length - 1];
      if (last && close(last[last.length - 1], s)) last.push(s);
      else clusters.push([s]);
    }
    for (const cl of clusters) {
      if (cl.length < 2) continue;
      const mean = norm(cl.reduce((acc, s) => add(acc, s.dir), { x: 0, y: 0 }));
      const p = perp(mean);
      cl.forEach((s, i) => {
        const shift = mul(p, (i - (cl.length - 1) / 2) * GAP);
        for (const { id, end } of s.ends) ports.set(id, { ...ports.get(id), [end]: shift });
      });
    }
  }
  return ports;
}
