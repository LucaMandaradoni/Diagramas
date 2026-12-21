import {
  CROW_CARDS,
  DIAGRAM_TYPES,
  EDGE_KINDS,
  NODE_KINDS,
  type AttributeVariant,
  type CrowCard,
  type DEdge,
  type DNode,
  type Diagram,
  type EdgeData,
  type EdgeKind,
  type Folder,
  type NodeData,
  type Notation,
  type Routing,
} from '../model';

type Props = {
  diagram: Diagram;
  folders: Folder[];
  onDiagramChange: (patch: Partial<Diagram>) => void;
  nodes: DNode[];
  edges: DEdge[];
  edgeKinds: EdgeKind[];
  updateNode: (id: string, patch: Partial<NodeData>) => void;
  updateEdge: (id: string, patch: Partial<EdgeData>) => void;
  changeEdgeKind: (id: string, kind: EdgeKind) => void;
  reverseEdge: (id: string) => void;
  deleteSelection: () => void;
  nodeName: (id: string) => string;
  fromStore: (id: string) => boolean;
  /** Problemas de consistencia del DFD por nodo. */
  issues: Map<string, string>;
  edgeIssues: Map<string, string>;
  generalIssues: string[];
};

const RULES: Record<Diagram['type'], string[]> = {
  class: [
    'Visibilidad: + público, - privado, # protegido, ~ paquete.',
    'Atributo: visibilidad nombre: Tipo [= valor]. Operación: visibilidad nombre(param: Tipo): Retorno.',
    'Escribí «static» al inicio para subrayar (miembro de clase) y «abstract» para cursiva.',
    'Herencia: de la hija al padre. Agregación/composición: del todo a la parte.',
    'Multiplicidades típicas: 1, 0..1, 0..*, 1..*, *.',
  ],
  usecase: [
    'Los actores quedan fuera del límite del sistema; los casos de uso, dentro.',
    'Nombrá los casos de uso con verbo en infinitivo (p. ej. «Registrar pedido»).',
    '«include»: del caso base al incluido. «extend»: del que extiende al base.',
    'Al mover el límite del sistema se mueve todo lo que tiene adentro.',
  ],
  context: [
    'Un único proceso (el sistema, nivel 0) rodeado de entidades externas.',
    'Todos los flujos van entre el sistema y una entidad externa, y llevan nombre. El flujo estímulo (línea doble) es el que dispara al sistema.',
    'No se muestran almacenes de datos en el diagrama de contexto.',
    'Una entidad externa repetida para evitar cruces conserva su código y lleva la esquina superior derecha tachada (se marca sola).',
    'Si no se sabe quién envía un dato, el flujo sale de un «?». El «?» nunca recibe: las salidas van a entidades externas conocidas.',
  ],
  dfd: [
    'Los flujos unen procesos, entidades externas y almacenes. Una entidad externa puede escribir o leer un almacén (datos demorados).',
    'No se permiten flujos almacén → almacén ni entidad externa → entidad externa.',
    'Lo que sale de un almacén se llama igual que lo que entra: los flujos de salida toman ese nombre solos (se puede cambiar).',
    'Flujo estímulo (línea doble): dispara la ejecución de un proceso.',
    'Toda entrada a un proceso pasa antes por una demora. Excepciones: el flujo estímulo y la consulta-respuesta (el proceso le pide algo a una entidad externa, que tiene que generarlo: hay un flujo de consulta del proceso a la entidad y otro de respuesta). Si el dato ya existía, alcanza con el flujo de consulta del proceso hacia la entidad. Los flujos que no cumplen se ven en rojo.',
    'Para evitar cruces se pueden duplicar entidades externas y almacenes (copiar y pegar): el duplicado conserva el código y se marca solo (esquina superior derecha tachada en la entidad, línea doble entre ID y nombre en el almacén). «Reordenar» reacomoda el diagrama para que las flechas no se crucen.',
    'Todo proceso necesita una salida que llegue a una entidad externa, y todo almacén tiene que ser leído por algún proceso. Los que no cumplen se marcan con «!».',
    'Si el relevamiento no dice quién envía un dato, el flujo sale de un «?». El «?» nunca recibe flujos.',
    'Los procesos se identifican P1, P2, P3… (P1.1, P1.2… al descomponer) y se nombran con verbo + objeto.',
    'Cada flujo lleva un nombre (sustantivo) que describe los datos que transporta.',
    'Mantené el balanceo: los flujos de entrada/salida deben coincidir con el nivel superior.',
  ],
  er: [
    'Chen: entidades (rectángulo), relaciones (rombo), atributos (elipse). La cardinalidad (1, N, M) va en el extremo de la entidad.',
    'Línea doble = participación total. Doble rectángulo / doble rombo = entidad débil / relación identificadora.',
    'Pata de gallo: marcá PK / FK al comienzo de cada columna. Línea continua = relación identificadora (es la opción por defecto); punteada = no identificadora.',
  ],
};

