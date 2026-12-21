import type { Edge, Node, Viewport } from '@xyflow/react';

/* ------------------------------------------------------------------ */
/* Tipos de diagrama y notaciones                                      */
/* ------------------------------------------------------------------ */

export type DiagramType = 'class' | 'usecase' | 'context' | 'dfd' | 'er';
export type Notation = 'yourdon' | 'gane' | 'chen' | 'crowsfoot' | 'uml';

export const DIAGRAM_TYPES: { id: DiagramType; label: string; notations: { id: Notation; label: string }[] }[] = [
  { id: 'class', label: 'Diagrama de clases (UML)', notations: [{ id: 'uml', label: 'UML 2.5' }] },
  { id: 'usecase', label: 'Casos de uso (UML)', notations: [{ id: 'uml', label: 'UML 2.5' }] },
  {
    id: 'context',
    label: 'Diagrama de contexto',
    notations: [
      { id: 'gane', label: 'Gane & Sarson' },
      { id: 'yourdon', label: 'Yourdon / DeMarco' },
    ],
  },
  {
    id: 'dfd',
    label: 'Diagrama de flujo de datos (DFD)',
    notations: [
      { id: 'gane', label: 'Gane & Sarson' },
      { id: 'yourdon', label: 'Yourdon / DeMarco' },
    ],
  },
  {
    id: 'er',
    label: 'Diagrama entidad-relación (DER)',
    notations: [
      { id: 'crowsfoot', label: 'Pata de gallo (Martin / IE)' },
      { id: 'chen', label: 'Chen' },
    ],
  },
];

export const diagramTypeLabel = (t: DiagramType) => DIAGRAM_TYPES.find((d) => d.id === t)?.label ?? t;

/* ------------------------------------------------------------------ */
/* Nodos                                                               */
/* ------------------------------------------------------------------ */

export type NodeKind =
  | 'class'
  | 'interface'
  | 'enum'
  | 'note'
  | 'actor'
  | 'usecase'
  | 'boundary'
  | 'process'
  | 'external'
  | 'unknown'
  | 'store'
  | 'entity'
  | 'weakEntity'
  | 'relationship'
  | 'identifyingRelationship'
  | 'attribute'
  | 'table';

export type AttributeVariant = 'normal' | 'key' | 'partialKey' | 'multivalued' | 'derived';

export type NodeData = {
  kind: NodeKind;
  label: string;
  /** Estereotipo UML (sin «»). */
  stereotype?: string;
  abstract?: boolean;
  /** Atributos (una línea por atributo) o columnas de una tabla. */
  attributes?: string;
  /** Operaciones (una línea por operación) o literales de un enum. */
  methods?: string;
  /** Número de proceso (DFD) o identificador de almacén (D1). */
  number?: string;
  /** Variante de atributo en notación Chen. */
  variant?: AttributeVariant;
  [key: string]: unknown;
};

export type DNode = Node<NodeData>;

export type ShapeGeom = 'rect' | 'ellipse' | 'diamond';

export type NodeKindDef = {
  kind: NodeKind;
  label: string;
  /** Tamaño inicial. Si es null, el nodo se ajusta a su contenido. */
  size: { width: number; height: number } | null;
  geom: ShapeGeom | ((notation: Notation) => ShapeGeom);
  resizable: boolean;
  defaults: Partial<NodeData>;
  help: string;
};

export const NODE_KINDS: Record<NodeKind, NodeKindDef> = {
  class: {
    kind: 'class',
    label: 'Clase',
    size: null,
    geom: 'rect',
    resizable: false,
    defaults: { label: 'Clase', attributes: '- id: int', methods: '+ operacion(): void' },
    help: 'Clase con nombre, atributos y operaciones.',
  },
  interface: {
    kind: 'interface',
    label: 'Interfaz',
    size: null,
    geom: 'rect',
    resizable: false,
    defaults: { label: 'IInterfaz', stereotype: 'interface', attributes: '', methods: '+ operacion(): void' },
    help: 'Interfaz con estereotipo «interface».',
  },
  enum: {
    kind: 'enum',
    label: 'Enumeración',
    size: null,
    geom: 'rect',
    resizable: false,
    defaults: { label: 'Estado', stereotype: 'enumeration', attributes: 'ACTIVO\nINACTIVO', methods: '' },
    help: 'Enumeración con sus literales.',
  },
  note: {
    kind: 'note',
    label: 'Nota',
    size: { width: 170, height: 70 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'Comentario' },
    help: 'Comentario UML. Se ancla con una línea punteada.',
  },
  actor: {
    kind: 'actor',
    label: 'Actor',
    size: { width: 80, height: 110 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'Actor' },
    help: 'Rol que interactúa con el sistema.',
  },
  usecase: {
    kind: 'usecase',
    label: 'Caso de uso',
    size: { width: 160, height: 70 },
    geom: 'ellipse',
    resizable: true,
    defaults: { label: 'Caso de uso' },
    help: 'Funcionalidad que el sistema ofrece a un actor.',
  },
  boundary: {
    kind: 'boundary',
    label: 'Límite del sistema',
    size: { width: 360, height: 420 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'Sistema' },
    help: 'Rectángulo que delimita el sistema. Al moverlo, se mueven los casos de uso que contiene.',
  },
  process: {
    kind: 'process',
    label: 'Proceso',
    size: { width: 130, height: 130 },
    geom: (n) => (n === 'gane' ? 'rect' : 'ellipse'),
    resizable: true,
    defaults: { label: 'Proceso', number: 'P1' },
    help: 'Transforma flujos de entrada en flujos de salida.',
  },
  external: {
    kind: 'external',
    label: 'Entidad externa',
    size: { width: 140, height: 70 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'Entidad externa' },
    help: 'Origen o destino de datos fuera del sistema (terminador).',
  },
  unknown: {
    kind: 'unknown',
    label: 'Origen desconocido (?)',
    size: { width: 56, height: 56 },
    geom: 'ellipse',
    resizable: false,
    defaults: { label: '?' },
    help: 'Origen de datos que el relevamiento no identificó. Solo puede enviar flujos, nunca recibirlos.',
  },
  store: {
    kind: 'store',
    label: 'Almacén de datos',
    // La mitad del alto de una entidad externa (70)
    size: { width: 170, height: 35 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'Almacén', number: 'D1' },
    help: 'Datos en reposo.',
  },
  entity: {
    kind: 'entity',
    label: 'Entidad',
    size: { width: 130, height: 56 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'ENTIDAD' },
    help: 'Entidad fuerte.',
  },
  weakEntity: {
    kind: 'weakEntity',
    label: 'Entidad débil',
    size: { width: 130, height: 56 },
    geom: 'rect',
    resizable: true,
    defaults: { label: 'ENTIDAD_DEBIL' },
    help: 'Entidad que depende de otra para identificarse (doble rectángulo).',
  },
  relationship: {
    kind: 'relationship',
    label: 'Relación',
    size: { width: 130, height: 76 },
    geom: 'diamond',
    resizable: true,
    defaults: { label: 'relación' },
    help: 'Relación entre entidades (rombo).',
  },
  identifyingRelationship: {
    kind: 'identifyingRelationship',
    label: 'Relación identificadora',
    size: { width: 140, height: 80 },
    geom: 'diamond',
    resizable: true,
    defaults: { label: 'identifica' },
    help: 'Relación que identifica a una entidad débil (doble rombo).',
  },
  attribute: {
    kind: 'attribute',
    label: 'Atributo',
    size: { width: 110, height: 46 },
    geom: 'ellipse',
    resizable: true,
    defaults: { label: 'atributo', variant: 'normal' },
    help: 'Atributo. Puede ser clave, multivaluado o derivado.',
  },
  table: {
    kind: 'table',
    label: 'Entidad (tabla)',
    size: null,
    geom: 'rect',
    resizable: false,
    defaults: { label: 'ENTIDAD', attributes: 'PK id: int\nnombre: varchar(80)' },
    help: 'Entidad con sus atributos. Marcá las claves con PK / FK al principio.',
  },
};

