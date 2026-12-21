import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor from './components/Editor';
import DictionaryEditor from './components/DictionaryEditor';
import {
  DIAGRAM_TYPES,
  FILE_FORMAT,
  collectDictionary,
  defaultNotation,
  diagramTypeLabel,
  isDictionary,
  mergeDictionary,
  addReferencedEntries,
  upgradeDictionary,
  upgradeDiagram,
  syncStoreFlows,
  contextFromDfd,
  externalsFromContext,
  uid,
  type Diagram,
  type DiagramType,
  type Dictionary,
  type Doc,
  type DiskFile,
  type Folder,
  type Notation,
} from './model';
import { sampleDiagrams } from './samples';
import {
  DISK_SUPPORTED,
  docToJson,
  dropHandle,
  fileNamesIn,
  folderToJson,
  hasPermission,
  isAbort,
  loadHandles,
  pickFolder,
  pickSaveFile,
  readDir,
  removeInDir,
  safeFileName,
  saveHandle,
  writeFile,
  writeInDir,
  type DirHandle,
} from './disk';
import './App.css';

const STORAGE_KEY = 'diagramador.diagramas.v1';
const FOLDERS_KEY = 'diagramador.carpetas.v1';
const CURRENT_KEY = 'diagramador.actual';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function makeDictionary(name: string, folderId: string | null, docs: Doc[]): Dictionary {
  const diagrams = docs.filter((d): d is Diagram => !isDictionary(d) && (d.folderId ?? null) === folderId);
  const { entries } = mergeDictionary([], collectDictionary(diagrams));
  return { kind: 'dictionary', id: newId(), name, folderId, entries, updatedAt: Date.now() };
}

/** Primera vez: una carpeta «Ejemplos» con un diagrama de cada tipo y un diccionario. */
function initialState(): { docs: Doc[]; folders: Folder[] } {
  const docs = read<Doc[]>(STORAGE_KEY);
  const folders = read<Folder[]>(FOLDERS_KEY);
  if (Array.isArray(docs)) return { docs: docs.map((d) => (isDictionary(d) ? upgradeDictionary(d) : upgradeDiagram(d))), folders: Array.isArray(folders) ? folders : [] };
  const f: Folder = { id: uid('f'), name: 'Ejemplos' };
  const samples: Doc[] = sampleDiagrams().map((d) => ({ ...d, folderId: f.id }));
  const dict = makeDictionary('Ejemplo: diccionario de datos', f.id, samples);
  const content: Record<string, string> = {
    pedido: 'Datos_Pedido',
    'pedido válido': 'Datos_Pedido',
    Pedidos: 'Datos_Pedido',
    'lista de precios': 'Producto *(1,n)',
    Productos: 'Producto',
    factura: 'Comprobante',
  };
  for (const e of dict.entries) e.composition = content[e.name] ?? '';
  dict.entries.push(
    ...([
      ['Datos_Pedido', 'estructura', 'Número_Pedido\nFecha_Pedido\nCódigo_Cliente\nArtículo_Pedido *(1,n)\n(Observaciones)', 'Lo que el cliente encarga en cada compra.'],
      ['Artículo_Pedido', 'estructura', 'Código_Artículo\nCantidad', ''],
      ['Producto', 'estructura', 'Código_Artículo\nDescripción_Artículo\nPrecio_Unitario', ''],
      ['Comprobante', 'estructura', 'Tipo_Factura\nNúmero_Factura\nFecha_Factura\nArtículo_Pedido *(1,n)\n[ CUIT_Cliente / DNI_Cliente ]\nImporte_Total', ''],
      ['Número_Pedido', 'elemento', 'numérico 8', ''],
      ['Fecha_Pedido', 'elemento', 'fecha (dd/mm/aaaa)', ''],
      ['Código_Cliente', 'elemento', 'numérico 6', ''],
      ['Observaciones', 'elemento', 'carácter 200', ''],
      ['Código_Artículo', 'elemento', 'alfanumérico 10', ''],
      ['Cantidad', 'elemento', 'numérico 4 (mayor a 0)', ''],
      ['Descripción_Artículo', 'elemento', 'carácter 60', ''],
      ['Precio_Unitario', 'elemento', 'numérico 10,2', ''],
      ['Tipo_Factura', 'elemento', 'carácter 1 (A/B/C)', ''],
    ] as const).map(([name, type, composition, description]) => ({ id: uid('dd'), name, type, composition, description, where: [], fromDiagrams: false })),
  );
  dict.entries = addReferencedEntries(dict.entries).entries;
  return { docs: [...samples, dict], folders: [f] };
}

