/**
 * «Reordenar»: prueba varias disposiciones automáticas (ELK), las mejora moviendo de a un
 * elemento y se queda con la que tiene menos cruces entre flechas, menos flechas que atraviesan
 * elementos y menos flechas que se tocan. Las flechas se evalúan tal como se dibujan
 * (curvas, paralelas y puntas repartidas), no como rectas entre centros.
 */
import { computePorts, route, selfLoop, type Box, type Ports } from './geometry';
import { NODE_KINDS, geomOf, type DEdge, type DNode, type DiagramType, type Notation } from './model';

type Pt = { x: number; y: number };

/* ------------------------------------------------------------------ */
/* Geometría de las flechas (compartida con el editor)                 */
/* ------------------------------------------------------------------ */

export const PARALLEL_GAP = 22;

export function nodeBox(n: DNode, notation: Notation, pos: Pt = n.position): Box {
  const def = NODE_KINDS[n.data.kind];
  return {
    x: pos.x,
    y: pos.y,
    w: n.measured?.width ?? n.width ?? def.size?.width ?? 100,
    h: n.measured?.height ?? n.height ?? def.size?.height ?? 50,
    geom: geomOf(n.data.kind, notation),
  };
}

/** Corrimiento de cada relación cuando hay varias entre el mismo par de elementos. */
export function parallelOffsets(edges: DEdge[]): Map<string, number> {
  const key = (e: DEdge) => (e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`);
  const count = new Map<string, number>();
  const idx = new Map<string, number>();
  for (const e of edges) count.set(key(e), (count.get(key(e)) ?? 0) + 1);
  const res = new Map<string, number>();
  for (const e of edges) {
    const k = key(e);
    const i = idx.get(k) ?? 0;
    idx.set(k, i + 1);
    let off = (i - ((count.get(k) ?? 1) - 1) / 2) * PARALLEL_GAP;
    if (e.source > e.target) off = -off;
    res.set(e.id, off);
  }
  return res;
}

export function edgePorts(boxes: Map<string, Box>, edges: DEdge[], offsets = parallelOffsets(edges)): Ports {
  return computePorts(
    boxes,
    edges.map((e) => ({ id: e.id, source: e.source, target: e.target, routing: e.data?.routing ?? 'straight', bend: e.data?.bend, offset: offsets.get(e.id) ?? 0 })),
  );
}

/** Convierte el trazado SVG de una flecha en una poligonal (las curvas se muestrean). */
function pathPoints(path: string): Pt[] {
  const nums = (path.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  if (/^M[^A-Z]*Q[^A-Z]*$/i.test(path.trim()) && nums.length === 6) {
    const [x0, y0, cx, cy, x1, y1] = nums;
    const pts: Pt[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const u = 1 - t;
      pts.push({ x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 });
    }
    return pts;
  }
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
  return pts;
}

/* ------------------------------------------------------------------ */
/* Puntaje de una disposición                                          */
/* ------------------------------------------------------------------ */

export type LayoutScore = { crossings: number; throughNodes: number; touches: number; overlaps: number };

const orient = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
const segCross = (a: Pt, b: Pt, c: Pt, d: Pt) => orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
const segDist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const crosses = (a: Pt[], b: Pt[]) => {
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) if (segCross(a[i - 1], a[i], b[j - 1], b[j])) return true;
  return false;
};
/** ¿Las dos flechas pasan a menos de `gap` px una de otra (sin contar cerca de un elemento común)? */
const touch = (a: Pt[], b: Pt[], gap: number, shared: Box[]) => {
  for (const p of a) {
    if (shared.some((s) => p.x > s.x - 30 && p.x < s.x + s.w + 30 && p.y > s.y - 30 && p.y < s.y + s.h + 30)) continue;
    for (let j = 1; j < b.length; j++) if (segDist(p, b[j - 1], b[j]) < gap) return true;
  }
  return false;
};
const hitsBox = (pts: Pt[], r: Box, pad = 3) => {
  for (let i = 1; i < pts.length; i++)
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) return true;
    }
  return false;
};

export function scoreLayout(boxes: Map<string, Box>, edges: DEdge[]): LayoutScore {
  const es = edges.filter((e) => boxes.has(e.source) && boxes.has(e.target));
  const offsets = parallelOffsets(es);
  const ports = edgePorts(boxes, es, offsets);
  const loops = new Map<string, number>();
  const lines = es.map((e) => {
    const sb = boxes.get(e.source)!;
    if (e.source === e.target) {
      const i = loops.get(e.source) ?? 0;
      loops.set(e.source, i + 1);
      return pathPoints(selfLoop(sb, i).path);
    }
    const r = route(sb, boxes.get(e.target)!, e.data?.routing ?? 'straight', offsets.get(e.id) ?? 0, null, ports.get(e.id));
    return pathPoints(r.path);
  });
  let crossings = 0;
  let touches = 0;
  for (let i = 0; i < es.length; i++)
    for (let j = i + 1; j < es.length; j++) {
      const a = es[i];
      const b = es[j];
      const shared = [...new Set([a.source, a.target].filter((x) => x === b.source || x === b.target))];
      if (shared.length === 2) continue; // flechas paralelas entre el mismo par
      if (crosses(lines[i], lines[j])) crossings++;
      else if (touch(lines[i], lines[j], 8, shared.map((id) => boxes.get(id)!))) touches++;
    }
  let throughNodes = 0;
  es.forEach((e, i) => {
    if (e.source === e.target) return;
    for (const [id, r] of boxes) if (id !== e.source && id !== e.target && hitsBox(lines[i], r)) throughNodes++;
  });
  let overlaps = 0;
  const list = [...boxes.values()];
  const M = 24; // separación mínima entre elementos
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.x < b.x + b.w + M && b.x < a.x + a.w + M && a.y < b.y + b.h + M && b.y < a.y + a.h + M) overlaps++;
    }
  return { crossings, throughNodes, touches, overlaps };
}

const total = (s: LayoutScore) => s.crossings * 10 + s.throughNodes * 8 + s.touches * 2 + s.overlaps * 50;

/* ------------------------------------------------------------------ */
/* Reordenar                                                           */
/* ------------------------------------------------------------------ */

export type LayoutResult = { positions: Map<string, Pt>; score: LayoutScore; before: LayoutScore; improved: boolean };

export async function autoLayout(type: DiagramType, notation: Notation, nodes: DNode[], edges: DEdge[]): Promise<LayoutResult> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const elk = new ELK();
  const movable = nodes.filter((n) => n.data.kind !== 'boundary');
  const ids = new Set(movable.map((n) => n.id));
  const rel = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  const boxesAt = (pos: Map<string, Pt>) => new Map(movable.map((n) => [n.id, nodeBox(n, notation, pos.get(n.id) ?? n.position)]));
  const evaluate = (pos: Map<string, Pt>) => scoreLayout(boxesAt(pos), rel);
  const original = new Map(movable.map((n) => [n.id, n.position]));
  const before = evaluate(original);

  const graph = (opts: Record<string, string>) => ({
    id: 'root',
    layoutOptions: {
      'elk.spacing.nodeNode': '80',
      'elk.layered.spacing.nodeNodeBetweenLayers': '140',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.edgeLabels.inline': 'false',
      ...opts,
    },
    children: movable.map((n) => {
      const b = nodeBox(n, notation);
      return { id: n.id, width: b.w, height: b.h };
    }),
    edges: rel
      .filter((e) => e.source !== e.target)
      .map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
        labels: e.data?.label ? [{ text: e.data.label, width: e.data.label.length * 6.5 + 8, height: 16 }] : [],
      })),
  });

  const candidates: Record<string, string>[] = [
    { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT' },
    { 'elk.algorithm': 'layered', 'elk.direction': 'DOWN' },
    { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.layered.crossingMinimization.greedySwitch.type': 'TWO_SIDED' },
    { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '240' },
    { 'elk.algorithm': 'force', 'elk.randomSeed': '1', 'elk.spacing.nodeNode': '130' },
    { 'elk.algorithm': 'force', 'elk.randomSeed': '7', 'elk.spacing.nodeNode': '130' },
  ];
  if (type === 'context') candidates.unshift({ 'elk.algorithm': 'radial', 'elk.radial.radius': '280' });

  // Puntos de partida: la disposición actual y cada propuesta de ELK
  const starts: Map<string, Pt>[] = [original];
  for (const opts of candidates) {
    try {
      const res = await elk.layout(graph(opts));
      starts.push(new Map((res.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }])));
    } catch {
      /* ese algoritmo no pudo con este grafo */
    }
  }
  const ranked = starts.map((p) => ({ positions: p, score: evaluate(p) })).sort((a, b) => total(a.score) - total(b.score));

  // Mejora local sobre las mejores: mover de a un elemento o intercambiar dos, mientras baje el puntaje
  let best = ranked[0];
  const deadline = performance.now() + 3000;
  for (const cand of ranked.slice(0, 3)) {
    if (total(best.score) === 0) break;
    const refined = refine(cand.positions, evaluate, movable, deadline);
    if (total(refined.score) < total(best.score)) best = refined;
    await new Promise((r) => setTimeout(r)); // no congelar la pantalla
  }

  if (total(best.score) >= total(before)) return { positions: original, score: before, before, improved: false };
  // Mantener el diagrama cerca de donde estaba
  const minX = Math.min(...[...original.values()].map((p) => p.x));
  const minY = Math.min(...[...original.values()].map((p) => p.y));
  const pMinX = Math.min(...[...best.positions.values()].map((p) => p.x));
  const pMinY = Math.min(...[...best.positions.values()].map((p) => p.y));
  const positions = new Map([...best.positions].map(([id, p]) => [id, { x: Math.round(p.x - pMinX + minX), y: Math.round(p.y - pMinY + minY) }]));
  return { positions, score: best.score, before, improved: true };
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

function refine(start: Map<string, Pt>, evaluate: (p: Map<string, Pt>) => LayoutScore, movable: DNode[], deadline: number) {
  let pos = new Map(start);
  let score = evaluate(pos);
  for (const step of [160, 80, 40]) {
    let improved = true;
    while (improved && total(score) > 0 && performance.now() < deadline) {
      improved = false;
      for (const n of movable) {
        const p = pos.get(n.id)!;
        for (const [dx, dy] of DIRS) {
          const next = new Map(pos);
          next.set(n.id, { x: p.x + dx * step, y: p.y + dy * step });
          const s = evaluate(next);
          if (total(s) < total(score)) {
            pos = next;
            score = s;
            improved = true;
            break;
          }
        }
      }
      // Intercambiar dos elementos de lugar
      for (let i = 0; i < movable.length && performance.now() < deadline; i++)
        for (let j = i + 1; j < movable.length; j++) {
          const a = movable[i].id;
          const b = movable[j].id;
          const next = new Map(pos);
          next.set(a, pos.get(b)!);
          next.set(b, pos.get(a)!);
          const s = evaluate(next);
          if (total(s) < total(score)) {
            pos = next;
            score = s;
            improved = true;
          }
        }
    }
  }
  return { positions: pos, score };
}
