import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  getNodesBounds,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type FinalConnectionState,
  type OnNodeDrag,
} from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';
import { nodeTypes } from '../nodes';
import RelationEdge from '../edges/RelationEdge';
import LabelLayer from '../edges/LabelLayer';
import { DiagramContext, PortsContext } from '../context';
import { autoLayout, edgePorts, nodeBox } from '../layout';
import {
  EDGE_KINDS,
  FILE_FORMAT,
  NODE_KINDS,
  edgeKindsFor,
  makeEdge,
  makeNode,
  pickEdgeKind,
  uid,
  validateConnection,
  type DEdge,
  type DNode,
  type Diagram,
  type EdgeKind,
  type Folder,
  type NodeData,
  type NodeKind,
  dfdIssues,
  dfdFlowIssues,
  duplicateGroups,
  contextFlowsMissing,
} from '../model';
import Palette from './Palette';
import Inspector from './Inspector';

const edgeTypes: EdgeTypes = { relation: RelationEdge };

type Snap = { nodes: DNode[]; edges: DEdge[] };

/** Copia "limpia" del estado: sin selección ni medidas internas (para historial y guardado). */
function snapshot(nodes: DNode[], edges: DEdge[]): Snap {
  return {
    nodes: nodes.map((n) => {
      const o: DNode = { id: n.id, type: n.type, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: n.data };
      if (n.width != null) o.width = Math.round(n.width);
      if (n.height != null) o.height = Math.round(n.height);
      if (n.zIndex != null) o.zIndex = n.zIndex;
      return o;
    }),
    edges: edges.map((e) => ({ id: e.id, type: e.type, source: e.source, target: e.target, data: e.data })),
  };
}

/** Próximo número libre: D1, D2… para almacenes y 1, 2… para procesos de un DFD. */
/** a, b, …, z, aa, ab, … */
const toLetters = (n: number): string => (n < 26 ? String.fromCharCode(97 + n) : toLetters(Math.floor(n / 26) - 1) + String.fromCharCode(97 + (n % 26)));
const fromLetters = (s: string): number => {
  if (!/^[a-z]+$/i.test(s)) return -1;
  let n = 0;
  for (const c of s.toLowerCase()) n = n * 26 + (c.charCodeAt(0) - 96);
  return n - 1;
};

function nextNumber(nodes: DNode[], kind: NodeKind): string | null {
  if (kind === 'external') {
    const max = Math.max(-1, ...nodes.filter((n) => n.data.kind === 'external').map((n) => fromLetters((n.data.number ?? '').trim())));
    return toLetters(max + 1);
  }
  if (kind === 'store') {
    const used = nodes.filter((n) => n.data.kind === 'store').map((n) => /^\s*D\s*(\d+)/i.exec(n.data.number ?? '')?.[1]);
    const max = Math.max(0, ...used.map((u) => (u ? parseInt(u, 10) : 0)));
    return `D${max + 1}`;
  }
  if (kind === 'process') {
    const used = nodes.filter((n) => n.data.kind === 'process').map((n) => /^\s*P?\s*(\d+)/i.exec(n.data.number ?? '')?.[1]);
    const max = Math.max(0, ...used.map((u) => (u ? parseInt(u, 10) : 0)));
    return `P${max + 1}`;
  }
  return null;
}