export const geomOf = (kind: NodeKind, notation: Notation): ShapeGeom => {
  const g = NODE_KINDS[kind].geom;
  return typeof g === 'function' ? g(notation) : g;
};

export type PaletteItem = { kind: NodeKind; label: string; defaults?: Partial<NodeData> };

export function paletteFor(type: DiagramType, notation: Notation): PaletteItem[] {
  switch (type) {
    case 'class':
      return [
        { kind: 'class', label: 'Clase' },
        { kind: 'class', label: 'Clase abstracta', defaults: { label: 'ClaseAbstracta', abstract: true } },
        { kind: 'interface', label: 'Interfaz' },
        { kind: 'enum', label: 'Enumeración' },
        { kind: 'note', label: 'Nota' },
      ];
    case 'usecase':
      return [
        { kind: 'actor', label: 'Actor' },
        { kind: 'usecase', label: 'Caso de uso' },
        { kind: 'boundary', label: 'Límite del sistema' },
        { kind: 'note', label: 'Nota' },
      ];
    case 'context':
      return [
        { kind: 'process', label: 'Sistema (proceso 0)', defaults: { label: 'Sistema', number: '0' } },
        { kind: 'external', label: 'Entidad externa' },
        { kind: 'unknown', label: 'Origen desconocido (?)' },
      ];
    case 'dfd':
      return [
        { kind: 'process', label: 'Proceso' },
        { kind: 'external', label: 'Entidad externa' },
        { kind: 'store', label: 'Almacén de datos' },
        { kind: 'unknown', label: 'Origen desconocido (?)' },
      ];
    case 'er':
      if (notation === 'crowsfoot') return [{ kind: 'table', label: 'Entidad (tabla)' }];
      return [
        { kind: 'entity', label: 'Entidad' },
        { kind: 'weakEntity', label: 'Entidad débil' },
        { kind: 'relationship', label: 'Relación' },
        { kind: 'identifyingRelationship', label: 'Relación identificadora' },
        { kind: 'attribute', label: 'Atributo' },
        { kind: 'attribute', label: 'Atributo clave', defaults: { label: 'id', variant: 'key' } },
        { kind: 'attribute', label: 'Atributo multivaluado', defaults: { label: 'telefonos', variant: 'multivalued' } },
        { kind: 'attribute', label: 'Atributo derivado', defaults: { label: 'edad', variant: 'derived' } },
      ];
  }
}

/* ------------------------------------------------------------------ */
/* Relaciones (aristas)                                                */
/* ------------------------------------------------------------------ */

export type EdgeKind =
  | 'association'
  | 'directedAssociation'
  | 'aggregation'
  | 'composition'
  | 'generalization'
  | 'realization'
  | 'dependency'
  | 'noteAnchor'
  | 'ucAssociation'
  | 'include'
  | 'extend'
  | 'ucGeneralization'
  | 'dataFlow'
  | 'stimulusFlow'
  | 'biFlow'
  | 'erLine'
  | 'crowRel';

export type Deco =
  | 'none'
  | 'openArrow'
  | 'filledArrow'
  | 'hollowTriangle'
  | 'hollowDiamond'
  | 'filledDiamond'
  | 'cfOne'
  | 'cfZeroOrOne'
  | 'cfMany'
  | 'cfOneOrMany'
  | 'cfZeroOrMany';

export type Routing = 'straight' | 'orthogonal' | 'curved';

export type CrowCard = 'one' | 'zeroOrOne' | 'many' | 'oneOrMany' | 'zeroOrMany';

export const CROW_CARDS: { id: CrowCard; label: string }[] = [
  { id: 'one', label: 'Uno y solo uno ( || )' },
  { id: 'zeroOrOne', label: 'Cero o uno ( o| )' },
  { id: 'oneOrMany', label: 'Uno o muchos ( |< )' },
  { id: 'zeroOrMany', label: 'Cero o muchos ( o< )' },
  { id: 'many', label: 'Muchos ( < )' },
];

