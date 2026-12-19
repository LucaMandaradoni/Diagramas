import { useMemo, useState } from 'react';
import { DICT_TYPES, uid, type DictEntry, type DictEntryType, type Dictionary, type Folder } from '../model';

type Props = {
  dict: Dictionary;
  folders: Folder[];
  onChange: (d: Dictionary) => void;
  /** Vuelve a leer los DFD de la carpeta; devuelve cuántas entradas nuevas agregó. */
  onRefresh: () => number;
};

const SYMBOLS: [string, string][] = [
  ['=', 'está compuesto por'],
  ['+', 'y'],
  ['[ a | b ]', 'uno u otro (selección)'],
  ['{ }', 'iteración (se repite)'],
  ['( )', 'opcional'],
  ['@', 'identificador / clave'],
  ['* *', 'comentario'],
];

function csvCell(s: string) {
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function DictionaryEditor({ dict, folders, onChange, onRefresh }: Props) {
  const [filter, setFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<DictEntryType | ''>('');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const set = (patch: Partial<Dictionary>) => onChange({ ...dict, ...patch, updatedAt: Date.now() });
  const setEntry = (id: string, patch: Partial<DictEntry>) => set({ entries: dict.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });

  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return dict.entries
      .filter((e) => (!typeFilter || e.type === typeFilter) && (!f || `${e.name} ${e.composition} ${e.description}`.toLowerCase().includes(f)))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }, [dict.entries, filter, typeFilter]);

  const addEntry = () => {
    const e: DictEntry = { id: uid('dd'), name: 'nuevo_elemento', type: 'elemento', composition: '', description: '', where: [], fromDiagrams: false };
    set({ entries: [...dict.entries, e] });
    setFilter('');
    setTypeFilter('');
  };

  const exportCsv = () => {
    const head = ['Nombre', 'Tipo', 'Composición', 'Descripción', 'Aparece en'];
    const lines = [head, ...rows.map((e) => [e.name, DICT_TYPES.find((t) => t.id === e.type)!.label, e.composition, e.description, e.where.join(' / ')])];
    const csv = '\ufeff' + lines.map((l) => l.map(csvCell).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dict.name.replace(/[^\p{L}\p{N}_ -]+/gu, '').trim().replace(/\s+/g, '_') || 'diccionario'}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const missing = dict.entries.filter((e) => e.fromDiagrams && e.where.length === 0).length;

  return (
    <div className="editor dict">
      <div className="toolbar">
        <button
          onClick={() => {
            const n = onRefresh();
            setMsg(n ? `Se agregaron ${n} entrada(s) nuevas desde los diagramas.` : 'El diccionario ya tenía todos los flujos y almacenes de los diagramas.');
            setTimeout(() => setMsg(null), 4000);
          }}
          title="Lee los DFD y diagramas de contexto de la carpeta y agrega los flujos y almacenes que falten, sin borrar lo que ya escribiste"
        >
          ⟳ Actualizar desde los DFD
        </button>
        <button onClick={addEntry}>+ Agregar entrada</button>
        <span className="sep" />
        <button onClick={exportCsv}>Exportar CSV</button>
        <span className="spacer" />
        <input className="search" placeholder="Buscar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DictEntryType | '')}>
          <option value="">Todos los tipos</option>
          {DICT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="workspace">
        <div className="dict-main">
          {msg && <div className="dict-msg">{msg}</div>}
          {missing > 0 && (
            <div className="dict-msg warn">
              {missing} entrada(s) ya no aparecen en ningún diagrama de la carpeta (marcadas en gris). Revisalas o borralas.
            </div>
          )}
          <table className="dict-table">
            <thead>
              <tr>
                <th style={{ width: '17%' }}>Nombre</th>
                <th style={{ width: '15%' }}>Tipo</th>
                <th style={{ width: '30%' }}>Composición</th>
                <th style={{ width: '20%' }}>Descripción</th>
                <th style={{ width: '16%' }}>Aparece en</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className={e.fromDiagrams && e.where.length === 0 ? 'stale' : ''}>
                  <td>
                    <input value={e.name} onChange={(ev) => setEntry(e.id, { name: ev.target.value })} />
                  </td>
                  <td>
                    <select value={e.type} onChange={(ev) => setEntry(e.id, { type: ev.target.value as DictEntryType })}>
                      {DICT_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <textarea
                      className="mono"
                      rows={1}
                      value={e.composition}
                      placeholder={e.type === 'almacen' ? '= { registro }' : e.type === 'elemento' ? '* tipo, rango o valores *' : '= campo1 + campo2 + { item }'}
                      onChange={(ev) => setEntry(e.id, { composition: ev.target.value })}
                    />
                  </td>
                  <td>
                    <textarea rows={1} value={e.description} onChange={(ev) => setEntry(e.id, { description: ev.target.value })} />
                  </td>
                  <td className="where">{e.where.length ? e.where.map((w, i) => <div key={i}>{w}</div>) : <span className="muted">{e.fromDiagrams ? 'ya no aparece' : 'agregada a mano'}</span>}</td>
                  <td>
                    {confirmDel === e.id ? (
                      <span className="nowrap">
                        <button className="danger small" onClick={() => set({ entries: dict.entries.filter((x) => x.id !== e.id) })}>
                          Borrar
                        </button>{' '}
                        <button className="small" onClick={() => setConfirmDel(null)}>
                          No
                        </button>
                      </span>
                    ) : (
                      <button className="icon" title="Eliminar entrada" onClick={() => setConfirmDel(e.id)}>
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="muted pad">
                    {dict.entries.length
                      ? 'Ninguna entrada coincide con la búsqueda.'
                      : 'El diccionario está vacío. Creá un DFD en esta carpeta y tocá «Actualizar desde los DFD», o agregá entradas a mano.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <aside className="inspector">
          <h3>Diccionario de datos</h3>
          <label className="field">
            <span>Nombre</span>
            <input value={dict.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="field">
            <span>Carpeta</span>
            <select value={dict.folderId ?? ''} onChange={(e) => set({ folderId: e.target.value || null })}>
              <option value="">Sin carpeta</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">Las entradas salen de los DFD y diagramas de contexto de la misma carpeta.</p>
          <h4>Notación</h4>
          <table className="symbols">
            <tbody>
              {SYMBOLS.map(([s, d]) => (
                <tr key={s}>
                  <td className="mono">{s}</td>
                  <td>{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4>Ejemplo</h4>
          <p className="mono small example">pedido = @nro_pedido + fecha + cliente + {'{'} línea_pedido {'}'} + (observaciones)</p>
          <p className="muted small">
            {dict.entries.length} entradas · {dict.entries.filter((e) => e.composition.trim()).length} con composición
          </p>
        </aside>
      </div>
    </div>
  );
}
