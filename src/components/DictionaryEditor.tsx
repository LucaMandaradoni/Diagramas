import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  addReferencedEntries,
  singleValueToElement,
  syncStoreFlows,
  DICT_TYPES,
  dictType,
  normName,
  parseComposition,
  uid,
  type DictComponent,
  type DictEntry,
  type DictEntryType,
  type Dictionary,
  type Folder,
} from '../model';

type Props = {
  dict: Dictionary;
  folders: Folder[];
  onChange: (d: Dictionary) => void;
  /** Vuelve a leer los DFD de la carpeta; devuelve cuántas entradas nuevas agregó. */
  onRefresh: () => number;
};

const CONTENT_LABEL: Record<DictEntryType, string> = {
  flujo: 'Estructuras de datos o atributos',
  almacen: 'Estructuras de datos',
  estructura: 'Contenido (atributos o estructuras)',
  elemento: 'Tipo de dato y valores posibles',
};

const CONTENT_HINT: Record<DictEntryType, string> = {
  flujo: 'Un componente por renglón, p. ej.\nHistoria_Comercial',
  almacen: 'Un componente por renglón, p. ej.\nClientes',
  estructura: 'Un atributo por renglón, p. ej.\nCódigo_Cliente\n(Dirección_Cliente)\nTeléfono_Cliente *(1,3)\n[ DNI / CUIT ]',
  elemento: 'p. ej. carácter 1 (A/B/C)',
};

const safeFile = (s: string, def: string) => s.replace(/[^\p{L}\p{N}_ -]+/gu, '').trim().replace(/\s+/g, '_') || def;