export type EdgeData = {
  kind: EdgeKind;
  label?: string;
  /** Texto en el extremo origen (multiplicidad, rol, cardinalidad). */
  sourceLabel?: string;
  /** Texto en el extremo destino. */
  targetLabel?: string;
  routing?: Routing;
  /** Participación total (Chen): línea doble. */
  total?: boolean;
  sourceCard?: CrowCard;
  targetCard?: CrowCard;
  /** Pata de gallo: relación identificadora (línea continua) o no (punteada). */
  identifying?: boolean;
  /** Punto de quiebre/curvatura elegido por el usuario, relativo al punto medio entre los dos nodos. */
  bend?: { x: number; y: number };
  /** Flujo que sale de un almacén: copia el nombre del flujo de entrada (false = nombre propio). */
  syncName?: boolean;
  /** Desplazamiento manual de cada etiqueta (label, source, target). */
  labelOffsets?: Partial<Record<LabelPart, { x: number; y: number }>>;
  [key: string]: unknown;
};

export type LabelPart = 'label' | 'source' | 'target';

export type DEdge = Edge<EdgeData>;

export type EdgeKindDef = {
  kind: EdgeKind;
  label: string;
  dashed: boolean;
  /** Línea doble (p. ej. flujo estímulo). */
  double?: boolean;
  start: Deco;
  end: Deco;
  defaultLabel?: string;
  help: string;
};

export const EDGE_KINDS: Record<EdgeKind, EdgeKindDef> = {
  association: { kind: 'association', label: 'Asociación', dashed: false, start: 'none', end: 'none', help: 'Relación estructural entre clases.' },
  directedAssociation: {
    kind: 'directedAssociation',
    label: 'Asociación dirigida',
    dashed: false,
    start: 'none',
    end: 'openArrow',
    help: 'Asociación navegable desde el origen hacia el destino.',
  },
  aggregation: {
    kind: 'aggregation',
    label: 'Agregación',
    dashed: false,
    start: 'hollowDiamond',
    end: 'none',
    help: 'Arrastrá desde el TODO hacia la PARTE. Rombo vacío en el todo.',
  },
  composition: {
    kind: 'composition',
    label: 'Composición',
    dashed: false,
    start: 'filledDiamond',
    end: 'none',
    help: 'Arrastrá desde el TODO hacia la PARTE. Rombo lleno en el todo.',
  },
  generalization: {
    kind: 'generalization',
    label: 'Herencia (generalización)',
    dashed: false,
    start: 'none',
    end: 'hollowTriangle',
    help: 'Arrastrá desde la clase HIJA hacia la clase PADRE.',
  },
  realization: {
    kind: 'realization',
    label: 'Realización (implementa)',
    dashed: true,
    start: 'none',
    end: 'hollowTriangle',
    help: 'Arrastrá desde la clase hacia la interfaz que implementa.',
  },
  dependency: {
    kind: 'dependency',
    label: 'Dependencia',
    dashed: true,
    start: 'none',
    end: 'openArrow',
    help: 'El origen usa / depende del destino.',
  },
  noteAnchor: { kind: 'noteAnchor', label: 'Anclaje de nota', dashed: true, start: 'none', end: 'none', help: 'Une una nota con el elemento que comenta.' },
  ucAssociation: {
    kind: 'ucAssociation',
    label: 'Asociación',
    dashed: false,
    start: 'none',
    end: 'none',
    help: 'Comunicación entre un actor y un caso de uso.',
  },
  include: {
    kind: 'include',
    label: 'Inclusión «include»',
    dashed: true,
    start: 'none',
    end: 'openArrow',
    defaultLabel: '«include»',
    help: 'Arrastrá desde el caso BASE hacia el caso INCLUIDO.',
  },
  extend: {
    kind: 'extend',
    label: 'Extensión «extend»',
    dashed: true,
    start: 'none',
    end: 'openArrow',
    defaultLabel: '«extend»',
    help: 'Arrastrá desde el caso que EXTIENDE hacia el caso BASE.',
  },
  ucGeneralization: {
    kind: 'ucGeneralization',
    label: 'Generalización',
    dashed: false,
    start: 'none',
    end: 'hollowTriangle',
    help: 'Arrastrá desde el HIJO hacia el PADRE (actores o casos de uso).',
  },
  dataFlow: { kind: 'dataFlow', label: 'Flujo de datos', dashed: false, start: 'none', end: 'filledArrow', help: 'Datos en movimiento. Ponele un nombre.' },
  stimulusFlow: {
    kind: 'stimulusFlow',
    label: 'Flujo estímulo',
    dashed: false,
    double: true,
    start: 'none',
    end: 'filledArrow',
    help: 'Flujo que dispara (estimula) un proceso. Igual que un flujo de datos, pero con línea doble.',
  },
  biFlow: {
    kind: 'biFlow',
    label: 'Flujo bidireccional',
    dashed: false,
    start: 'filledArrow',
    end: 'filledArrow',
    help: 'Diálogo en ambos sentidos (mejor usar dos flujos con nombre).',
  },
  erLine: {
    kind: 'erLine',
    label: 'Conexión',
    dashed: false,
    start: 'none',
    end: 'none',
    help: 'Une entidades con relaciones y atributos. La cardinalidad va en el extremo de la entidad.',
  },
  crowRel: {
    kind: 'crowRel',
    label: 'Relación',
    dashed: false,
    start: 'cfOne',
    end: 'cfZeroOrMany',
    help: 'Relación con cardinalidad en cada extremo.',
  },
};

export function edgeKindsFor(type: DiagramType, notation: Notation): EdgeKind[] {
  switch (type) {
    case 'class':
      return ['association', 'directedAssociation', 'aggregation', 'composition', 'generalization', 'realization', 'dependency', 'noteAnchor'];
    case 'usecase':
      return ['ucAssociation', 'include', 'extend', 'ucGeneralization', 'noteAnchor'];
    case 'context':
    case 'dfd':
      return ['dataFlow', 'stimulusFlow'];
    case 'er':
      return notation === 'crowsfoot' ? ['crowRel'] : ['erLine'];
  }
}

export const CROW_DECO: Record<CrowCard, Deco> = {
  one: 'cfOne',
  zeroOrOne: 'cfZeroOrOne',
  many: 'cfMany',
  oneOrMany: 'cfOneOrMany',
  zeroOrMany: 'cfZeroOrMany',
};

/* ------------------------------------------------------------------ */
/* Reglas de conexión según la notación                                */
/* ------------------------------------------------------------------ */

