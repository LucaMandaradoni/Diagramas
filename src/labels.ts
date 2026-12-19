import type { LabelPart } from './model';
import type { Pt } from './geometry';

/** Una etiqueta de relación, publicada por cada arista para ubicarlas todas juntas sin que se pisen. */
export type LabelInfo = {
  edgeId: string;
  part: LabelPart;
  text: string;
  /** Posición calculada por la geometría (sin desplazamientos). */
  base: Pt;
  /** Direcciones en las que conviene correrla si choca con otra. */
  normal: Pt;
  along: Pt;
  /** Desplazamiento manual del usuario: si existe, la etiqueta queda fija ahí. */
  offset?: Pt;
  selected: boolean;
  main: boolean;
};

const byEdge = new Map<string, LabelInfo[]>();
const keys = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;
let scheduled = false;

function emit() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    version++;
    listeners.forEach((l) => l());
  });
}

export const labelStore = {
  set(edgeId: string, infos: LabelInfo[]) {
    const key = JSON.stringify(infos);
    if (keys.get(edgeId) === key) return;
    keys.set(edgeId, key);
    byEdge.set(edgeId, infos);
    emit();
  },
  remove(edgeId: string) {
    if (!byEdge.has(edgeId)) return;
    byEdge.delete(edgeId);
    keys.delete(edgeId);
    emit();
  },
  all(): LabelInfo[] {
    return [...byEdge.values()].flat();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  version: () => version,
};

let ctx: CanvasRenderingContext2D | null = null;
const widthCache = new Map<string, number>();
export function textWidth(text: string): number {
  const c = widthCache.get(text);
  if (c != null) return c;
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  let w = text.length * 6.6;
  if (ctx) {
    ctx.font = "12px 'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif";
    w = ctx.measureText(text).width;
  }
  widthCache.set(text, w);
  return w;
}
