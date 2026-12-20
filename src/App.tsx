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
  uid,
  type Diagram,
  type DiagramType,
  type Dictionary,
  type Doc,
  type Folder,
  type Notation,
} from './model';
import { sampleDiagrams } from './samples';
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

  const createDiagram = (type: DiagramType, notation: Notation, name: string, folderId: string | null) => {
    const d: Diagram = { id: newId(), name: name || 'Sin título', type, notation, nodes: [], edges: [], folderId, updatedAt: Date.now() };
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
    setDocs((l) => l.filter((d) => d.id !== id));
    if (currentId === id) setCurrentId(null);
    setConfirmDelete(null);
  };

  const removeFolder = (id: string) => {
    // Los diagramas no se borran: pasan a «Sin carpeta»
    setDocs((l) => l.map((d) => (d.folderId === id ? { ...d, folderId: null } : d)));
    setFolders((l) => l.filter((f) => f.id !== id));
    setConfirmDelete(null);
  };

  const moveDoc = (docId: string, folderId: string | null) => setDocs((l) => l.map((d) => (d.id === docId ? { ...d, folderId } : d)));

  const refreshDictionary = (dict: Dictionary) => {
    const diagrams = docs.filter((d): d is Diagram => !isDictionary(d) && (d.folderId ?? null) === (dict.folderId ?? null));
    const { entries, added } = mergeDictionary(dict.entries, collectDictionary(diagrams));
    onChange({ ...dict, entries, updatedAt: Date.now() });
    return added;
  };

  const importFile = async (file: File) => {
    try {
      const doc = JSON.parse(await file.text());
      if (doc.format !== FILE_FORMAT) throw new Error('formato');
      let d: Doc;
      if (doc.kind === 'dictionary' && Array.isArray(doc.entries)) {
        d = upgradeDictionary({ kind: 'dictionary', id: newId(), name: doc.name ?? file.name, entries: doc.entries, folderId: currentFolder, updatedAt: Date.now() });
      } else {
        if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges) || !DIAGRAM_TYPES.some((t) => t.id === doc.type)) throw new Error('formato');
        d = upgradeDiagram({
          id: newId(),
          name: doc.name ?? file.name,
          type: doc.type,
          notation: doc.notation ?? defaultNotation(doc.type),
          nodes: doc.nodes,
          edges: doc.edges,
          folderId: currentFolder,
          updatedAt: Date.now(),
        });
      }
      setDocs((l) => [d, ...l]);
      setCurrentId(d.id);
    } catch {
      setError('El archivo no es un diagrama ni un diccionario válido de Diagramador (.json).');
    }
  };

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
          ¿Eliminar?{' '}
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
                  <span className="folder-count">{items.length}</span>
                  <span className="folder-actions" onClick={(e) => e.stopPropagation()}>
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
        <div className="sidebar-foot muted small">Se guarda solo en este navegador. Usá «Guardar archivo» para tener una copia.</div>
      </nav>
      <main className="main">
        {current ? (
          isDictionary(current) ? (
            <DictionaryEditor key={current.id} dict={current} folders={folders} onChange={onChange} onRefresh={() => refreshDictionary(current)} />
          ) : (
            <Editor key={current.id} diagram={current} folders={folders} onChange={onChange} theme={theme} />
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
      {dialog?.kind === 'diagram' && <NewDiagramDialog folders={folders} folderId={dialog.folderId} onCancel={() => setDialog(null)} onCreate={createDiagram} />}
      {dialog?.kind === 'dictionary' && <NewDictionaryDialog folders={folders} folderId={dialog.folderId} docs={docs} onCancel={() => setDialog(null)} onCreate={createDictionary} />}
      {dialog?.kind === 'folder' && <NewFolderDialog onCancel={() => setDialog(null)} onCreate={createFolder} />}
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
  onCancel,
  onCreate,
}: {
  folders: Folder[];
  folderId: string | null;
  onCancel: () => void;
  onCreate: (t: DiagramType, n: Notation, name: string, folderId: string | null) => void;
}) {
  const [type, setType] = useState<DiagramType>('class');
  const [notation, setNotation] = useState<Notation>('uml');
  const [name, setName] = useState('');
  const [folder, setFolder] = useState<string | null>(folderId);
  const def = DIAGRAM_TYPES.find((t) => t.id === type)!;
  return (
    <Modal title="Nuevo diagrama" onCancel={onCancel} onSubmit={() => onCreate(type, notation, name.trim() || def.label, folder)}>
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
    </Modal>
  );
}