const isClassifier = (k: NodeKind) => k === 'class' || k === 'interface' || k === 'enum';
const isChenEntity = (k: NodeKind) => k === 'entity' || k === 'weakEntity';
const isChenRel = (k: NodeKind) => k === 'relationship' || k === 'identifyingRelationship';

/** Devuelve null si la conexión es válida, o un mensaje explicando por qué no. */
export function validateConnection(
  type: DiagramType,
  edgeKind: EdgeKind,
  s: NodeKind,
  t: NodeKind,
  sameNode: boolean,
): string | null {
  if (sameNode) {
    if (type === 'class' && isClassifier(s) && ['association', 'directedAssociation', 'aggregation', 'composition', 'dependency'].includes(edgeKind))
      return null;
    if (type === 'er' && s === 'table') return null;
    return 'Un elemento no puede conectarse consigo mismo con este tipo de relación.';
  }
  if (s === 'boundary' || t === 'boundary') return 'El límite del sistema no se conecta: ubicá los casos de uso dentro de él.';

  if (edgeKind === 'noteAnchor') {
    if (s === 'note' || t === 'note') return null;
    return 'El anclaje de nota debe tener una nota en uno de sus extremos.';
  }
  if (s === 'note' || t === 'note') return 'Una nota solo se une con un anclaje de nota (línea punteada).';

  if (t === 'unknown') return 'El signo «?» no puede recibir flujos: las salidas van siempre hacia entidades externas conocidas.';
  if (s === 'unknown') {
    if (edgeKind === 'biFlow') return 'El signo «?» solo envía datos: usá un flujo de un solo sentido.';
    if (t === 'external') return 'El signo «?» representa una entidad externa no identificada: sus flujos van a un proceso o a un almacén.';
    if (type === 'context' && t !== 'process') return 'En el diagrama de contexto el «?» envía datos al sistema.';
    return null;
  }

  switch (type) {
    case 'class':
      if (!isClassifier(s) || !isClassifier(t)) return 'Conexión no válida.';
      if (edgeKind === 'realization' && t !== 'interface') return 'La realización debe apuntar a una interfaz.';
      if (edgeKind === 'realization' && s === 'interface') return 'Una interfaz no realiza otra interfaz: usá herencia (generalización).';
      if (edgeKind === 'generalization' && s !== t && !(s === 'class' && t === 'class'))
        return 'La herencia es entre elementos del mismo tipo (clase→clase, interfaz→interfaz).';
      return null;
    case 'usecase':
      if (s === 'actor' && t === 'actor') return edgeKind === 'ucGeneralization' ? null : 'Entre actores solo se permite la generalización.';
      if (s === 'usecase' && t === 'usecase')
        return edgeKind === 'ucAssociation' ? 'Entre casos de uso usá «include», «extend» o generalización.' : null;
      if ((s === 'actor' && t === 'usecase') || (s === 'usecase' && t === 'actor'))
        return edgeKind === 'ucAssociation' ? null : 'Entre actor y caso de uso solo va una asociación (línea continua).';
      return 'Conexión no válida.';
    case 'context':
      if ((s === 'process' && t === 'external') || (s === 'external' && t === 'process')) return null;
      if (s === 'external' && t === 'external') return 'En el diagrama de contexto los flujos van siempre entre el sistema y una entidad externa.';
      return 'En el diagrama de contexto solo hay un proceso (el sistema) y entidades externas.';
    case 'dfd':
      if (s === 'store' && t === 'store') return 'Un flujo no puede ir de almacén a almacén: debe pasar por un proceso.';
      if (s === 'external' && t === 'external') return 'Dos entidades externas no se comunican directamente en un DFD.';
      // Entidad externa ↔ almacén: datos demorados generados o consultados desde afuera del sistema.
      return null;
    case 'er':
      if (edgeKind === 'crowRel') return s === 'table' && t === 'table' ? null : 'Conexión no válida.';
      if (isChenEntity(s) && isChenEntity(t)) return 'Dos entidades se vinculan mediante una relación (rombo).';
      if (isChenRel(s) && isChenRel(t)) return 'Dos relaciones no se conectan entre sí.';
      if (s === 'attribute' && t === 'attribute') return null; // atributo compuesto
      return null;
  }
}

/** Elige el tipo de relación por defecto cuando el preferido no es válido. */
export function pickEdgeKind(type: DiagramType, notation: Notation, preferred: EdgeKind, s: NodeKind, t: NodeKind, same: boolean) {
  const kinds = edgeKindsFor(type, notation);
  if (s === 'note' || t === 'note') return { kind: 'noteAnchor' as EdgeKind, error: null };
  const order = [preferred, ...kinds.filter((k) => k !== preferred)];
  let firstError: string | null = null;
  for (const k of order) {
    const err = validateConnection(type, k, s, t, same);
    if (!err) return { kind: k, error: null };
    if (!firstError) firstError = err;
  }
  return { kind: preferred, error: firstError };
}

export const defaultRouting = (type: DiagramType): Routing => (type === 'dfd' || type === 'context' ? 'curved' : 'straight');

/* ------------------------------------------------------------------ */
/* Documento                                                           */
/* ------------------------------------------------------------------ */

export type Diagram = {
  kind?: 'diagram';
  id: string;
  name: string;
  /** Carpeta (proyecto) a la que pertenece. */
  folderId?: string | null;
  type: DiagramType;
  notation: Notation;
  nodes: DNode[];
  edges: DEdge[];
  viewport?: Viewport;
  updatedAt: number;
  file?: DiskFile;
};

export const FILE_FORMAT = 'diagramador/v1';

export const uid = (p = 'n') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export function makeNode(kind: NodeKind, position: { x: number; y: number }, extra?: Partial<NodeData>): DNode {
  const def = NODE_KINDS[kind];
  const node: DNode = {
    id: uid('n'),
    type: kind,
    position,
    data: { kind, ...def.defaults, ...extra } as NodeData,
  };
  if (def.size) {
    node.width = def.size.width;
    node.height = def.size.height;
  }
  if (kind === 'boundary') node.zIndex = -1;
  return node;
}