function download(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

const safeName = (s: string) => s.replace(/[^\p{L}\p{N}_ -]+/gu, '').trim().replace(/\s+/g, '_') || 'diagrama';

const NO_SIBLINGS: Diagram[] = [];

type Props = {
  diagram: Diagram;
  onChange: (d: Diagram) => void;
  theme: 'light' | 'dark';
  folders: Folder[];
  /** Guardar en la PC (si el navegador lo permite); si no, se descarga el archivo. */
  onSave?: () => void;
  /** Dónde se guarda solo: en la carpeta vinculada, en su propio archivo, o falta permiso. */
  saveState?: 'folder' | 'file' | 'permission' | null;
  onReconnect?: () => void;
  /** Los otros diagramas de la misma carpeta (para revisar contexto ↔ DFD). */
  siblings?: Diagram[];
};

export default function Editor(props: Props) {
  return (
    <ReactFlowProvider>
      <EditorInner {...props} />
    </ReactFlowProvider>
  );
}

function EditorInner({ diagram, onChange, theme, folders, onSave, saveState, onReconnect, siblings = NO_SIBLINGS }: Props) {
  const { type, notation } = diagram;
  const [nodes, setNodes, onNodesChange] = useNodesState<DNode>(diagram.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<DEdge>(diagram.edges);
  const rf = useReactFlow<DNode, DEdge>();
  const wrapper = useRef<HTMLDivElement>(null);

  const kinds = useMemo(() => edgeKindsFor(type, notation), [type, notation]);
  const [preferredKind, setEdgeKind] = useState<EdgeKind>(kinds[0]);
  const edgeKind = kinds.includes(preferredKind) ? preferredKind : kinds[0];

  const [toast, setToast] = useState<{ text: string; kind: 'error' | 'info' } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const notify = useCallback((text: string, kind: 'error' | 'info' = 'error') => {
    setToast({ text, kind });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  /* ---------------- Guardado e historial (deshacer / rehacer) ---------------- */
  const latest = useRef({ diagram, onChange, nodes, edges });
  useLayoutEffect(() => {
    latest.current = { diagram, onChange, nodes, edges };
  });
  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const last = useRef<Snap | null>(null);
  const lastKey = useRef('');
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const syncHist = () => setHist({ undo: past.current.length, redo: future.current.length });

  const persist = useCallback(
    (snap: Snap) => {
      const { diagram: d, onChange: oc } = latest.current;
      oc({ ...d, nodes: snap.nodes, edges: snap.edges, viewport: rf.getViewport(), updatedAt: Date.now() });
    },
    [rf],
  );

  useEffect(() => {
    if (nodes.some((n) => n.dragging)) return;
    const t = window.setTimeout(() => {
      const snap = snapshot(nodes, edges);
      const key = JSON.stringify(snap);
      if (key === lastKey.current) return;
      if (last.current) {
        past.current.push(last.current);
        if (past.current.length > 150) past.current.shift();
        future.current = [];
      }
      last.current = snap;
      lastKey.current = key;
      persist(snap);
      syncHist();
    }, 250);
    return () => window.clearTimeout(t);
  }, [nodes, edges, persist]);

  // Al cambiar de diagrama o cerrar, guardamos lo último sin esperar.
  useEffect(
    () => () => {
      const { nodes: n, edges: e } = latest.current;
      const snap = snapshot(n, e);
      if (JSON.stringify(snap) !== lastKey.current) persist(snap);
    },
    [persist],
  );

  const restore = useCallback(
    (snap: Snap) => {
      last.current = snap;
      lastKey.current = JSON.stringify(snap);
      setNodes(snap.nodes);
      setEdges(snap.edges);
      persist(snap);
      syncHist();
    },
    [setNodes, setEdges, persist],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev || !last.current) return;
    future.current.push(last.current);
    restore(prev);
  }, [restore]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next || !last.current) return;
    past.current.push(last.current);
    restore(next);
  }, [restore]);

  /* ---------------- Nombres de flujos que salen de un almacén ---------------- */
  // En un DFD, lo que sale de un almacén se llama igual que lo que entra. Los flujos de salida
  // copian el nombre del flujo de entrada mientras el usuario no les ponga otro (syncName: false).
  useEffect(() => {
    if (type !== 'dfd' && type !== 'context') return;
    const stores = new Set(nodes.filter((n) => n.data.kind === 'store').map((n) => n.id));
    if (!stores.size) return;
    const incoming = new Map<string, string>();
    for (const e of edges) {
      const name = e.data?.label?.trim();
      if (stores.has(e.target) && name && !incoming.has(e.target)) incoming.set(e.target, name);
    }
    const fixes = edges.filter((e) => {
      if (!stores.has(e.source) || e.data?.syncName === false) return false;
      const name = incoming.get(e.source);
      return !!name && e.data?.label !== name;
    });
    if (fixes.length) {
      const ids = new Set(fixes.map((e) => e.id));
      setEdges((es) => es.map((e) => (ids.has(e.id) ? { ...e, data: { ...e.data!, label: incoming.get(e.source)! } } : e)));
    }
  }, [type, nodes, edges, setEdges]);

  /* ---------------- Alta de elementos ---------------- */
  const addNode = useCallback(
    (kind: NodeKind, defaults?: Partial<NodeData>, at?: { x: number; y: number }) => {
      if (type === 'context' && kind === 'process' && rf.getNodes().some((n) => n.data.kind === 'process')) {
        notify('El diagrama de contexto tiene un único proceso: el sistema. Usá un DFD para descomponerlo.');
        return;
      }
      const size = NODE_KINDS[kind].size ?? { width: 160, height: 110 };
      let pos = at;
      if (!pos) {
        const r = wrapper.current!.getBoundingClientRect();
        const c = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        pos = { x: c.x, y: c.y };
        // Evitamos apilar el elemento nuevo encima de otro: buscamos un lugar libre cerca del centro
        const free = (q: { x: number; y: number }) =>
          !rf.getNodes().some((n) => {
            if (n.data.kind === 'boundary') return false;
            const w = n.measured?.width ?? n.width ?? 0;
            const h = n.measured?.height ?? n.height ?? 0;
            const gap = 30;
            return (
              q.x - size.width / 2 < n.position.x + w + gap &&
              q.x + size.width / 2 > n.position.x - gap &&
              q.y - size.height / 2 < n.position.y + h + gap &&
              q.y + size.height / 2 > n.position.y - gap
            );
          });
        search: for (let ring = 1; ring <= 12 && !free(pos); ring++) {
          for (let k = 0; k < ring * 8; k++) {
            const a = (k / (ring * 8)) * Math.PI * 2;
            const q = { x: c.x + Math.cos(a) * ring * 70, y: c.y + Math.sin(a) * ring * 55 };
            if (free(q)) {
              pos = q;
              break search;
            }
          }
        }
      }
      const extra: Partial<NodeData> = { ...defaults };
      if ((type === 'dfd' && (kind === 'store' || kind === 'process')) || ((type === 'dfd' || type === 'context') && kind === 'external'))
        extra.number = nextNumber(rf.getNodes(), kind)!;
      const n = makeNode(kind, { x: Math.round(pos.x - size.width / 2), y: Math.round(pos.y - size.height / 2) }, extra);
      n.selected = true;
      setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })), n]);
    },
    [rf, setNodes, type, notify],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData('application/diagramador');
      if (!raw) return;
      e.preventDefault();
      const item = JSON.parse(raw) as { kind: NodeKind; defaults?: Partial<NodeData> };
      addNode(item.kind, item.defaults, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    },
    [addNode, rf],
  );

  /* ---------------- Conexiones ---------------- */
  const createEdge = useCallback(
    (source: string, target: string) => {
      const s = rf.getNode(source);
      const t = rf.getNode(target);
      if (!s || !t) return;
      const { kind, error } = pickEdgeKind(type, notation, edgeKind, s.data.kind, t.data.kind, source === target);
      if (error) {
        notify(error);
        return;
      }
      if (kind !== edgeKind && kind !== 'noteAnchor') notify(`Se usó «${EDGE_KINDS[kind].label}» porque «${EDGE_KINDS[edgeKind].label}» no es válida entre esos elementos.`, 'info');
      const e = makeEdge(type, kind, source, target);
      setEdges((es) => [...es, e]);
    },
    [rf, type, notation, edgeKind, setEdges, notify],
  );

  const reconnect = useCallback(
    (edgeId: string, end: 'source' | 'target', nodeId: string) => {
      const e = rf.getEdge(edgeId) as DEdge | undefined;
      if (!e?.data) return;
      const source = end === 'source' ? nodeId : e.source;
      const target = end === 'target' ? nodeId : e.target;
      if (source === e.source && target === e.target) return;
      const s = rf.getNode(source);
      const t = rf.getNode(target);
      if (!s || !t) return;
      const { kind, error } = pickEdgeKind(type, notation, e.data.kind, s.data.kind, t.data.kind, source === target);
      if (error) {
        notify(error);
        return;
      }
      if (kind !== e.data.kind) notify(`Se cambió a «${EDGE_KINDS[kind].label}» porque «${EDGE_KINDS[e.data.kind].label}» no es válida entre esos elementos.`, 'info');
      setEdges((es) =>
        es.map((x) => (x.id === edgeId ? { ...x, source, target, sourceHandle: null, targetHandle: null, data: { ...x.data!, kind, bend: undefined } } : x)),
      );
    },
    [rf, type, notation, setEdges, notify],
  );

  const connectStart = useRef<{ x: number; y: number } | null>(null);
  const handledByOnConnect = useRef(false);

  const onConnect = useCallback(
    (c: Connection) => {
      handledByOnConnect.current = true;
      if (c.source && c.target) createEdge(c.source, c.target);
    },
    [createEdge],
  );

  // Permite soltar la flecha en CUALQUIER parte del nodo destino, no solo en sus puntos.
  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (handledByOnConnect.current) {
        handledByOnConnect.current = false;
        return;
      }
      const from = state.fromNode;
      if (!from) return;
      const pt = 'changedTouches' in event ? event.changedTouches[0] : event;
      const el = document.elementFromPoint(pt.clientX, pt.clientY)?.closest('.react-flow__node') as HTMLElement | null;
      const targetId = el?.dataset.id;
      if (!targetId) return;
      if (targetId === from.id) {
        const st = connectStart.current;
        if (!st || Math.hypot(pt.clientX - st.x, pt.clientY - st.y) < 40) return; // clic accidental
      }
      createEdge(from.id, targetId);
    },
    [createEdge],
  );

  /* ---------------- Mover el límite del sistema con su contenido ---------------- */
  const dragGroup = useRef<{ id: string; start: { x: number; y: number }; members: Map<string, { x: number; y: number }> } | null>(null);
  const onNodeDragStart: OnNodeDrag<DNode> = useCallback(
    (_e, node) => {
      dragGroup.current = null;
      if (node.data.kind !== 'boundary') return;
      const b = { x: node.position.x, y: node.position.y, w: node.measured?.width ?? node.width ?? 0, h: node.measured?.height ?? node.height ?? 0 };
      const members = new Map<string, { x: number; y: number }>();
      for (const n of rf.getNodes()) {
        if (n.id === node.id || n.selected) continue;
        const w = n.measured?.width ?? n.width ?? 0;
        const h = n.measured?.height ?? n.height ?? 0;
        const cx = n.position.x + w / 2;
        const cy = n.position.y + h / 2;
        if (cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h) members.set(n.id, { ...n.position });
      }
      dragGroup.current = { id: node.id, start: { ...node.position }, members };
    },
    [rf],
  );
  const onNodeDrag: OnNodeDrag<DNode> = useCallback(
    (_e, node) => {
      const g = dragGroup.current;
      if (!g || g.id !== node.id || g.members.size === 0) return;
      const dx = node.position.x - g.start.x;
      const dy = node.position.y - g.start.y;
      setNodes((ns) =>
        ns.map((n) => {
          const p = g.members.get(n.id);
          return p ? { ...n, position: { x: p.x + dx, y: p.y + dy } } : n;
        }),
      );
    },
    [setNodes],
  );

  /* ---------------- Selección con Shift + arrastrar ---------------- */
  // React Flow solo selecciona relaciones cuyos dos extremos quedaron seleccionados. Acá además
  // seleccionamos toda relación que pase por el rectángulo, aunque no toque ningún elemento.
  const boxStart = useRef<{ x: number; y: number } | null>(null);
  const onSelectionStart = useCallback(
    (e: React.MouseEvent) => {
      boxStart.current = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
    },
    [rf],
  );
  const onSelectionEnd = useCallback(
    (e: React.MouseEvent) => {
      const a = boxStart.current;
      boxStart.current = null;
      if (!a) return;
      const b = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      if (x2 - x1 < 3 && y2 - y1 < 3) return;
      const inside = (p: { x: number; y: number }) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2;
      const hit = new Set<string>();
      wrapper.current?.querySelectorAll<SVGGElement>('.react-flow__edge').forEach((g) => {
        const id = g.getAttribute('data-id');
        const path = g.querySelector<SVGPathElement>('path:not(.react-flow__edge-interaction)');
        if (!id || !path) return;
        const len = path.getTotalLength();
        const steps = Math.max(8, Math.ceil(len / 6));
        for (let i = 0; i <= steps; i++) {
          if (inside(path.getPointAtLength((len * i) / steps))) {
            hit.add(id);
            return;
          }
        }
      });
      // React Flow además marca todas las relaciones conectadas a los elementos seleccionados,
      // aunque pasen lejos del rectángulo. Dejamos seleccionadas exactamente las que lo cruzan.
      setTimeout(() => setEdges((es) => es.map((ed) => (!!ed.selected === hit.has(ed.id) ? ed : { ...ed, selected: hit.has(ed.id) }))), 0);
    },
    [rf, setEdges],
  );

  /* ---------------- Copiar / pegar / duplicar ---------------- */
  const clipboard = useRef<Snap | null>(null);
  const copy = useCallback(() => {
    const sel = rf.getNodes().filter((n) => n.selected);
    if (!sel.length) return false;
    const ids = new Set(sel.map((n) => n.id));
    clipboard.current = snapshot(
      sel,
      rf.getEdges().filter((e) => ids.has(e.source) && ids.has(e.target)),
    );
    return true;
  }, [rf]);
  const paste = useCallback(() => {
    const clip = clipboard.current;
    if (!clip) return;
    const map = new Map<string, string>();
    const all = [...rf.getNodes()];
    const newNodes = clip.nodes.map((n) => {
      const id = uid('n');
      map.set(n.id, id);
      const data = { ...n.data };
      // Copiar una entidad externa o una demora crea un duplicado (mismo identificador); los procesos se renumeran
      if (type === 'dfd' && data.kind === 'process') data.number = nextNumber(all, data.kind)!;
      const copy = { ...n, id, selected: true, position: { x: n.position.x + 30, y: n.position.y + 30 }, data };
      all.push(copy);
      return copy;
    });
    const newEdges = clip.edges.map((e) => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)!, data: e.data ? { ...e.data } : e.data }));
    clipboard.current = { nodes: newNodes, edges: newEdges };
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...newNodes]);
    setEdges((es) => [...es.map((e) => ({ ...e, selected: false })), ...newEdges]);
  }, [setNodes, setEdges, rf, type]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      } else if (k === 'c') {
        copy();
      } else if (k === 'v') {
        paste();
      } else if (k === 'd') {
        e.preventDefault();
        if (copy()) paste();
      } else if (k === 'a') {
        e.preventDefault();
        setNodes((ns) => ns.map((n) => ({ ...n, selected: true })));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, copy, paste, setNodes]);

  /* ---------------- Exportar ---------------- */
  const exportImage = useCallback(
    async (fmt: 'png' | 'svg') => {
      const ns = rf.getNodes();
      if (!ns.length) return notify('El diagrama está vacío.', 'info');
      setNodes((x) => x.map((n) => ({ ...n, selected: false })));
      setEdges((x) => x.map((n) => ({ ...n, selected: false })));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const b = getNodesBounds(ns);
      const pad = 60;
      const w = Math.ceil(b.width + pad * 2);
      const h = Math.ceil(b.height + pad * 2);
      const el = wrapper.current!.querySelector('.react-flow__viewport') as HTMLElement;
      const opts = {
        backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() || '#ffffff',
        width: w,
        height: h,
        pixelRatio: 2,
        style: { width: `${w}px`, height: `${h}px`, transform: `translate(${pad - b.x}px, ${pad - b.y}px) scale(1)` },
        filter: (node: HTMLElement) => {
          const c = node.classList;
          return !c || !(c.contains('react-flow__handle') || c.contains('react-flow__resize-control') || c.contains('bend-handle') || c.contains('end-handle') || c.contains('issue-badge'));
        },
      };
      wrapper.current!.classList.add('exporting');
      try {
        const url = fmt === 'png' ? await toPng(el, opts) : await toSvg(el, opts);
        download(url, `${safeName(diagram.name)}.${fmt}`);
      } catch (err) {
        console.error(err);
        notify('No se pudo exportar la imagen.');
      } finally {
        wrapper.current?.classList.remove('exporting');
      }
    },
    [rf, setNodes, setEdges, diagram.name, notify],
  );

  const exportJson = useCallback(() => {
    const snap = snapshot(rf.getNodes(), rf.getEdges());
    const doc = { format: FILE_FORMAT, name: diagram.name, type, notation, nodes: snap.nodes, edges: snap.edges };
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download(url, `${safeName(diagram.name)}.diagrama.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [rf, diagram.name, type, notation]);

  const [arranging, setArranging] = useState(false);
  const rearrange = useCallback(async () => {
    setArranging(true);
    try {
      const res = await autoLayout(type, notation, rf.getNodes(), rf.getEdges());
      if (!res.improved) {
        notify(
          res.before.crossings || res.before.throughNodes
            ? 'No encontré una disposición mejor que la actual.' + (type === 'dfd' || type === 'context' ? ' Probá duplicar entidades externas o almacenes (copiar y pegar) para evitar cruces.' : '')
            : 'El diagrama ya no tiene flechas cruzadas.',
          'info',
        );
        return;
      }
      setNodes((ns) => ns.map((n) => (res.positions.has(n.id) ? { ...n, position: res.positions.get(n.id)! } : n)));
      setEdges((es) => es.map((e) => (e.data?.bend ? { ...e, data: { ...e.data, bend: undefined } } : e)));
      window.setTimeout(() => rf.fitView({ padding: 0.15, duration: 300 }), 50);
      const left = res.score.crossings;
      notify(
        `Reordenado: cruces ${res.before.crossings} → ${left}.` +
          (left && (type === 'dfd' || type === 'context') ? ' Para eliminar los que quedan, duplicá la entidad externa o el almacén involucrado (copiar y pegar).' : '') +
          ' Ctrl+Z para volver atrás.',
        'info',
      );
    } finally {
      setArranging(false);
    }
  }, [rf, type, notation, setNodes, setEdges, notify]);

  /* ---------------- Edición desde el panel de propiedades ---------------- */
  const selNodes = nodes.filter((n) => n.selected);
  const selEdges = edges.filter((e) => e.selected);

  const updateNode = useCallback((id: string, patch: Partial<NodeData>) => rf.updateNodeData(id, patch), [rf]);
  const updateEdge = useCallback(
    (id: string, patch: Partial<DEdge['data']>) => setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data!, ...patch } } : e))),
    [setEdges],
  );
  const reverseEdge = useCallback(
    (id: string) =>
      setEdges((es) =>
        es.map((e) =>
          e.id === id
            ? {
                ...e,
                source: e.target,
                target: e.source,
                data: {
                  ...e.data!,
                  sourceLabel: e.data?.targetLabel,
                  targetLabel: e.data?.sourceLabel,
                  sourceCard: e.data?.targetCard,
                  targetCard: e.data?.sourceCard,
                  labelOffsets: e.data?.labelOffsets && { ...e.data.labelOffsets, source: e.data.labelOffsets.target, target: e.data.labelOffsets.source },
                },
              }
            : e,
        ),
      ),
    [setEdges],
  );
  const changeEdgeKind = useCallback(
    (id: string, kind: EdgeKind) => {
      const e = rf.getEdge(id);
      if (!e) return;
      const s = rf.getNode(e.source);
      const t = rf.getNode(e.target);
      if (!s || !t) return;
      const err = validateConnection(type, kind, s.data.kind, t.data.kind, s.id === t.id);
      if (err) {
        notify(err);
        return;
      }
      const oldDefault = EDGE_KINDS[e.data!.kind].defaultLabel ?? '';
      const label = !e.data?.label || e.data.label === oldDefault ? EDGE_KINDS[kind].defaultLabel ?? '' : e.data.label;
      updateEdge(id, { kind, label });
    },
    [rf, type, updateEdge, notify],
  );
  const deleteSelection = useCallback(() => {
    rf.deleteElements({ nodes: rf.getNodes().filter((n) => n.selected), edges: rf.getEdges().filter((e) => e.selected) });
  }, [rf]);

  // Encuadre inicial cuando el diagrama no tiene una vista guardada
  const initialized = useNodesInitialized();
  const didFit = useRef(!!diagram.viewport);
  useEffect(() => {
    if (initialized && !didFit.current) {
      didFit.current = true;
      rf.fitView({ padding: 0.15, maxZoom: 1.2 });
    }
  }, [initialized, rf]);

  // Revisión del DFD: solo se recalcula cuando cambia la estructura (no al arrastrar)
  const numKey = type === 'dfd' || type === 'context' ? nodes.map((n) => n.data.number ?? '').join(',') : '';
  const structKey =
    type === 'dfd' || type === 'context'
      ? nodes.map((n) => `${n.id}:${n.data.kind}:${n.data.label}`).join(',') + '|' + edges.map((e) => `${e.source}>${e.target}:${e.data?.kind}:${e.data?.label}`).join(',')
      : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const issues = useMemo(() => dfdIssues(type, nodes, edges), [type, structKey, numKey]);
  // Coherencia entre diagrama de contexto y DFD de la misma carpeta
  const siblingKey = siblings.map((d) => `${d.id}:${d.updatedAt}`).join(',');
  const { edgeIssues, generalIssues } = useMemo(() => {
    const edgeIssues = new Map<string, string>();
    const generalIssues: string[] = [];
    const dfds = siblings.filter((d) => d.type === 'dfd');
    if (type === 'context' && dfds.length) {
      for (const f of contextFlowsMissing({ nodes, edges }, dfds))
        if (f.edgeId)
          edgeIssues.set(
            f.edgeId,
            `El flujo «${f.label}» (${f.dir === 'in' ? `${f.entityLabel} → sistema` : `sistema → ${f.entityLabel}`}) no está en ${dfds.length > 1 ? 'ningún DFD' : `el DFD «${dfds[0].name}»`} de la carpeta.`,
          );
    }
    if (type === 'dfd') {
      for (const c of siblings.filter((d) => d.type === 'context'))
        for (const f of contextFlowsMissing(c, [{ nodes, edges }, ...dfds]))
          generalIssues.push(
            `Falta el flujo «${f.label}» (${f.dir === 'in' ? `${f.entityLabel} → sistema` : `sistema → ${f.entityLabel}`}) del diagrama de contexto «${c.name}».`,
          );
    }
    for (const [id, msg] of dfdFlowIssues(type, nodes, edges)) edgeIssues.set(id, msg);
    return { edgeIssues, generalIssues };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, structKey, siblingKey, numKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const duplicates = useMemo(() => (type === 'dfd' || type === 'context' ? new Set(duplicateGroups(nodes).keys()) : new Set<string>()), [type, structKey, numKey]);
  const ports = useMemo(() => edgePorts(new Map(nodes.map((n) => [n.id, nodeBox(n, notation)])), edges), [nodes, edges, notation]);
  const ctx = useMemo(() => ({ type, notation, issues, reconnect, edgeIssues, duplicates }), [type, notation, issues, reconnect, edgeIssues, duplicates]);

  return (
    <DiagramContext.Provider value={ctx}>
      <PortsContext.Provider value={ports}>
      <div className="editor">
        <div className="toolbar">
          <button onClick={undo} disabled={!hist.undo} title="Deshacer (Ctrl+Z)">
            ↶ Deshacer
          </button>
          <button onClick={redo} disabled={!hist.redo} title="Rehacer (Ctrl+Y)">
            ↷ Rehacer
          </button>
          <span className="sep" />
          <button onClick={() => rf.fitView({ padding: 0.15, duration: 300 })} title="Ver todo el diagrama">
            ⤢ Encuadrar
          </button>
          {type !== 'usecase' && (
            <button onClick={rearrange} disabled={arranging} title="Reacomoda los elementos para que las flechas no se crucen ni atraviesen otros elementos">
              {arranging ? '⏳ Reordenando…' : '⇄ Reordenar'}
            </button>
          )}
          <span className="sep" />
          {saveState === 'permission' ? (
            <button onClick={onReconnect} title="El navegador pide permiso otra vez para guardar en el archivo de tu PC">
              ⚠ Reconectar archivo
            </button>
          ) : (
            <button
              onClick={onSave ?? exportJson}
              className={saveState ? 'saved' : ''}
              title={
                saveState === 'folder'
                  ? 'Se guarda solo en la carpeta de tu PC'
                  : saveState === 'file'
                    ? 'Se guarda solo en su archivo de tu PC'
                    : onSave
                      ? 'Guardar en un archivo de tu PC; después los cambios se guardan solos'
                      : 'Descargar el diagrama como archivo .json (se puede volver a abrir)'
              }
            >
              {saveState ? '✓ Guardado en la PC' : '⭳ Guardar archivo'}
            </button>
          )}
          <button onClick={() => exportImage('png')}>🖼 Exportar PNG</button>
          <button onClick={() => exportImage('svg')}>Exportar SVG</button>
          <span className="spacer" />
          <span className="hint">Borde de un elemento: sacar flecha · Centro: mover · Doble clic: editar texto · Supr: borrar</span>
        </div>
        <div className="workspace">
          <Palette type={type} notation={notation} edgeKinds={kinds} edgeKind={edgeKind} onEdgeKind={setEdgeKind} onAdd={(k, d) => addNode(k, d)} />
          <div className="canvas" ref={wrapper} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            <ReactFlow<DNode, DEdge>
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              connectionMode={ConnectionMode.Loose}
              connectionLineType={ConnectionLineType.Straight}
              connectionRadius={30}
              onConnect={onConnect}
              onConnectStart={(e) => {
                const p = 'touches' in e ? e.touches[0] : e;
                connectStart.current = { x: p.clientX, y: p.clientY };
                handledByOnConnect.current = false;
              }}
              onConnectEnd={onConnectEnd}
              onNodeDragStart={onNodeDragStart}
              onNodeDrag={onNodeDrag}
              snapToGrid
              snapGrid={[10, 10]}
              deleteKeyCode={['Delete', 'Backspace']}
              multiSelectionKeyCode={['Meta', 'Control']}
              selectionKeyCode="Shift"
              selectionMode={SelectionMode.Partial}
              onSelectionStart={onSelectionStart}
              onSelectionEnd={onSelectionEnd}
              defaultViewport={diagram.viewport}
              minZoom={0.1}
              maxZoom={3}
              elevateEdgesOnSelect
              onMoveEnd={() => persist(snapshot(rf.getNodes(), rf.getEdges()))}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color={theme === 'dark' ? '#2f3a48' : '#c9ced6'} />
              <Controls showInteractive={false} />
              <LabelLayer />
              <MiniMap
                pannable
                zoomable
                nodeColor={theme === 'dark' ? '#3a4656' : '#dbe4ee'}
                nodeStrokeColor={theme === 'dark' ? '#8796a8' : '#555'}
                maskColor={theme === 'dark' ? 'rgba(10,14,20,0.6)' : 'rgba(240,242,245,0.7)'}
              />
            </ReactFlow>
            {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
          </div>
          <Inspector
            diagram={diagram}
            folders={folders}
            onDiagramChange={(patch) => onChange({ ...latest.current.diagram, ...snapshot(rf.getNodes(), rf.getEdges()), ...patch, updatedAt: Date.now() })}
            nodes={selNodes}
            edges={selEdges}
            edgeKinds={kinds}
            updateNode={updateNode}
            updateEdge={updateEdge}
            changeEdgeKind={changeEdgeKind}
            reverseEdge={reverseEdge}
            deleteSelection={deleteSelection}
            nodeName={(id) => rf.getNode(id)?.data.label ?? '?'}
            issues={issues}
            edgeIssues={edgeIssues}
            generalIssues={generalIssues}
            fromStore={(id) => (type === 'dfd' || type === 'context') && rf.getNode(id)?.data.kind === 'store'}
          />
        </div>
      </div>
      </PortsContext.Provider>
    </DiagramContext.Provider>
  );
}