function endLabelNames(kind: EdgeKind): [string, string] | null {
  switch (kind) {
    case 'association':
    case 'directedAssociation':
    case 'aggregation':
    case 'composition':
      return ['Multiplicidad / rol en el origen', 'Multiplicidad / rol en el destino'];
    case 'erLine':
      return ['Cardinalidad en el origen', 'Cardinalidad en el destino'];
    case 'crowRel':
      return ['Texto en el origen (opcional)', 'Texto en el destino (opcional)'];
    default:
      return null;
  }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function Inspector(p: Props) {
  const { diagram, nodes, edges } = p;

  if (nodes.length + edges.length > 1) {
    return (
      <aside className="inspector">
        <h3>Selección múltiple</h3>
        <p className="muted">
          {nodes.length} elemento(s) y {edges.length} relación(es). Podés moverlos juntos, copiarlos (Ctrl+C / Ctrl+V) o duplicarlos (Ctrl+D).
        </p>
        <button className="danger" onClick={p.deleteSelection}>
          Eliminar selección
        </button>
      </aside>
    );
  }

  if (nodes.length === 1) {
    const n = nodes[0];
    const d = n.data;
    const set = (patch: Partial<NodeData>) => p.updateNode(n.id, patch);
    const isClassifier = d.kind === 'class' || d.kind === 'interface' || d.kind === 'enum';
    return (
      <aside className="inspector">
        <h3>{NODE_KINDS[d.kind].label}</h3>
        <p className="muted small">{NODE_KINDS[d.kind].help}</p>
        {p.issues.get(n.id) && <div className="issue-box">⚠ {p.issues.get(n.id)}</div>}
        {d.kind !== 'unknown' && <Field label="Nombre">
          {d.kind === 'note' ? (
            <textarea rows={4} value={d.label} onChange={(e) => set({ label: e.target.value })} />
          ) : (
            <input value={d.label} onChange={(e) => set({ label: e.target.value })} />
          )}
        </Field>}
        {isClassifier && (
          <>
            <Field label="Estereotipo (sin « »)">
              <input value={d.stereotype ?? ''} placeholder="p. ej. entity, controller" onChange={(e) => set({ stereotype: e.target.value })} />
            </Field>
            {d.kind === 'class' && (
              <label className="check">
                <input type="checkbox" checked={!!d.abstract} onChange={(e) => set({ abstract: e.target.checked })} /> Clase abstracta (nombre en cursiva)
              </label>
            )}
            <Field label={d.kind === 'enum' ? 'Literales (uno por línea)' : 'Atributos (uno por línea)'}>
              <textarea className="mono" rows={5} value={d.attributes ?? ''} onChange={(e) => set({ attributes: e.target.value })} placeholder="- nombre: String" />
            </Field>
            <Field label="Operaciones (una por línea)">
              <textarea className="mono" rows={5} value={d.methods ?? ''} onChange={(e) => set({ methods: e.target.value })} placeholder="+ calcular(x: int): double" />
            </Field>
          </>
        )}
        {d.kind === 'table' && (
          <Field label="Atributos / columnas (una por línea, con PK / FK al inicio)">
            <textarea className="mono" rows={8} value={d.attributes ?? ''} onChange={(e) => set({ attributes: e.target.value })} />
          </Field>
        )}
        {(d.kind === 'process' || d.kind === 'store' || (d.kind === 'external' && (diagram.type === 'dfd' || diagram.type === 'context'))) && (
          <Field label={d.kind === 'process' ? (diagram.type === 'dfd' ? 'Identificador (P1, P2…)' : 'Número de proceso') : d.kind === 'store' ? 'Identificador (D1, D2…)' : 'Identificador (a, b, c…)'}>
            <input value={d.number ?? ''} onChange={(e) => set({ number: e.target.value })} />
          </Field>
        )}
        {d.kind === 'attribute' && (
          <Field label="Tipo de atributo">
            <select value={d.variant ?? 'normal'} onChange={(e) => set({ variant: e.target.value as AttributeVariant })}>
              <option value="normal">Simple</option>
              <option value="key">Clave (subrayado)</option>
              <option value="partialKey">Clave parcial (subrayado punteado)</option>
              <option value="multivalued">Multivaluado (doble elipse)</option>
              <option value="derived">Derivado (elipse punteada)</option>
            </select>
          </Field>
        )}
        <button className="danger" onClick={p.deleteSelection}>
          Eliminar elemento
        </button>
      </aside>
    );
  }

  if (edges.length === 1) {
    const e = edges[0];
    const d = e.data!;
    const set = (patch: Partial<EdgeData>) => p.updateEdge(e.id, patch);
    const ends = endLabelNames(d.kind);
    return (
      <aside className="inspector">
        <h3>Relación</h3>
        <p className="muted small">
          Desde <b>{p.nodeName(e.source)}</b> hacia <b>{p.nodeName(e.target)}</b>
        </p>
        {p.edgeIssues.get(e.id) && <div className="issue-box">⚠ {p.edgeIssues.get(e.id)}</div>}
        <Field label="Tipo">
          <select value={d.kind} onChange={(ev) => p.changeEdgeKind(e.id, ev.target.value as EdgeKind)}>
            {[...new Set([...p.edgeKinds, d.kind])].map((k) => (
              <option key={k} value={k}>
                {EDGE_KINDS[k].label}
              </option>
            ))}
          </select>
        </Field>
        <p className="muted small">{EDGE_KINDS[d.kind].help}</p>
        {d.kind !== 'noteAnchor' && (
          <Field label={d.kind === 'dataFlow' || d.kind === 'biFlow' || d.kind === 'stimulusFlow' ? 'Nombre del flujo (datos)' : 'Nombre / etiqueta'}>
            <input value={d.label ?? ''} onChange={(ev) => set({ label: ev.target.value, ...(p.fromStore(e.source) ? { syncName: false } : {}) })} />
          </Field>
        )}
        {p.fromStore(e.source) && (
          <label className="check">
            <input type="checkbox" checked={d.syncName !== false} onChange={(ev) => set({ syncName: ev.target.checked })} /> Mismo nombre que el flujo que entra al almacén
          </label>
        )}
        {ends && (
          <div className="row2">
            <Field label={ends[0]}>
              <input value={d.sourceLabel ?? ''} onChange={(ev) => set({ sourceLabel: ev.target.value })} />
            </Field>
            <Field label={ends[1]}>
              <input value={d.targetLabel ?? ''} onChange={(ev) => set({ targetLabel: ev.target.value })} />
            </Field>
          </div>
        )}
        {d.kind === 'erLine' && (
          <label className="check">
            <input type="checkbox" checked={!!d.total} onChange={(ev) => set({ total: ev.target.checked })} /> Participación total (línea doble)
          </label>
        )}
        {d.kind === 'crowRel' && (
          <>
            <Field label={`Cardinalidad junto a ${p.nodeName(e.source)}`}>
              <select value={d.sourceCard ?? 'one'} onChange={(ev) => set({ sourceCard: ev.target.value as CrowCard })}>
                {CROW_CARDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Cardinalidad junto a ${p.nodeName(e.target)}`}>
              <select value={d.targetCard ?? 'zeroOrMany'} onChange={(ev) => set({ targetCard: ev.target.value as CrowCard })}>
                {CROW_CARDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="check">
              <input type="checkbox" checked={!!d.identifying} onChange={(ev) => set({ identifying: ev.target.checked })} /> Relación identificadora (línea continua)
            </label>
          </>
        )}
        <Field label="Trazado">
          <select value={d.routing ?? 'straight'} onChange={(ev) => set({ routing: ev.target.value as Routing })}>
            <option value="straight">Recto</option>
            <option value="orthogonal">Ortogonal (en ángulo recto)</option>
            <option value="curved">Curvo</option>
          </select>
        </Field>
        <p className="muted small">Arrastrá el punto azul de la relación para curvarla o quebrarla, y sus puntas cuadradas para llevarla a otro elemento. Doble clic sobre un nombre para editarlo.</p>
        <div className="buttons">
          {d.bend && <button onClick={() => set({ bend: undefined })}>Quitar curvatura manual</button>}
          <button onClick={() => p.reverseEdge(e.id)}>⇄ Invertir sentido</button>
          <button className="danger" onClick={p.deleteSelection}>
            Eliminar
          </button>
        </div>
      </aside>
    );
  }

  const typeDef = DIAGRAM_TYPES.find((t) => t.id === diagram.type)!;
  return (
    <aside className="inspector">
      <h3>Diagrama</h3>
      <Field label="Nombre">
        <input value={diagram.name} onChange={(e) => p.onDiagramChange({ name: e.target.value })} />
      </Field>
      <Field label="Tipo">
        <input value={typeDef.label} disabled />
      </Field>
      <Field label="Carpeta">
        <select value={diagram.folderId ?? ''} onChange={(e) => p.onDiagramChange({ folderId: e.target.value || null })}>
          <option value="">Sin carpeta</option>
          {p.folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </Field>
      {typeDef.notations.length > 1 && (
        <Field label="Notación">
          <select value={diagram.notation} onChange={(e) => p.onDiagramChange({ notation: e.target.value as Notation })}>
            {typeDef.notations.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {diagram.type === 'er' && <p className="muted small">Chen y pata de gallo usan elementos distintos: conviene elegir la notación antes de empezar.</p>}
      {(diagram.type === 'dfd' || diagram.type === 'context') && (
        <>
          <h4>Revisión</h4>
          {p.issues.size + p.edgeIssues.size + p.generalIssues.length === 0 ? (
            <p className="muted small">✓ Sin problemas: los procesos llegan a entidades externas, los almacenes se leen y el contexto coincide con el DFD.</p>
          ) : (
            <ul className="rules issues">
              {[...p.issues].map(([id, msg]) => (
                <li key={id}>
                  <b>{p.nodeName(id)}</b>: {msg}
                </li>
              ))}
              {[...p.edgeIssues].map(([id, msg]) => (
                <li key={id}>{msg}</li>
              ))}
              {p.generalIssues.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <h4>Reglas de la notación</h4>
      <ul className="rules">
        {RULES[diagram.type].map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
      <h4>Atajos</h4>
      <ul className="rules">
        <li>Doble clic sobre un texto para editarlo.</li>
        <li>Shift + arrastrar: seleccionar todo lo que toque el rectángulo (también flechas). Ctrl + clic: sumar a la selección.</li>
        <li>Ctrl+Z / Ctrl+Y: deshacer / rehacer.</li>
        <li>Ctrl+C, Ctrl+V, Ctrl+D: copiar, pegar, duplicar.</li>
        <li>Supr o Retroceso: eliminar.</li>
        <li>Seleccioná una relación y arrastrá su punto azul para curvarla, o sus puntas cuadradas para cambiar el origen o el destino. Doble clic sobre su nombre para editarlo.</li>
        <li>Arrastrá desde el borde de un elemento para sacar una flecha; desde el centro, para moverlo.</li>
      </ul>
    </aside>
  );
}