export function makeEdge(type: DiagramType, kind: EdgeKind, source: string, target: string, extra?: Partial<EdgeData>): DEdge {
  const def = EDGE_KINDS[kind];
  const data: EdgeData = { kind, routing: defaultRouting(type), label: def.defaultLabel ?? '' };
  if (kind === 'crowRel') {
    data.sourceCard = 'one';
    data.targetCard = 'zeroOrMany';
    data.identifying = true; // línea continua por defecto
  }
  return { id: uid('e'), type: 'relation', source, target, data: { ...data, ...extra } };
}

export function defaultNotation(type: DiagramType): Notation {
  return DIAGRAM_TYPES.find((d) => d.id === type)!.notations[0].id;
}

/** Carpeta de proyecto: agrupa diagramas y diccionarios relacionados. */
export type Folder = {
  id: string;
  name: string;
  collapsed?: boolean;
  /** Nombre de la carpeta de la PC vinculada (se guarda sola ahí). */
  disk?: string;
};

/** Archivo de la PC donde vive un diagrama o diccionario de una carpeta vinculada. */
export type DiskFile = { folder: string; name: string; for: string };

/* ------------------------------------------------------------------ */
/* Diccionario de datos                                                */
/* ------------------------------------------------------------------ */

export type DictEntryType = 'flujo' | 'almacen' | 'estructura' | 'elemento';

/** Componentes del diccionario según la cátedra: FD, DEM, ED y DE. */
export const DICT_TYPES: { id: DictEntryType; label: string; short: string; plural: string }[] = [
  { id: 'flujo', label: 'Flujo de datos', short: 'FD', plural: 'Flujos de datos' },
  { id: 'almacen', label: 'Demora', short: 'DEM', plural: 'Demoras' },
  { id: 'estructura', label: 'Estructura de datos', short: 'ED', plural: 'Estructuras de datos' },
  { id: 'elemento', label: 'Atributo (dato elemental)', short: 'DE', plural: 'Atributos (datos elementales)' },
];
export const dictType = (t: DictEntryType) => DICT_TYPES.find((x) => x.id === t)!;

export type DictEntry = {
  id: string;
  name: string;
  type: DictEntryType;
  /**
   * FD, DEM y ED: contenido, un componente por renglón con la notación de la cátedra:
   *   Nombre · (Opcional) · Repetitivo *(1,n) · [ Excluyente_A / Excluyente_B ]
   * DE: tipo de dato y valores posibles, p. ej. «carácter 1 (A/B/C)».
   */
  composition: string;
  description: string;
  /** FD: pares origen - destino (p. ej. «P1 - a», «D1 - P3»). Se recalcula al actualizar. */
  where: string[];
  /** DEM: código del almacén (Dxx). */
  code?: string;
  /** true si salió de un diagrama; false si el usuario la agregó (o se creó al nombrarla en otra entrada). */
  fromDiagrams: boolean;
};

export type Dictionary = {
  kind: 'dictionary';
  id: string;
  name: string;
  folderId?: string | null;
  entries: DictEntry[];
  updatedAt: number;
  file?: DiskFile;
};

export type Doc = Diagram | Dictionary;
export const isDictionary = (d: Doc): d is Dictionary => d.kind === 'dictionary';

/** Compara nombres sin importar mayúsculas, espacios ni guiones bajos. */
export const normName = (s: string) => s.trim().replace(/[\s_]+/g, ' ').toLowerCase();

export type DictComponent = { names: string[]; optional: boolean; repeat: string | null; raw: string };

/** Lee un renglón del contenido: «(X)», «X *(1,n)», «[ A / B ]» o combinaciones. */
export function parseComponentLine(line: string): DictComponent | null {
  let t = line.trim().replace(/^[=+]\s*/, '').trim();
  if (!t) return null;
  let repeat: string | null = null;
  let optional = false;
  const rep = /\*\s*\(\s*([^,()]*?)\s*,\s*([^,()]*?)\s*\)\s*$/.exec(t);
  if (rep) {
    repeat = `${rep[1] || '0'},${rep[2] || 'n'}`;
    t = t.slice(0, rep.index).trim();
  }
  if (/^\(.*\)$/.test(t)) {
    optional = true;
    t = t.slice(1, -1).trim();
  }
  let names: string[];
  if (/^\[.*\]$/.test(t)) {
    names = t
      .slice(1, -1)
      .split(/[/|]/)
      .map((x) => parseComponentLine(x)?.names[0] ?? '')
      .filter(Boolean);
  } else {
    // Iteración en notación clásica { X } → repetitivo
    if (/^\{.*\}$/.test(t)) {
      t = t.slice(1, -1).trim();
      repeat ??= '1,n';
    }
    if (/^\(.*\)$/.test(t)) {
      optional = true;
      t = t.slice(1, -1).trim();
    }
    names = t ? [t.replace(/^@\s*/, '')] : [];
  }
  if (!names.length) return null;
  if (repeat?.startsWith('0')) optional = true;
  return { names, optional, repeat, raw: line.trim() };
}

export const parseComposition = (text: string): DictComponent[] =>
  text
    .split('\n')
    .map(parseComponentLine)
    .filter((c): c is DictComponent => !!c);

/** Pasa una composición vieja «= a + {b} + (c) + [d|e]» a un componente por renglón. */
export function migrateComposition(text: string): string {
  const t = text.trim();
  if (!t.startsWith('=') && !/\s\+\s/.test(t)) return text;
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of t.replace(/^=\s*/, '')) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (ch === '+' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^\{.*\}$/.test(p)) return `${p.slice(1, -1).trim()} *(1,n)`;
      if (/^\[.*\]$/.test(p)) return `[ ${p.slice(1, -1).split('|').map((x) => x.trim()).join(' / ')} ]`;
      return p.replace(/^@\s*/, '');
    })
    .join('\n');
}

/** Normaliza un diccionario guardado con el formato anterior. */
export function upgradeDictionary(d: Dictionary): Dictionary {
  let changed = false;
  const entries = d.entries.map((e) => {
    if (e.type === 'elemento' || !e.composition) return e;
    const c = migrateComposition(e.composition);
    if (c === e.composition) return e;
    changed = true;
    return { ...e, composition: c };
  });
  return changed ? { ...d, entries } : d;
}

/**
 * Crea las estructuras y atributos que se nombran en el contenido de las entradas y todavía no existen.
 * Lo que se nombra en un FD o una demora nace como ED; lo que se nombra en una ED nace como atributo (DE).
 */