function csvCell(s: string) {
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function download(text: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Texto del componente con su modalidad, como en las diapositivas. */
function componentText(c: DictComponent) {
  let t = c.names.length > 1 ? `[ ${c.names.join(' / ')} ]` : c.names[0];
  if (c.optional && !c.repeat?.startsWith('0')) t = `(${t})`;
  if (c.repeat) t += ` *(${c.repeat})`;
  return t;
}

/** Renglones de una entrada en el formato de la cátedra. */
function entryLines(e: DictEntry): string[] {
  const out = [`${e.name} (${dictType(e.type).short})`];
  if (e.type === 'flujo') out.push(...(e.where.length ? e.where : ['? - ?']));
  if (e.type === 'almacen') out.push(e.code || 'D?');
  if (e.description.trim()) out.push(`Descripción: ${e.description.trim()}`);
  if (e.type === 'elemento') {
    if (e.composition.trim()) out.push(e.composition.trim());
  } else out.push(...parseComposition(e.composition).map(componentText));
  return out;
}

const SEPARATOR = '______________________';

/** Datos obligatorios que le faltan a una entrada (las descripciones son opcionales). */
function missingFields(e: DictEntry): string[] {
  const m: string[] = [];
  if (!e.name.trim()) m.push('nombre');
  if (e.type === 'almacen' && !e.code?.trim()) m.push('código');
  if (!e.composition.trim())
    m.push({ flujo: 'estructura de datos o atributos', almacen: 'estructuras de datos', estructura: 'contenido', elemento: 'tipo de dato y valores' }[e.type]);
  return m;
}
const alphabetical = (list: DictEntry[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export default function DictionaryEditor({ dict, folders, onChange, onRefresh }: Props) {
  const [filter, setFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<DictEntryType | ''>('');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const nameBefore = useRef<string>('');
  const latest = useRef(dict);
  useLayoutEffect(() => {
    latest.current = dict;
  }, [dict]);

  const set = (patch: Partial<Dictionary>) => onChange({ ...latest.current, ...patch, updatedAt: Date.now() });
  const setEntry = (id: string, patch: Partial<DictEntry>) => set({ entries: latest.current.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });

  const say = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 4500);
  };

  /** ED y DE por nombre (para resolver los componentes). */
  const byName = useMemo(() => {
    const m = new Map<string, DictEntry>();
    for (const e of dict.entries) if (e.type === 'estructura' || e.type === 'elemento') m.set(normName(e.name), e);
    return m;
  }, [dict.entries]);

  /** Quién nombra a cada ED/DE. */
  const usedBy = useMemo(() => {
    const m = new Map<string, DictEntry[]>();
    for (const e of dict.entries) {
      if (e.type === 'elemento') continue;
      for (const c of parseComposition(e.composition))
        for (const n of c.names) {
          const k = normName(n);
          const l = m.get(k) ?? [];
          if (!l.includes(e)) l.push(e);
          m.set(k, l);
        }
    }
    return m;
  }, [dict.entries]);

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const visible = dict.entries.filter(
      (e) => (!typeFilter || e.type === typeFilter) && (!f || `${e.name} ${e.composition} ${e.description} ${e.code ?? ''}`.toLowerCase().includes(f)),
    );
    return DICT_TYPES.map((t) => ({
      type: t,
      entries: visible.filter((e) => e.type === t.id).sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })),
    })).filter((g) => g.entries.length);
  }, [dict.entries, filter, typeFilter]);


  const contentBefore = useRef<string>('');

  /** Al salir del contenido: ED de un solo valor → DE, mismo contenido en flujo y demora, y alta de lo nombrado. */
  const commitContent = (id: string) => {
    const msgs: string[] = [];
    let entries = latest.current.entries;
    const conv = singleValueToElement(entries, id);
    if (conv.converted) {
      entries = conv.entries;
      msgs.push(`«${entries.find((x) => x.id === id)!.name}» tiene un solo valor, así que pasó a ser un dato elemental (DE).`);
    }
    const synced = syncStoreFlows(entries, id, contentBefore.current);
    entries = synced.entries;
    if (synced.changed.length)
      msgs.push(`Se completó la misma estructura en ${synced.changed.map((c) => `«${entries.find((x) => x.id === c)!.name}»`).join(', ')} (flujo y demora llevan la misma).`);
    const ref = addReferencedEntries(entries);
    entries = ref.entries;
    if (ref.added.length) {
      const ed = ref.added.filter((a) => a.type === 'estructura').length;
      const de = ref.added.length - ed;
      msgs.push(
        `Se agregó al diccionario: ${[ed && `${ed} estructura(s) de datos`, de && `${de} atributo(s)`].filter(Boolean).join(' y ')} (${ref.added
          .map((a) => a.name)
          .join(', ')}). Completalos más abajo.`,
      );
    }
    contentBefore.current = entries.find((x) => x.id === id)?.composition ?? '';
    if (entries !== latest.current.entries) set({ entries });
    if (msgs.length) say(msgs.join(' '));
  };

  /** Al renombrar una ED o un atributo, actualiza donde se lo nombra. */
  const renameRefs = (e: DictEntry) => {
    const old = nameBefore.current;
    if (!old || normName(old) === normName(e.name) || (e.type !== 'estructura' && e.type !== 'elemento') || !e.name.trim()) return;
    const re = new RegExp(`(^|[\\s([/|])${escapeRe(old.trim())}(?=$|[\\s)\\]/|*])`, 'gi');
    let touched = 0;
    const entries = latest.current.entries.map((x) => {
      if (x.type === 'elemento' || x.id === e.id) return x;
      const lines = x.composition.split('\n').map((l) => l.replace(re, (_m, p: string) => p + e.name.trim()));
      const c = lines.join('\n');
      if (c === x.composition) return x;
      touched++;
      return { ...x, composition: c };
    });
    if (touched) {
      set({ entries });
      say(`Se actualizó el nombre en ${touched} entrada(s) que nombraban a «${old.trim()}».`);
    }
  };

  const goTo = (e: DictEntry) => {
    setFilter('');
    setTypeFilter('');
    setFlash(e.id);
    setTimeout(() => document.getElementById(`dd-${e.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
    setTimeout(() => setFlash((f) => (f === e.id ? null : f)), 1600);
  };

  const addEntry = (type: DictEntryType) => {
    const base = { flujo: 'Nuevo_Flujo', almacen: 'Nueva_Demora', estructura: 'Nueva_Estructura', elemento: 'Nuevo_Atributo' }[type];
    const e: DictEntry = { id: uid('dd'), name: base, type, composition: '', description: '', where: [], fromDiagrams: false };
    set({ entries: [...latest.current.entries, e] });
    goTo(e);
  };

  const exportCsv = () => {
    warnPending();
    const head = ['Nombre', 'Componente', 'Origen - destino / Código', 'Contenido', 'Descripción'];
    const lines = [
      head,
      ...alphabetical(dict.entries).map((e) => [
        e.name,
        `${dictType(e.type).label} (${dictType(e.type).short})`,
        e.type === 'flujo' ? e.where.join(' / ') : e.type === 'almacen' ? (e.code ?? '') : '',
        e.type === 'elemento' ? e.composition : parseComposition(e.composition).map(componentText).join('\n'),
        e.description,
      ]),
    ];
    download('\ufeff' + lines.map((l) => l.map(csvCell).join(';')).join('\n'), 'text/csv;charset=utf-8', `${safeFile(dict.name, 'diccionario')}.csv`);
  };

  const warnPending = () => {
    if (pending.length) say(`Ojo: se exportó con ${pending.length} entrada(s) sin completar (marcadas en rojo).`);
  };

  const exportTxt = () => {
    warnPending();
    const text = alphabetical(dict.entries)
      .map((e) => entryLines(e).join('\n'))
      .join(`\n${SEPARATOR}\n`);
    download(text + '\n', 'text/plain;charset=utf-8', `${safeFile(dict.name, 'diccionario')}.txt`);
  };

  const missing = dict.entries.filter((e) => (e.type === 'flujo' || e.type === 'almacen') && e.fromDiagrams && e.where.length === 0).length;
  const pending = alphabetical(dict.entries).filter((e) => missingFields(e).length);
  const incomplete = pending.length;

  return (
    <div className="editor dict">
      <div className="toolbar">
        <button
          onClick={() => {
            const n = onRefresh();
            say(n ? `Se agregaron ${n} entrada(s) nuevas desde los diagramas.` : 'El diccionario ya tenía todos los flujos y demoras de los diagramas.');
          }}
          title="Lee los DFD y diagramas de contexto de la carpeta y agrega los flujos y demoras que falten, sin borrar lo que ya escribiste"
        >
          ⟳ Actualizar desde los DFD
        </button>
        <select
          className="add-select"
          value=""
          onChange={(e) => {
            if (e.target.value) addEntry(e.target.value as DictEntryType);
          }}
          title="Agregar una entrada a mano"
        >
          <option value="">+ Agregar…</option>
          {DICT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label} ({t.short})
            </option>
          ))}
        </select>
        <span className="sep" />
        <button onClick={exportTxt} title="Texto con el formato de la cátedra">
          Exportar TXT
        </button>
        <button onClick={exportCsv}>Exportar CSV</button>
        <span className="spacer" />
        <input className="search" placeholder="Buscar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DictEntryType | '')}>
          <option value="">Todos los componentes</option>
          {DICT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.plural}
            </option>
          ))}
        </select>
      </div>
      <div className="workspace">
        <div className="dict-main">
          {msg && <div className="dict-msg">{msg}</div>}
          {dict.entries.length > 0 &&
            (pending.length ? (
              <div className="dict-msg warn pending">
                <b>Faltan datos en {pending.length} entrada(s):</b>{' '}
                {pending.map((e) => (
                  <button key={e.id} className="link" onClick={() => goTo(e)} title={`Falta: ${missingFields(e).join(', ')}`}>
                    {e.name || '(sin nombre)'} ({dictType(e.type).short})
                  </button>
                ))}
              </div>
            ) : (
              <div className="dict-msg ok">✓ Está todo completo: el diccionario está listo para exportar y entregar.</div>
            ))}
          {missing > 0 && (
            <div className="dict-msg warn">{missing} flujo(s) o demora(s) ya no aparecen en ningún diagrama de la carpeta (marcados en gris). Revisalos o borralos.</div>
          )}
          {groups.map((g) => (
            <section key={g.type.id} className="dd-section">
              <h2>
                {g.type.plural} <span className="muted">({g.type.short})</span>
              </h2>
              {g.entries.map((e) => {
                const stale = (e.type === 'flujo' || e.type === 'almacen') && e.fromDiagrams && e.where.length === 0;
                const refs = usedBy.get(normName(e.name)) ?? [];
                const comps = e.type === 'elemento' ? [] : parseComposition(e.composition);
                const orphan = (e.type === 'estructura' || e.type === 'elemento') && refs.length === 0;
                const lacks = missingFields(e);
                return (
                  <article key={e.id} id={`dd-${e.id}`} className={`dd-card ${stale ? 'stale' : ''} ${lacks.length ? 'incomplete' : ''} ${flash === e.id ? 'flash' : ''}`}>
                    <header className="dd-head">
                      <input
                        className="dd-name"
                        value={e.name}
                        aria-label="Nombre"
                        onFocus={() => (nameBefore.current = e.name)}
                        onChange={(ev) => setEntry(e.id, { name: ev.target.value })}
                        onBlur={() => renameRefs(e)}
                      />
                      <span className="dd-suffix">({dictType(e.type).short})</span>
                      {lacks.length > 0 && <span className="dd-badge missing">falta: {lacks.join(', ')}</span>}
                      {orphan && <span className="dd-badge">sin uso</span>}
                      {stale && <span className="dd-badge">ya no aparece en los DFD</span>}
                      <span className="spacer" />
                      <select value={e.type} aria-label="Tipo de componente" onChange={(ev) => setEntry(e.id, { type: ev.target.value as DictEntryType })}>
                        {DICT_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      {confirmDel === e.id ? (
                        <span className="nowrap">
                          <button className="danger small" onClick={() => set({ entries: latest.current.entries.filter((x) => x.id !== e.id) })}>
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
                    </header>

                    {e.type === 'flujo' && (
                      <div className="dd-row">
                        <span className="dd-label">Origen - destino</span>
                        <div className="mono dd-od">{e.where.length ? e.where.map((w) => <div key={w}>{w}</div>) : <span className="muted">? - ? (no está en ningún DFD)</span>}</div>
                      </div>
                    )}
                    {e.type === 'almacen' && (
                      <label className="dd-row">
                        <span className="dd-label">Código</span>
                        <input className="mono dd-code" value={e.code ?? ''} placeholder="D1" onChange={(ev) => setEntry(e.id, { code: ev.target.value })} />
                      </label>
                    )}
                    {(e.type === 'estructura' || e.type === 'elemento') && (
                      <label className="dd-row">
                        <span className="dd-label">Descripción de la idea</span>
                        <textarea rows={1} value={e.description} placeholder="(opcional)" onChange={(ev) => setEntry(e.id, { description: ev.target.value })} />
                      </label>
                    )}

                    <label className="dd-row">
                      <span className="dd-label">{CONTENT_LABEL[e.type]}</span>
                      {e.type === 'elemento' ? (
                        <input className="mono" value={e.composition} placeholder={CONTENT_HINT.elemento} onChange={(ev) => setEntry(e.id, { composition: ev.target.value })} />
                      ) : (
                        <textarea
                          className="mono dd-content"
                          rows={2}
                          value={e.composition}
                          placeholder={CONTENT_HINT[e.type]}
                          onFocus={() => (contentBefore.current = e.composition)}
                          onChange={(ev) => setEntry(e.id, { composition: ev.target.value })}
                          onBlur={() => commitContent(e.id)}
                        />
                      )}
                    </label>

                    {comps.length > 0 && (
                      <div className="dd-chips">
                        {comps.map((c, i) => (
                          <span key={i} className="dd-comp">
                            {c.names.length > 1 && <span className="dd-mod">[</span>}
                            {c.names.map((n, j) => {
                              const target = byName.get(normName(n));
                              return (
                                <span key={j}>
                                  {j > 0 && <span className="dd-mod"> / </span>}
                                  {target ? (
                                    <button
                                      className={`dd-chip ${target.composition.trim() ? '' : 'empty'}`}
                                      title={target.composition.trim() ? `Ir a ${target.name}` : `Ir a ${target.name} (todavía sin definir)`}
                                      onClick={(ev) => {
                                        ev.preventDefault();
                                        goTo(target);
                                      }}
                                    >
                                      {target.name} <small>{dictType(target.type).short}</small>
                                    </button>
                                  ) : (
                                    <span className="dd-chip pending" title="Se agrega al diccionario al salir del campo">
                                      {n} <small>nuevo</small>
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                            {c.names.length > 1 && <span className="dd-mod">]</span>}
                            {c.optional && !c.repeat?.startsWith('0') && <span className="dd-mod">opcional</span>}
                            {c.repeat && <span className="dd-mod">*({c.repeat})</span>}
                          </span>
                        ))}
                      </div>
                    )}

                    {e.type === 'flujo' && (
                      <label className="dd-row">
                        <span className="dd-label">Descripción</span>
                        <textarea rows={1} value={e.description} placeholder="(opcional)" onChange={(ev) => setEntry(e.id, { description: ev.target.value })} />
                      </label>
                    )}
                    {e.type === 'almacen' && (
                      <label className="dd-row">
                        <span className="dd-label">Descripción</span>
                        <textarea rows={1} value={e.description} placeholder="(opcional)" onChange={(ev) => setEntry(e.id, { description: ev.target.value })} />
                      </label>
                    )}

                    {refs.length > 0 && (
                      <div className="dd-used">
                        Lo usan:{' '}
                        {refs.map((r) => (
                          <button key={r.id} className="link" onClick={() => goTo(r)}>
                            {r.name} ({dictType(r.type).short})
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          ))}
          {!groups.length && (
            <p className="muted pad">
              {dict.entries.length
                ? 'Ninguna entrada coincide con la búsqueda.'
                : 'El diccionario está vacío. Creá un DFD en esta carpeta y tocá «Actualizar desde los DFD», o agregá entradas a mano.'}
            </p>
          )}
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
          <p className="muted small">
            Los flujos (FD) y demoras (DEM) salen de los DFD y diagramas de contexto de la misma carpeta. Cada estructura (ED) o atributo (DE) que nombres en un contenido se agrega
            solo al diccionario para que lo definas.
          </p>
          <h4>Modalidades</h4>
          <table className="symbols">
            <tbody>
              <tr>
                <td className="mono">Nombre</td>
                <td>obligatorio</td>
              </tr>
              <tr>
                <td className="mono">(Nombre)</td>
                <td>opcional</td>
              </tr>
              <tr>
                <td className="mono">Nombre *(1,n)</td>
                <td>repetitivo (mín., máx.). *(0,n) también es opcional</td>
              </tr>
              <tr>
                <td className="mono">[ A / B ]</td>
                <td>excluyentes: uno u otro</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small">Un componente por renglón. Para un atributo (DE) se indica el tipo de dato y sus valores, p. ej. «carácter 1 (A/B/C)».</p>
          <h4>Ejemplo</h4>
          <pre className="mono small example">
            <b>Historia_Comercial</b> (ED){'\n'}Tipo_Cliente{'\n'}Estado_Actual{'\n'}Deuda_Actual{'\n'}Compras_Realizadas *(0,n){'\n'}
            {'\n'}
            <b>Tipo_Factura</b> (DE){'\n'}carácter 1 (A/B/C)
          </pre>
          <p className="muted small">
            {dict.entries.length} entradas · {incomplete} sin completar
          </p>
        </aside>
      </div>
    </div>
  );
}
