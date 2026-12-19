import { useCallback, useEffect, useRef, useState } from 'react';
import Editor from './components/Editor';
import { DIAGRAM_TYPES, FILE_FORMAT, defaultNotation, diagramTypeLabel, type Diagram, type DiagramType, type Notation } from './model';
import { sampleDiagrams } from './samples';
import './App.css';

const STORAGE_KEY = 'diagramador.diagramas.v1';
const CURRENT_KEY = 'diagramador.actual';

function loadDiagrams(): Diagram[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Diagram[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* datos corruptos: empezamos de nuevo */
  }
  return sampleDiagrams();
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

export default function App() {
  const [diagrams, setDiagrams] = useState<Diagram[]>(loadDiagrams);
  const [currentId, setCurrentId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CURRENT_KEY);
    } catch {
      return null;
    }
  });
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* sin almacenamiento */
    }
  }, [theme]);

  const current = diagrams.find((d) => d.id === currentId) ?? diagrams[0] ?? null;

  // Guardado automático en el navegador
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(diagrams));
      } catch {
        setError('No se pudo guardar en el navegador (¿almacenamiento lleno?). Descargá tus diagramas como archivo.');
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [diagrams]);

  useEffect(() => {
    try {
      if (current) localStorage.setItem(CURRENT_KEY, current.id);
    } catch {
      /* almacenamiento no disponible */
    }
  }, [current]);

  const onChange = useCallback((d: Diagram) => {
    setDiagrams((list) => list.map((x) => (x.id === d.id ? d : x)));
  }, []);

  const create = (type: DiagramType, notation: Notation, name: string) => {
    const d: Diagram = { id: newId(), name: name || 'Sin título', type, notation, nodes: [], edges: [], updatedAt: Date.now() };
    setDiagrams((l) => [d, ...l]);
    setCurrentId(d.id);
    setCreating(false);
  };

  const remove = (id: string) => {
    setDiagrams((l) => l.filter((d) => d.id !== id));
    if (currentId === id) setCurrentId(null);
    setConfirmDelete(null);
  };

  const importFile = async (file: File) => {
    try {
      const doc = JSON.parse(await file.text());
      if (doc.format !== FILE_FORMAT || !Array.isArray(doc.nodes) || !Array.isArray(doc.edges) || !DIAGRAM_TYPES.some((t) => t.id === doc.type)) {
        throw new Error('formato');
      }
      const d: Diagram = {
        id: newId(),
        name: doc.name ?? file.name,
        type: doc.type,
        notation: doc.notation ?? defaultNotation(doc.type),
        nodes: doc.nodes,
        edges: doc.edges,
        updatedAt: Date.now(),
      };
      setDiagrams((l) => [d, ...l]);
      setCurrentId(d.id);
    } catch {
      setError('El archivo no es un diagrama válido de Diagramador (.diagrama.json).');
    }
  };

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <span className="logo">◇</span> Diagramador
        </div>
        <div className="sidebar-actions">
          <button className="primary" onClick={() => setCreating(true)}>
            + Nuevo diagrama
          </button>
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
        </div>
        <button className="theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? '☀ Tema claro' : '☾ Tema oscuro'}
        </button>
        <div className="doc-list">
          {diagrams.map((d) => (
            <div key={d.id} className={`doc ${current?.id === d.id ? 'active' : ''}`} onClick={() => setCurrentId(d.id)}>
              <div className="doc-name">{d.name}</div>
              <div className="doc-type">{diagramTypeLabel(d.type)}</div>
              {confirmDelete === d.id ? (
                <div className="doc-confirm" onClick={(e) => e.stopPropagation()}>
                  ¿Eliminar?{' '}
                  <button className="danger small" onClick={() => remove(d.id)}>
                    Sí
                  </button>{' '}
                  <button className="small" onClick={() => setConfirmDelete(null)}>
                    No
                  </button>
                </div>
              ) : (
                <button
                  className="doc-del"
                  title="Eliminar diagrama"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDelete(d.id);
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {!diagrams.length && <p className="muted small pad">No hay diagramas. Creá uno nuevo.</p>}
        </div>
        <div className="sidebar-foot muted small">Se guarda solo en este navegador. Usá «Guardar archivo» para tener una copia.</div>
      </nav>
      <main className="main">
        {current ? (
          <Editor key={current.id} diagram={current} onChange={onChange} theme={theme} />
        ) : (
          <div className="empty">
            <p>Creá un diagrama para empezar.</p>
            <button className="primary" onClick={() => setCreating(true)}>
              + Nuevo diagrama
            </button>
          </div>
        )}
      </main>
      {creating && <NewDiagramDialog onCancel={() => setCreating(false)} onCreate={create} />}
      {error && (
        <div className="toast error global" onClick={() => setError(null)}>
          {error} <span className="muted">(clic para cerrar)</span>
        </div>
      )}
    </div>
  );
}

function NewDiagramDialog({ onCancel, onCreate }: { onCancel: () => void; onCreate: (t: DiagramType, n: Notation, name: string) => void }) {
  const [type, setType] = useState<DiagramType>('class');
  const [notation, setNotation] = useState<Notation>('uml');
  const [name, setName] = useState('');
  const def = DIAGRAM_TYPES.find((t) => t.id === type)!;
  return (
    <div className="modal-bg" onMouseDown={onCancel}>
      <form
        className="modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(type, notation, name.trim() || def.label);
        }}
      >
        <h2>Nuevo diagrama</h2>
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
        <div className="buttons right">
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary">
            Crear
          </button>
        </div>
      </form>
    </div>
  );
}