/** Convierte el contenido de un archivo .json en un diagrama o diccionario (o lanza error). */
function parseDoc(doc: Record<string, unknown>, fallbackName: string, folderId: string | null): Doc {
  if (doc.format !== FILE_FORMAT) throw new Error('formato');
  const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name : fallbackName;
  if (doc.kind === 'dictionary' && Array.isArray(doc.entries))
    return upgradeDictionary({ kind: 'dictionary', id: newId(), name, entries: doc.entries, folderId, updatedAt: Date.now() });
  if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges) || !DIAGRAM_TYPES.some((t) => t.id === doc.type)) throw new Error('formato');
  return upgradeDiagram({
    id: newId(),
    name,
    type: doc.type as DiagramType,
    notation: (doc.notation as Notation) ?? defaultNotation(doc.type as DiagramType),
    nodes: doc.nodes,
    edges: doc.edges,
    folderId,
    updatedAt: Date.now(),
  });
}

function download(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stemRe = (base: string) => new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(\\d+\\))?\\.json$`, 'i');

/** Nombre de archivo para un documento dentro de una carpeta, sin pisar otros. */
function fileNameFor(doc: Doc, folderId: string, used: Set<string>): string {
  const f = doc.file;
  if (f && f.folder === folderId && f.for === doc.name) return f.name;
  const base = safeFileName(doc.name);
  if (f && f.folder === folderId && stemRe(base).test(f.name)) return f.name;
  for (let i = 1; ; i++) {
    const n = i === 1 ? `${base}.json` : `${base} (${i}).json`;
    if (!used.has(n.toLowerCase())) return n;
  }
}

type Theme = 'light' | 'dark';
const THEME_KEY = 'diagramador.tema';
function initialTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    /* sin almacenamiento */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const newId = () => `d_${Math.random().toString(36).slice(2, 10)}`;

type Dialog = { kind: 'diagram' | 'dictionary' | 'folder'; folderId: string | null } | null;

export default function App() {
  const [init] = useState(initialState);
  const [docs, setDocs] = useState<Doc[]>(init.docs);
  const [folders, setFolders] = useState<Folder[]>(init.folders);
  const [currentId, setCurrentId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CURRENT_KEY);
    } catch {
      return null;
    }
  });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    write(THEME_KEY, theme);
  }, [theme]);

  const current = docs.find((d) => d.id === currentId) ?? docs[0] ?? null;
  const currentFolder = current?.folderId ?? null;

  // Guardado automático en el navegador
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!write(STORAGE_KEY, docs) || !write(FOLDERS_KEY, folders))
        setError('No se pudo guardar en el navegador (¿almacenamiento lleno?). Descargá tus diagramas como archivo.');
    }, 300);
    return () => window.clearTimeout(t);
  }, [docs, folders]);

  useEffect(() => {
    if (current) write(CURRENT_KEY, current.id);
  }, [current]);

  const onChange = useCallback((d: Doc) => {
    setDocs((list) => list.map((x) => (x.id === d.id ? d : x)));
  }, []);

  /* ---------------- Guardado en la PC ---------------- */
  const handles = useRef(new Map<string, FileSystemHandle>()); // 'folder:<id>' o 'doc:<id>'
  const [links, setLinks] = useState<Record<string, 'ok' | 'permission'>>({});
  const written = useRef(new Map<string, string>());
  const reserved = useRef(new Map<string, Set<string>>()); // nombres que ya había en la carpeta al vincularla
  const [diskMsg, setDiskMsg] = useState<string | null>(null);
  const latestDocs = useRef(docs);
  useEffect(() => {
    latestDocs.current = docs;
  }, [docs]);
  const say = useCallback((m: string) => {
    setDiskMsg(m);
    window.setTimeout(() => setDiskMsg((x) => (x === m ? null : x)), 5000);
  }, []);

  useEffect(() => {
    if (!DISK_SUPPORTED) return;
    loadHandles().then(async (m) => {
      const next: Record<string, 'ok' | 'permission'> = {};
      for (const [k, h] of m) {
        handles.current.set(k, h);
        next[k] = (await hasPermission(h, false).catch(() => false)) ? 'ok' : 'permission';
      }
      setLinks(next);
    });
  }, []);

  const queue = useRef(Promise.resolve());
  const sync = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const list = latestDocs.current;
      const updates = new Map<string, DiskFile | undefined>();
      const used = new Map<string, Set<string>>();
      const usedIn = (fid: string) => {
        if (!used.has(fid)) {
          const set = new Set(reserved.current.get(fid) ?? []);
          for (const d of list) if (d.file && d.file.folder === fid && d.folderId === fid) set.add(d.file.name.toLowerCase());
          used.set(fid, set);
        }
        return used.get(fid)!;
      };
      try {
        for (const doc of list) {
          const fk = doc.folderId ? `folder:${doc.folderId}` : null;
          const prev = doc.file;
          const prevKey = prev ? `folder:${prev.folder}` : null;
          if (fk && links[fk] === 'ok') {
            const dir = handles.current.get(fk) as DirHandle;
            const set = usedIn(doc.folderId!);
            if (prev && prev.folder === doc.folderId) set.delete(prev.name.toLowerCase());
            const name = fileNameFor(doc, doc.folderId!, set);
            set.add(name.toLowerCase());
            const sig = `${doc.updatedAt}|${fk}|${name}`;
            if (written.current.get(doc.id) !== sig) {
              await writeInDir(dir, name, docToJson(doc));
              written.current.set(doc.id, sig);
            }
            if (prev && prevKey && links[prevKey] === 'ok' && (prev.folder !== doc.folderId || prev.name !== name))
              await removeInDir(handles.current.get(prevKey) as DirHandle, prev.name);
            if (!prev || prev.folder !== doc.folderId || prev.name !== name || prev.for !== doc.name)
              updates.set(doc.id, { folder: doc.folderId!, name, for: doc.name });
            continue;
          }
          if (prev && prev.folder !== doc.folderId && prevKey && links[prevKey] === 'ok') {
            // Se sacó de la carpeta vinculada: el archivo se va de esa carpeta
            await removeInDir(handles.current.get(prevKey) as DirHandle, prev.name);
            updates.set(doc.id, undefined);
          }
          const dk = `doc:${doc.id}`;
          if (links[dk] === 'ok') {
            const sig = `${doc.updatedAt}|${dk}`;
            if (written.current.get(doc.id) !== sig) {
              await writeFile(handles.current.get(dk) as FileSystemFileHandle, docToJson(doc));
              written.current.set(doc.id, sig);
            }
          }
        }
      } catch (e) {
        setError(`No se pudo guardar en la PC: ${(e as Error).message}`);
      }
      if (updates.size) setDocs((l) => l.map((d) => (updates.has(d.id) ? { ...d, file: updates.get(d.id) } : d)));
    });
    return queue.current;
  }, [links]);

  useEffect(() => {
    const t = window.setTimeout(sync, 600);
    return () => window.clearTimeout(t);
  }, [docs, sync]);

  const setLink = (key: string, v: 'ok' | 'permission' | null) =>
    setLinks((l) => {
      const n = { ...l };
      if (v) n[key] = v;
      else delete n[key];
      return n;
    });

  const sameDirAs = async (dir: DirHandle) => {
    for (const [k, h] of handles.current) if (k.startsWith('folder:') && (await h.isSameEntry(dir).catch(() => false))) return k.slice(7);
    return null;
  };

  /** Vincula una carpeta de la app con una carpeta de la PC y guarda ahí todo su contenido. */
  const linkFolder = async (f: Folder) => {
    try {
      const dir = await pickFolder();
      const other = await sameDirAs(dir);
      if (other && other !== f.id) {
        setError(`Esa carpeta de la PC ya está vinculada con «${folders.find((x) => x.id === other)?.name ?? 'otra carpeta'}».`);
        return;
      }
      reserved.current.set(f.id, await fileNamesIn(dir));
      handles.current.set(`folder:${f.id}`, dir);
      await saveHandle(`folder:${f.id}`, dir);
      setDocs((l) => l.map((d) => (d.folderId === f.id && d.file?.folder === f.id ? { ...d, file: undefined } : d)));
      setFolders((l) => l.map((x) => (x.id === f.id ? { ...x, disk: dir.name } : x)));
      setLink(`folder:${f.id}`, 'ok');
      say(`«${f.name}» se guarda ahora en la carpeta «${dir.name}» de tu PC. Cada cambio se guarda solo.`);
    } catch (e) {
      if (!isAbort(e)) setError(`No se pudo usar esa carpeta: ${(e as Error).message}`);
    }
  };

  /** Abre una carpeta de la PC con todos sus diagramas y diccionarios. */
  const openDiskFolder = async () => {
    try {
      const dir = await pickFolder();
      const existing = await sameDirAs(dir);
      if (existing && folders.some((x) => x.id === existing)) {
        setFolders((l) => l.map((x) => (x.id === existing ? { ...x, collapsed: false } : x)));
        if (links[`folder:${existing}`] !== 'ok') await reconnect(`folder:${existing}`);
        say('Esa carpeta ya estaba abierta.');
        return;
      }
      const files = await readDir(dir);
      const f: Folder = { id: uid('f'), name: dir.name, disk: dir.name };
      const opened: Doc[] = [];
      for (const { fileName, json } of files) {
        try {
          const d = parseDoc(json as Record<string, unknown>, fileName.replace(/\.json$/i, ''), f.id);
          d.file = { folder: f.id, name: fileName, for: d.name };
          written.current.set(d.id, `${d.updatedAt}|folder:${f.id}|${fileName}`);
          opened.push(d);
        } catch {
          /* archivo de otra cosa */
        }
      }
      handles.current.set(`folder:${f.id}`, dir);
      await saveHandle(`folder:${f.id}`, dir);
      setFolders((l) => [...l, f]);
      setDocs((l) => [...opened, ...l]);
      setLink(`folder:${f.id}`, 'ok');
      if (opened[0]) setCurrentId(opened[0].id);
      say(opened.length ? `Se abrieron ${opened.length} archivo(s) de «${dir.name}». Los cambios se guardan solos ahí.` : `«${dir.name}» está vacía: lo que crees en esta carpeta se va a guardar ahí.`);
    } catch (e) {
      if (!isAbort(e)) setError(`No se pudo abrir la carpeta: ${(e as Error).message}`);
    }
  };

  const reconnect = async (key: string) => {
    const h = handles.current.get(key);
    if (h && (await hasPermission(h, true).catch(() => false))) setLink(key, 'ok');
  };

  /** «Guardar archivo» de un diagrama: queda vinculado a ese archivo y se guarda solo. */
  const saveDoc = async (doc: Doc) => {
    if (doc.folderId && links[`folder:${doc.folderId}`] === 'ok') {
      written.current.delete(doc.id);
      await sync();
      say(`Guardado en la carpeta «${folders.find((x) => x.id === doc.folderId)?.disk}» de tu PC.`);
      return;
    }
    if (!DISK_SUPPORTED) {
      download(docToJson(doc), `${safeFileName(doc.name)}.json`);
      return;
    }
    try {
      const h = await pickSaveFile(doc.name);
      handles.current.set(`doc:${doc.id}`, h);
      await saveHandle(`doc:${doc.id}`, h);
      written.current.delete(doc.id);
      setLink(`doc:${doc.id}`, 'ok');
      say(`Guardado como «${h.name}». De ahora en más los cambios se guardan solos en ese archivo.`);
    } catch (e) {
      if (!isAbort(e)) setError(`No se pudo guardar: ${(e as Error).message}`);
    }
  };

  const downloadFolder = (f: Folder) =>
    download(
      folderToJson(
        f.name,
        docs.filter((d) => d.folderId === f.id),
      ),
      `${safeFileName(f.name)}.carpeta.json`,
    );

  const createDiagram = (type: DiagramType, notation: Notation, name: string, folderId: string | null, fromId: string | null = null) => {
    const d: Diagram = { id: newId(), name: name || 'Sin título', type, notation, nodes: [], edges: [], folderId, updatedAt: Date.now() };
    const src = fromId ? docs.find((x): x is Diagram => x.id === fromId && !isDictionary(x)) : undefined;
    if (src && type === 'context' && src.type === 'dfd') Object.assign(d, contextFromDfd(src, 'Sistema'));
    if (src && type === 'dfd' && src.type === 'context') d.nodes = externalsFromContext(src);
    setDocs((l) => [d, ...l]);
    setCurrentId(d.id);
    setDialog(null);
  };

  const createDictionary = (name: string, folderId: string | null) => {
    const d = makeDictionary(name || 'Diccionario de datos', folderId, docs);
    setDocs((l) => [d, ...l]);
    setCurrentId(d.id);
    setDialog(null);
  };

  const createFolder = (name: string) => {
    const f: Folder = { id: uid('f'), name: name || 'Nueva carpeta' };
    setFolders((l) => [...l, f]);
    setDialog(null);
  };

  const removeDoc = (id: string) => {
    const d = docs.find((x) => x.id === id);
    const fk = d?.file ? `folder:${d.file.folder}` : null;
    if (d?.file && fk && links[fk] === 'ok' && d.folderId === d.file.folder) removeInDir(handles.current.get(fk) as DirHandle, d.file.name);
    if (handles.current.has(`doc:${id}`)) {
      handles.current.delete(`doc:${id}`);
      dropHandle(`doc:${id}`);
      setLink(`doc:${id}`, null);
    }
    setDocs((l) => l.filter((d) => d.id !== id));
    if (currentId === id) setCurrentId(null);
    setConfirmDelete(null);
  };

  const removeFolder = (id: string) => {
    // Los diagramas no se borran: pasan a «Sin carpeta». Los archivos de la PC quedan como están.
    handles.current.delete(`folder:${id}`);
    dropHandle(`folder:${id}`);
    setLink(`folder:${id}`, null);
    setDocs((l) => l.map((d) => (d.folderId === id ? { ...d, folderId: null, file: undefined } : d)));
    setFolders((l) => l.filter((f) => f.id !== id));
    setConfirmDelete(null);
  };

  const moveDoc = (docId: string, folderId: string | null) => setDocs((l) => l.map((d) => (d.id === docId ? { ...d, folderId } : d)));

  const refreshDictionary = (dict: Dictionary) => {
    const diagrams = docs.filter((d): d is Diagram => !isDictionary(d) && (d.folderId ?? null) === (dict.folderId ?? null));
    const { entries, added } = mergeDictionary(dict.entries, collectDictionary(diagrams));
    onChange({ ...dict, entries: syncStoreFlows(entries).entries, updatedAt: Date.now() });
    return added;
  };

  const importFile = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      if (json?.format === FILE_FORMAT && json.kind === 'folder' && Array.isArray(json.docs)) {
        const f: Folder = { id: uid('f'), name: json.name || file.name.replace(/(\.carpeta)?\.json$/i, '') };
        const opened = (json.docs as Record<string, unknown>[]).flatMap((x) => {
          try {
            return [parseDoc(x, 'Sin título', f.id)];
          } catch {
            return [];
          }
        });
        setFolders((l) => [...l, f]);
        setDocs((l) => [...opened, ...l]);
        if (opened[0]) setCurrentId(opened[0].id);
        return;
      }
      const d = parseDoc(json, file.name.replace(/(\.diagrama)?\.json$/i, ''), currentFolder);
      setDocs((l) => [d, ...l]);
      setCurrentId(d.id);
    } catch {
      setError('El archivo no es un diagrama, diccionario ni carpeta válida de Diagramador (.json).');
    }
  };

  const siblings = useMemo(
    () => docs.filter((d): d is Diagram => !isDictionary(d) && d.id !== current?.id && (d.folderId ?? null) === currentFolder),
    [docs, current?.id, currentFolder],
  );

  const groups = useMemo(() => {
    const byFolder = new Map<string | null, Doc[]>();
    for (const d of docs) {
      const k = d.folderId && folders.some((f) => f.id === d.folderId) ? d.folderId : null;
      byFolder.set(k, [...(byFolder.get(k) ?? []), d]);
    }
    return byFolder;
  }, [docs, folders]);

  const docRow = (d: Doc) => (
    <div
      key={d.id}
      className={`doc ${current?.id === d.id ? 'active' : ''}`}
      onClick={() => setCurrentId(d.id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/diagramador-doc', d.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      title="Arrastralo a una carpeta para moverlo"
    >
      <div className="doc-name">
        <span className="doc-icon">{isDictionary(d) ? '▤' : '◇'}</span>
        {d.name}
      </div>
      <div className="doc-type">{isDictionary(d) ? `Diccionario de datos · ${d.entries.length} entradas` : diagramTypeLabel(d.type)}</div>
      {confirmDelete === d.id ? (
        <div className="doc-confirm" onClick={(e) => e.stopPropagation()}>
          {d.folderId && d.file?.folder === d.folderId && links[`folder:${d.folderId}`] === 'ok' ? '¿Eliminar? (también su archivo en la PC)' : '¿Eliminar?'}{' '}
          <button className="danger small" onClick={() => removeDoc(d.id)}>
            Sí
          </button>{' '}
          <button className="small" onClick={() => setConfirmDelete(null)}>
            No
          </button>
        </div>
      ) : (
        <button
          className="doc-del"
          title="Eliminar"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmDelete(d.id);
          }}
        >
          ×
        </button>
      )}
    </div>
  );

  const dropProps = (folderId: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('application/diagramador-doc')) return;
      e.preventDefault();
      setDropTarget(folderId ?? '__none__');
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData('application/diagramador-doc');
      setDropTarget(null);
      if (id) {
        e.preventDefault();
        moveDoc(id, folderId);
      }
    },
  });

  const unfiled = groups.get(null) ?? [];

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <span className="logo">◇</span> Diagramador
        </div>
        <div className="sidebar-actions">
          <div className="menu-wrap">
            <button className="primary full" onClick={() => setMenuOpen((o) => !o)}>
              + Nuevo ▾
            </button>
            {menuOpen && (
              <div className="menu" onMouseLeave={() => setMenuOpen(false)}>
                <button onClick={() => (setDialog({ kind: 'diagram', folderId: currentFolder }), setMenuOpen(false))}>Diagrama</button>
                <button onClick={() => (setDialog({ kind: 'dictionary', folderId: currentFolder }), setMenuOpen(false))}>Diccionario de datos</button>
                <button onClick={() => (setDialog({ kind: 'folder', folderId: null }), setMenuOpen(false))}>Carpeta de proyecto</button>
              </div>
            )}
          </div>
          {DISK_SUPPORTED && (
            <button onClick={openDiskFolder} title="Elegí una carpeta de tu PC: se abren todos sus diagramas y los cambios se guardan solos ahí">
              📂 Abrir carpeta de la PC…
            </button>
          )}
          <button onClick={() => fileInput.current?.click()}>Abrir archivo…</button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = '';
            }}
          />
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀ Tema claro' : '☾ Tema oscuro'}</button>
        </div>
        <div className="doc-list">
          {folders.map((f) => {
            const items = groups.get(f.id) ?? [];
            return (
              <div key={f.id} className={`folder ${dropTarget === f.id ? 'drop' : ''}`} {...dropProps(f.id)}>
                <div className="folder-head" onClick={() => setFolders((l) => l.map((x) => (x.id === f.id ? { ...x, collapsed: !x.collapsed } : x)))}>
                  <span className="caret">{f.collapsed ? '▸' : '▾'}</span>
                  {renaming === f.id ? (
                    <input
                      autoFocus
                      className="folder-rename"
                      defaultValue={f.name}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v) setFolders((l) => l.map((x) => (x.id === f.id ? { ...x, name: v } : x)));
                        setRenaming(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        if (e.key === 'Escape') setRenaming(null);
                      }}
                    />
                  ) : (
                    <span
                      className="folder-name"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenaming(f.id);
                      }}
                      title="Doble clic para renombrar"
                    >
                      📁 {f.name}
                    </span>
                  )}
                  {links[`folder:${f.id}`] === 'ok' && (
                    <span className="disk-ok" title={`Se guarda solo en la carpeta «${f.disk}» de tu PC`}>
                      💾
                    </span>
                  )}
                  {links[`folder:${f.id}`] === 'permission' && (
                    <button
                      className="small reconnect"
                      onClick={(e) => {
                        e.stopPropagation();
                        reconnect(`folder:${f.id}`);
                      }}
                      title={`El navegador pide permiso otra vez para guardar en «${f.disk}»`}
                    >
                      Reconectar
                    </button>
                  )}
                  <span className="folder-count">{items.length}</span>
                  <span className="folder-actions" onClick={(e) => e.stopPropagation()}>
                    {!links[`folder:${f.id}`] &&
                      (DISK_SUPPORTED ? (
                        <button className="icon" title="Guardar esta carpeta en tu PC (después se guarda sola)" onClick={() => linkFolder(f)}>
                          💾
                        </button>
                      ) : (
                        <button className="icon" title="Descargar la carpeta entera en un archivo" onClick={() => downloadFolder(f)}>
                          ⭳
                        </button>
                      ))}
                    <button className="icon" title="Nuevo diagrama en esta carpeta" onClick={() => setDialog({ kind: 'diagram', folderId: f.id })}>
                      +
                    </button>
                    {confirmDelete === f.id ? (
                      <>
                        <button className="danger small" onClick={() => removeFolder(f.id)} title="Los diagramas pasan a «Sin carpeta»">
                          Quitar
                        </button>
                        <button className="small" onClick={() => setConfirmDelete(null)}>
                          No
                        </button>
                      </>
                    ) : (
                      <button className="icon" title="Eliminar carpeta (los diagramas no se borran)" onClick={() => setConfirmDelete(f.id)}>
                        ×
                      </button>
                    )}
                  </span>
                </div>
                {!f.collapsed && (
                  <div className="folder-body">
                    {items.map(docRow)}
                    {!items.length && <p className="muted small pad">Vacía. Arrastrá diagramas acá o tocá +.</p>}
                  </div>
                )}
              </div>
            );
          })}
          <div className={`folder unfiled ${dropTarget === '__none__' ? 'drop' : ''}`} {...dropProps(null)}>
            {folders.length > 0 && <div className="folder-head plain">Sin carpeta</div>}
            {unfiled.map(docRow)}
          </div>
          {!docs.length && <p className="muted small pad">No hay diagramas. Creá uno nuevo.</p>}
        </div>
        <div className="sidebar-foot muted small">
          {DISK_SUPPORTED
            ? 'Todo se guarda en este navegador. Con 💾 en una carpeta, o «Guardar archivo» en un diagrama, también se guarda solo en tu PC.'
            : 'Se guarda solo en este navegador. Descargá carpetas (⭳) o diagramas («Guardar archivo») para tener una copia. Para guardar directo en la PC usá Chrome o Edge.'}
        </div>
      </nav>
      <main className="main">
        {current ? (
          isDictionary(current) ? (
            <DictionaryEditor key={current.id} dict={current} folders={folders} onChange={onChange} onRefresh={() => refreshDictionary(current)} />
          ) : (
            <Editor
              key={current.id}
              diagram={current}
              folders={folders}
              onChange={onChange}
              theme={theme}
              onSave={DISK_SUPPORTED ? () => saveDoc(current) : undefined}
              saveState={
                current.folderId && links[`folder:${current.folderId}`] === 'ok'
                  ? 'folder'
                  : links[`doc:${current.id}`] === 'ok'
                    ? 'file'
                    : links[`doc:${current.id}`] === 'permission'
                      ? 'permission'
                      : null
              }
              onReconnect={() => reconnect(`doc:${current.id}`)}
              siblings={siblings}
            />
          )
        ) : (
          <div className="empty">
            <p>Creá un diagrama para empezar.</p>
            <button className="primary" onClick={() => setDialog({ kind: 'diagram', folderId: null })}>
              + Nuevo diagrama
            </button>
          </div>
        )}
      </main>
      {dialog?.kind === 'diagram' && <NewDiagramDialog folders={folders} folderId={dialog.folderId} docs={docs} onCancel={() => setDialog(null)} onCreate={createDiagram} />}
      {dialog?.kind === 'dictionary' && <NewDictionaryDialog folders={folders} folderId={dialog.folderId} docs={docs} onCancel={() => setDialog(null)} onCreate={createDictionary} />}
      {dialog?.kind === 'folder' && <NewFolderDialog onCancel={() => setDialog(null)} onCreate={createFolder} />}
      {diskMsg && (
        <div className="toast info global" onClick={() => setDiskMsg(null)}>
          {diskMsg}
        </div>
      )}
      {error && (
        <div className="toast error global" onClick={() => setError(null)}>
          {error} <span className="muted">(clic para cerrar)</span>
        </div>
      )}
    </div>
  );
}

function FolderSelect({ folders, value, onChange }: { folders: Folder[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <label className="field">
      <span>Carpeta</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Sin carpeta</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Modal({ title, onCancel, onSubmit, children, submit = 'Crear' }: { title: string; onCancel: () => void; onSubmit: () => void; children: React.ReactNode; submit?: string }) {
  return (
    <div className="modal-bg" onMouseDown={onCancel}>
      <form
        className="modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <h2>{title}</h2>
        {children}
        <div className="buttons right">
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary">
            {submit}
          </button>
        </div>
      </form>
    </div>
  );
}

function NewFolderDialog({ onCancel, onCreate }: { onCancel: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Modal title="Nueva carpeta de proyecto" onCancel={onCancel} onSubmit={() => onCreate(name.trim())}>
      <label className="field">
        <span>Nombre</span>
        <input autoFocus value={name} placeholder="p. ej. Sistema de ventas" onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="muted small">Guardá en la carpeta todos los diagramas de un mismo proyecto. El diccionario de datos de la carpeta se arma con sus DFD.</p>
    </Modal>
  );
}

function NewDictionaryDialog({
  folders,
  folderId,
  docs,
  onCancel,
  onCreate,
}: {
  folders: Folder[];
  folderId: string | null;
  docs: Doc[];
  onCancel: () => void;
  onCreate: (name: string, folderId: string | null) => void;
}) {
  const [name, setName] = useState('');
  const [folder, setFolder] = useState<string | null>(folderId);
  const found = useMemo(
    () => collectDictionary(docs.filter((d): d is Diagram => !isDictionary(d) && (d.folderId ?? null) === folder)),
    [docs, folder],
  );
  return (
    <Modal title="Nuevo diccionario de datos" onCancel={onCancel} onSubmit={() => onCreate(name.trim(), folder)}>
      <label className="field">
        <span>Nombre</span>
        <input autoFocus value={name} placeholder="Diccionario de datos" onChange={(e) => setName(e.target.value)} />
      </label>
      <FolderSelect folders={folders} value={folder} onChange={setFolder} />
      <p className="muted small">
        Se va a crear con {found.filter((f) => f.type === 'flujo').length} flujo(s) de datos y {found.filter((f) => f.type === 'almacen').length} demora(s) encontrados en
        los DFD y diagramas de contexto de esta carpeta. Después les ponés sus estructuras de datos y atributos.
      </p>
    </Modal>
  );
}

function NewDiagramDialog({
  folders,
  folderId,
  docs,
  onCancel,
  onCreate,
}: {
  folders: Folder[];
  folderId: string | null;
  onCancel: () => void;
  docs: Doc[];
  onCreate: (t: DiagramType, n: Notation, name: string, folderId: string | null, fromId: string | null) => void;
}) {
  const [type, setType] = useState<DiagramType>('class');
  const [notation, setNotation] = useState<Notation>('uml');
  const [name, setName] = useState('');
  const [folder, setFolder] = useState<string | null>(folderId);
  const [from, setFrom] = useState<string | null | undefined>(undefined);
  const def = DIAGRAM_TYPES.find((t) => t.id === type)!;
  // Contexto ← DFD de la carpeta; DFD ← entidades del diagrama de contexto de la carpeta
  const sourceType = type === 'context' ? 'dfd' : type === 'dfd' ? 'context' : null;
  const sources = sourceType ? docs.filter((d): d is Diagram => !isDictionary(d) && d.type === sourceType && (d.folderId ?? null) === folder) : [];
  const fromId = from === undefined ? (sources[0]?.id ?? null) : from && sources.some((d) => d.id === from) ? from : null;
  return (
    <Modal title="Nuevo diagrama" onCancel={onCancel} onSubmit={() => onCreate(type, notation, name.trim() || def.label, folder, fromId)}>
      <div className="type-grid">
        {DIAGRAM_TYPES.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`type-card ${t.id === type ? 'active' : ''}`}
            onClick={() => {
              setType(t.id);
              setNotation(t.notations[0].id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {def.notations.length > 1 && (
        <label className="field">
          <span>Notación</span>
          <select value={notation} onChange={(e) => setNotation(e.target.value as Notation)}>
            {def.notations.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span>Nombre</span>
        <input autoFocus value={name} placeholder={def.label} onChange={(e) => setName(e.target.value)} />
      </label>
      <FolderSelect folders={folders} value={folder} onChange={setFolder} />
      {sources.length > 0 && (
        <label className="field">
          <span>{type === 'context' ? 'Armarlo a partir del DFD (es su nivel 0)' : 'Traer las entidades externas del diagrama de contexto'}</span>
          <select value={fromId ?? ''} onChange={(e) => setFrom(e.target.value || null)}>
            {sources.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            <option value="">No, empezar vacío</option>
          </select>
        </label>
      )}
      {fromId && type === 'context' && (
        <p className="muted small">Se arma con el sistema (proceso 0), las mismas entidades externas y los flujos que el DFD tiene con ellas.</p>
      )}
      {fromId && type === 'dfd' && <p className="muted small">El DFD empieza con las mismas entidades externas (con sus letras) del diagrama de contexto.</p>}
    </Modal>
  );
}