export function addReferencedEntries(entries: DictEntry[]): { entries: DictEntry[]; added: DictEntry[] } {
  const known = new Set(entries.filter((e) => e.type === 'estructura' || e.type === 'elemento').map((e) => normName(e.name)));
  const added: DictEntry[] = [];
  for (const e of entries) {
    if (e.type === 'elemento') continue;
    for (const c of parseComposition(e.composition)) {
      for (const n of c.names) {
        const k = normName(n);
        if (!k || known.has(k)) continue;
        known.add(k);
        added.push({
          id: uid('dd'),
          name: n.trim(),
          type: e.type === 'estructura' ? 'elemento' : 'estructura',
          composition: '',
          description: '',
          where: [],
          fromDiagrams: false,
        });
      }
    }
  }
  return { entries: added.length ? [...entries, ...added] : entries, added };
}

type Found = Omit<DictEntry, 'id' | 'composition' | 'description'>;

/** Recorre los DFD y diagramas de contexto y junta los flujos con nombre (con origen - destino) y las demoras (con su código). */
export function collectDictionary(diagrams: Diagram[]): Found[] {
  const map = new Map<string, Found>();
  const add = (name: string, type: DictEntryType, where: string | null, code?: string) => {
    const key = `${type}:${normName(name)}`;
    if (!name.trim()) return;
    const e = map.get(key) ?? { name: name.trim().replace(/\s+/g, ' '), type, where: [], fromDiagrams: true };
    if (where && !e.where.includes(where)) e.where.push(where);
    if (code && !e.code) e.code = code;
    map.set(key, e);
  };
  for (const d of diagrams) {
    if (d.type !== 'dfd' && d.type !== 'context') continue;
    const byId = new Map(d.nodes.map((n) => [n.id, n]));
    const code = (id: string) => byId.get(id)?.data.number?.trim() || '?';
    for (const n of d.nodes) {
      if (n.data.kind === 'store') add(n.data.label, 'almacen', d.name, n.data.number?.trim());
    }
    for (const e of d.edges) {
      if (!e.data || !['dataFlow', 'stimulusFlow', 'biFlow'].includes(e.data.kind)) continue;
      const label = e.data.label ?? '';
      add(label, 'flujo', `${code(e.source)} - ${code(e.target)}`);
      if (e.data.kind === 'biFlow') add(label, 'flujo', `${code(e.target)} - ${code(e.source)}`);
    }
  }
  return [...map.values()];
}

/** Agrega al diccionario lo nuevo de los diagramas sin pisar lo que el usuario ya escribió. */
export function mergeDictionary(entries: DictEntry[], found: Found[]): { entries: DictEntry[]; added: number } {
  const key = (t: DictEntryType, n: string) => `${t}:${normName(n)}`;
  const foundMap = new Map(found.map((f) => [key(f.type, f.name), f]));
  const seen = new Set<string>();
  const result = entries.map((e) => {
    const k = key(e.type, e.name);
    seen.add(k);
    const f = foundMap.get(k);
    if (!f) return e.fromDiagrams ? { ...e, where: [] } : e;
    return { ...e, fromDiagrams: true, where: f.where, code: f.code ?? e.code };
  });
  let added = 0;
  for (const f of found) {
    if (seen.has(key(f.type, f.name))) continue;
    result.push({ ...f, id: uid('dd'), composition: '', description: '' });
    added++;
  }
  return { entries: result, added };
}

/* ------------------------------------------------------------------ */
/* Revisión de DFD y diagramas de contexto                             */
/* ------------------------------------------------------------------ */

const FLOW_KINDS: EdgeKind[] = ['dataFlow', 'stimulusFlow', 'biFlow'];

/**
 * Problemas de consistencia por nodo:
 * - todo proceso necesita una salida que llegue a una entidad externa conocida
 *   (directa, o pasando por otros procesos y almacenes);
 * - todo almacén tiene que ser leído por alguien (algún flujo tiene que salir de él).
 */
/** Entidades externas y demoras repetidas en el diagrama (mismo identificador o mismo nombre). */
export function duplicateGroups(nodes: DNode[]): Map<string, string> {
  // nodo → id del primero de su grupo (solo para los que están repetidos)
  const res = new Map<string, string>();
  for (const kind of ['external', 'store'] as const) {
    const list = nodes.filter((n) => n.data.kind === kind);
    const parent = new Map(list.map((n) => [n.id, n.id]));
    const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
    const byKey = new Map<string, string>();
    for (const n of list) {
      for (const key of [n.data.number?.trim() ? `#${n.data.number.trim().toLowerCase()}` : null, n.data.label.trim() ? `@${normName(n.data.label)}` : null]) {
        if (!key) continue;
        const other = byKey.get(key);
        if (other) parent.set(find(n.id), find(other));
        else byKey.set(key, n.id);
      }
    }
    const size = new Map<string, number>();
    for (const n of list) size.set(find(n.id), (size.get(find(n.id)) ?? 0) + 1);
    for (const n of list) if ((size.get(find(n.id)) ?? 0) > 1) res.set(n.id, find(n.id));
  }
  return res;
}

/**
 * Problemas de consistencia por nodo:
 * - todo proceso necesita una salida que llegue a una entidad externa conocida
 *   (directa, o pasando por otros procesos y almacenes);
 * - todo almacén tiene que ser leído por alguien (algún flujo tiene que salir de él).
 * Las entidades y demoras duplicadas cuentan como una sola.
 */
