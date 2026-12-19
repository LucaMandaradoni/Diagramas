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

/**
 * Calcula el recorrido de una relación entre dos figuras.
 * `offset` separa relaciones paralelas entre el mismo par de nodos.
 */
export function route(sb: Box, tb: Box, routing: 'straight' | 'orthogonal' | 'curved', offset: number): Routed {
  const sc = center(sb);
  const tc = center(tb);
  const d = norm(sub(tc, sc));
  const n = perp(d);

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
    const [path, lx, ly] = getSmoothStepPath({
      sourceX: s.x,
      sourceY: s.y,
      sourcePosition: sp,
      targetX: t.x,
      targetY: t.y,
      targetPosition: tp,
      borderRadius: 0,
      offset: 16,
    });
    return {
      path,
      source: { p: s, dir: mul(sideVec[sp], -1) },
      target: { p: t, dir: mul(sideVec[tp], -1) },
      label: { x: lx, y: ly },
    };
  }

  if (routing === 'curved') {
    const dist = len(sub(tc, sc));
    const bulge = dist * 0.18 + offset * 1.6;
    const ctrl = add(mul(add(sc, tc), 0.5), mul(n, bulge));
    const s = boundaryPoint(sb, sc, ctrl);
    const t = boundaryPoint(tb, tc, ctrl);
    // Ajustamos el punto de control para que pase por el medio de la curva visible
    const mid = mul(add(s, t), 0.5);
    const c2 = add(mid, mul(n, bulge));
    const label = add(add(mul(s, 0.25), mul(c2, 0.5)), mul(t, 0.25));
    return {
      path: `M ${s.x} ${s.y} Q ${c2.x} ${c2.y} ${t.x} ${t.y}`,
      source: { p: s, dir: norm(sub(s, c2)) },
      target: { p: t, dir: norm(sub(t, c2)) },
      label,
    };
  }

  // Recta: desplazamos ambos centros en paralelo si hay varias relaciones
  const so = clampInside(sb, add(sc, mul(n, offset)));
  const to = clampInside(tb, add(tc, mul(n, offset)));
  const s = boundaryPoint(sb, so, to);
  const t = boundaryPoint(tb, to, so);
  return {
    path: `M ${s.x} ${s.y} L ${t.x} ${t.y}`,
    source: { p: s, dir: norm(sub(s, t)) },
    target: { p: t, dir: norm(sub(t, s)) },
    label: mul(add(s, t), 0.5),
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
  };
}

/** Posición para una etiqueta de extremo (multiplicidad / rol). */
export function endLabelPos(e: EndPoint, side: 1 | -1 = 1): Pt {
  const out = mul(e.dir, -1);
  const n = perp(out);
  return add(add(e.p, mul(out, 20)), mul(n, 13 * side));
}