export function dfdIssues(type: DiagramType, nodes: DNode[], edges: DEdge[]): Map<string, string> {
  const issues = new Map<string, string>();
  if (type !== 'dfd' && type !== 'context') return issues;
  const dup = duplicateGroups(nodes);
  const canon = (id: string) => dup.get(id) ?? id;
  const kind = new Map(nodes.map((n) => [n.id, n.data.kind]));
  const out = new Map<string, string[]>();
  const inc = new Map<string, number>();
  const link = (a: string, b: string) => {
    a = canon(a);
    b = canon(b);
    out.set(a, [...(out.get(a) ?? []), b]);
    inc.set(b, (inc.get(b) ?? 0) + 1);
  };
  for (const e of edges) {
    if (!e.data || !FLOW_KINDS.includes(e.data.kind) || e.source === e.target) continue;
    link(e.source, e.target);
    if (e.data.kind === 'biFlow') link(e.target, e.source);
  }
  const reachesExternal = (start: string) => {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      for (const nx of out.get(stack.pop()!) ?? []) {
        const k = kind.get(nx);
        if (k === 'external') return true;
        if ((k === 'process' || k === 'store') && !seen.has(nx)) {
          seen.add(nx);
          stack.push(nx);
        }
      }
    }
    return false;
  };
  for (const n of nodes) {
    const c = canon(n.id);
    if (n.data.kind === 'process') {
      if (!out.get(c)?.length) issues.set(n.id, 'Este proceso no tiene flujos de salida. Todo proceso tiene que producir una salida que llegue a una entidad externa.');
      else if (!reachesExternal(c))
        issues.set(n.id, 'Ninguna salida de este proceso llega a una entidad externa (ni directo ni pasando por otros procesos o almacenes).');
    }
    if (n.data.kind === 'store') {
      if (!out.get(c)?.length)
        issues.set(
          n.id,
          inc.get(c) ? 'Nadie usa este almacén: le llegan flujos, pero ningún proceso lee de él.' : 'Este almacén no se usa: no le entra ni le sale ningún flujo.',
        );
    }
  }
  return issues;
}

/**
 * DFD: toda entrada a un proceso pasa antes por una demora, salvo
 * - el flujo estímulo, y
 * - la consulta-respuesta: el proceso le pide algo a la entidad (flujo proceso → entidad)
 *   y la entidad responde (flujo entidad → proceso).
 */
export function dfdFlowIssues(type: DiagramType, nodes: DNode[], edges: DEdge[]): Map<string, string> {
  const res = new Map<string, string>();
  if (type !== 'dfd') return res;
  const dup = duplicateGroups(nodes);
  const canon = (id: string) => dup.get(id) ?? id;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const asks = new Set<string>();
  for (const e of edges) {
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (e.data && FLOW_KINDS.includes(e.data.kind) && s?.data.kind === 'process' && t?.data.kind === 'external') asks.add(`${canon(t.id)}>${s.id}`);
  }
  for (const e of edges) {
    if (!e.data || e.data.kind !== 'dataFlow') continue;
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t || t.data.kind !== 'process' || s.id === t.id) continue;
    const name = e.data.label?.trim() ? `«${e.data.label.trim()}»` : 'Este flujo';
    if (s.data.kind === 'process') res.set(e.id, `${name} va de un proceso a otro: los datos tienen que pasar antes por una demora.`);
    else if (s.data.kind === 'unknown') res.set(e.id, `${name} entra al proceso sin pasar por una demora. Si dispara el proceso, usá un flujo estímulo.`);
    else if (s.data.kind === 'external' && !asks.has(`${canon(s.id)}>${t.id}`))
      res.set(
        e.id,
        `${name} entra al proceso sin pasar por una demora. Si dispara el proceso es un flujo estímulo; si es la respuesta a una consulta, agregá el flujo de consulta del proceso hacia «${s.data.label}».`,
      );
  }
  return res;
}

/** Diagramas guardados antes: los almacenes con el alto viejo por defecto (50) pasan al nuevo (35), sin moverles el centro. */
export function upgradeDiagram(d: Diagram): Diagram {
  if (d.type !== 'dfd' && d.type !== 'context') return d;
  let changed = false;
  const nodes = d.nodes.map((n) => {
    if (n.data.kind !== 'store' || n.height !== 50) return n;
    changed = true;
    return { ...n, height: 35, position: { x: n.position.x, y: n.position.y + 7.5 } };
  });
  return changed ? { ...d, nodes } : d;
}

/* ---------------- Flujos que entran o salen de una demora ---------------- */

const sameContent = (a: string, b: string) => a.trim().replace(/\s+\n/g, '\n') === b.trim().replace(/\s+\n/g, '\n');

/** Para cada demora (por id), los flujos (ids) que entran o salen de ella según su origen - destino. */
export function storeFlowLinks(entries: DictEntry[]): Map<string, string[]> {
  const res = new Map<string, string[]>();
  const flows = entries.filter((e) => e.type === 'flujo');
  for (const d of entries) {
    if (d.type !== 'almacen') continue;
    const code = d.code?.trim().toLowerCase();
    if (!code) continue;
    const ids = flows.filter((f) => f.where.some((w) => w.split(' - ').some((x) => x.trim().toLowerCase() === code))).map((f) => f.id);
    if (ids.length) res.set(d.id, ids);
  }
  return res;
}

/**
 * La estructura que lleva un flujo que entra o sale de una demora es la misma que tiene la demora.
 * - Lo vacío se completa con lo que tenga el otro lado.
 * - Si se editó una entrada (changedId) y el otro lado tenía el valor anterior (before), se actualiza también.
 */
export function syncStoreFlows(entries: DictEntry[], changedId?: string, before?: string): { entries: DictEntry[]; changed: string[] } {
  const links = storeFlowLinks(entries);
  const byId = new Map(entries.map((e) => [e.id, { ...e }]));
  const changed = new Set<string>();
  const set = (id: string, c: string) => {
    const e = byId.get(id)!;
    if (sameContent(e.composition, c)) return;
    e.composition = c;
    changed.add(id);
  };
  // 1) Propagar una edición
  if (changedId && before !== undefined) {
    const src = byId.get(changedId);
    if (src && !sameContent(src.composition, before)) {
      const stores = src.type === 'almacen' ? [src.id] : [...links].filter(([, fs]) => fs.includes(src.id)).map(([d]) => d);
      for (const d of stores) {
        for (const id of [d, ...(links.get(d) ?? [])]) {
          if (id === src.id) continue;
          const e = byId.get(id)!;
          if (!e.composition.trim() || sameContent(e.composition, before)) set(id, src.composition);
        }
      }
    }
  }
  // 2) Completar lo vacío
  for (const [d, fs] of links) {
    const group = [d, ...fs].map((id) => byId.get(id)!);
    const filled = byId.get(d)!.composition.trim() ? byId.get(d)! : group.find((e) => e.composition.trim());
    if (!filled) continue;
    for (const e of group) if (!e.composition.trim()) set(e.id, filled.composition);
  }
  return changed.size ? { entries: entries.map((e) => byId.get(e.id)!), changed: [...changed] } : { entries, changed: [] };
}

/**
 * Una estructura (ED) con un único valor que no es otra entrada ni lleva modalidad
 * es en realidad un dato elemental: pasa a DE con ese valor como tipo/valores.
 */
export function singleValueToElement(entries: DictEntry[], id: string): { entries: DictEntry[]; converted: boolean } {
  const e = entries.find((x) => x.id === id);
  if (!e || e.type !== 'estructura') return { entries, converted: false };
  const lines = e.composition.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length !== 1) return { entries, converted: false };
  const line = lines[0];
  if (/\*\s*\(|^\[|^\(.*\)$|^\{/.test(line)) return { entries, converted: false };
  if (entries.some((x) => x.id !== id && (x.type === 'estructura' || x.type === 'elemento') && normName(x.name) === normName(line)))
    return { entries, converted: false };
  return { entries: entries.map((x) => (x.id === id ? { ...x, type: 'elemento' as const, composition: line } : x)), converted: true };
}

/* ------------------------------------------------------------------ */
/* Diagrama de contexto ↔ DFD                                          */
/* ------------------------------------------------------------------ */

const isTerminator = (k: NodeKind) => k === 'external' || k === 'unknown';
const termKey = (n: DNode) => (n.data.kind === 'unknown' ? '?' : normName(n.data.label));

export type ContextFlow = { edgeId?: string; entity: string; entityLabel: string; dir: 'in' | 'out'; label: string };

/** Flujos entre una entidad externa (o «?») y el sistema, con su sentido visto desde el sistema. */
export function terminatorFlows(nodes: DNode[], edges: DEdge[]): ContextFlow[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: ContextFlow[] = [];
  for (const e of edges) {
    if (!e.data || !['dataFlow', 'stimulusFlow', 'biFlow'].includes(e.data.kind)) continue;
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t) continue;
    const label = e.data.label?.trim() ?? '';
    const push = (term: DNode, dir: 'in' | 'out') => out.push({ edgeId: e.id, entity: termKey(term), entityLabel: term.data.kind === 'unknown' ? '?' : term.data.label, dir, label });
    if (isTerminator(s.data.kind) && !isTerminator(t.data.kind)) {
      push(s, 'in');
      if (e.data.kind === 'biFlow') push(s, 'out');
    } else if (isTerminator(t.data.kind) && !isTerminator(s.data.kind)) {
      push(t, 'out');
      if (e.data.kind === 'biFlow') push(t, 'in');
    }
  }
  return out;
}

const flowKey = (f: ContextFlow) => `${f.dir}|${f.entity}|${normName(f.label)}`;

/** Flujos del diagrama de contexto que no aparecen en ninguno de los DFD dados. */
export function contextFlowsMissing(context: { nodes: DNode[]; edges: DEdge[] }, dfds: { nodes: DNode[]; edges: DEdge[] }[]): ContextFlow[] {
  const have = new Set(dfds.flatMap((d) => terminatorFlows(d.nodes, d.edges).map(flowKey)));
  return terminatorFlows(context.nodes, context.edges).filter((f) => f.label && !have.has(flowKey(f)));
}

/** Ubica nodos alrededor de un centro, en elipse. */
function ring(count: number, i: number, cx: number, cy: number, rx: number, ry: number) {
  const a = -Math.PI / 2 + (i / Math.max(1, count)) * Math.PI * 2;
  return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
}

/** Arma un diagrama de contexto (nivel 0) a partir de un DFD: el sistema, sus entidades externas y los flujos con ellas. */
export function contextFromDfd(dfd: Diagram, systemName: string): { nodes: DNode[]; edges: DEdge[] } {
  const terms = dfd.nodes.filter((n) => isTerminator(n.data.kind));
  const cx = 420;
  const cy = 300;
  const sys = makeNode('process', { x: cx - 85, y: cy - 85 }, { label: systemName || 'Sistema', number: '0' });
  sys.width = 170;
  sys.height = 170;
  const idMap = new Map<string, string>();
  const nodes: DNode[] = [sys];
  terms.forEach((t, i) => {
    const size = NODE_KINDS[t.data.kind].size!;
    const p = ring(terms.length, i, cx, cy, 400, 260);
    const n = makeNode(t.data.kind, { x: Math.round(p.x - size.width / 2), y: Math.round(p.y - size.height / 2) }, { label: t.data.label, number: t.data.number });
    idMap.set(t.id, n.id);
    nodes.push(n);
  });
  const seen = new Set<string>();
  const edges: DEdge[] = [];
  const byId = new Map(dfd.nodes.map((n) => [n.id, n]));
  for (const e of dfd.edges) {
    if (!e.data || !['dataFlow', 'stimulusFlow', 'biFlow'].includes(e.data.kind)) continue;
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t) continue;
    let src: string | null = null;
    let tgt: string | null = null;
    if (isTerminator(s.data.kind) && !isTerminator(t.data.kind)) [src, tgt] = [idMap.get(s.id)!, sys.id];
    else if (isTerminator(t.data.kind) && !isTerminator(s.data.kind)) [src, tgt] = [sys.id, idMap.get(t.id)!];
    if (!src || !tgt) continue;
    const key = `${src}|${tgt}|${e.data.kind}|${normName(e.data.label ?? '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push(makeEdge('context', e.data.kind, src, tgt, { label: e.data.label ?? '' }));
  }
  return { nodes, edges };
}

/** Las entidades externas (y «?») de un diagrama de contexto, para empezar un DFD. */
export function externalsFromContext(ctx: Diagram): DNode[] {
  const terms = ctx.nodes.filter((n) => isTerminator(n.data.kind));
  return terms.map((t, i) => {
    const size = NODE_KINDS[t.data.kind].size!;
    const p = ring(terms.length, i, 420, 300, 420, 280);
    return makeNode(t.data.kind, { x: Math.round(p.x - size.width / 2), y: Math.round(p.y - size.height / 2) }, { label: t.data.label, number: t.data.number });
  });
}
