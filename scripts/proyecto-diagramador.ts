/**
 * Arma la carpeta de ejemplo «Diagramador»: todos los diagramas de la propia aplicación.
 * Se ejecuta en el navegador (servidor de Vite) y devuelve el contenido del archivo
 * «Diagramador.carpeta.json», que se abre en la app con «Abrir archivo…».
 */
import {
  addReferencedEntries,
  collectDictionary,
  contextFromDfd,
  makeEdge,
  makeNode,
  mergeDictionary,
  syncStoreFlows,
  type DEdge,
  type DNode,
  type Diagram,
  type DiagramType,
  type Dictionary,
  type EdgeData,
  type EdgeKind,
  type NodeData,
  type NodeKind,
  type Notation,
} from '../src/model';
import { folderToJson } from '../src/disk';

type NodeSpec = [key: string, kind: NodeKind, x: number, y: number, data?: Partial<NodeData>, size?: [number, number]];
type EdgeSpec = [from: string, to: string, kind: EdgeKind, data?: Partial<EdgeData>];

let seq = 0;
const id = () => `d_diagramador_${++seq}`;

function build(name: string, type: DiagramType, notation: Notation, ns: NodeSpec[], es: EdgeSpec[]): Diagram {
  const ids: Record<string, string> = {};
  const nodes: DNode[] = ns.map(([key, kind, x, y, data, size]) => {
    const n = makeNode(kind, { x, y }, data);
    if (size) {
      n.width = size[0];
      n.height = size[1];
    }
    ids[key] = n.id;
    return n;
  });
  const edges: DEdge[] = es.map(([a, b, kind, data]) => {
    if (!ids[a] || !ids[b]) throw new Error(`Falta nodo ${a} o ${b}`);
    return makeEdge(type, kind, ids[a], ids[b], data);
  });
  return { id: id(), name, type, notation, nodes, edges, updatedAt: Date.now() };
}

/* ------------------------------------------------------------------ */
/* DFD nivel 1                                                         */
/* ------------------------------------------------------------------ */

const dfd = build(
  'DFD nivel 1 – Diagramador',
  'dfd',
  'yourdon',
  [
    ['usr', 'external', 0, 350, { label: 'Usuario', number: 'a' }],
    ['p1', 'process', 330, 0, { label: 'Editar diagrama', number: 'P1' }],
    ['p2', 'process', 330, 230, { label: 'Revisar consistencia', number: 'P2' }],
    ['p4', 'process', 330, 460, { label: 'Exportar', number: 'P4' }],
    ['p3', 'process', 330, 690, { label: 'Gestionar diccionario de datos', number: 'P3' }, [140, 140]],
    ['d1', 'store', 680, 200, { label: 'Diagramas', number: 'D1' }],
    ['d2', 'store', 680, 600, { label: 'Diccionarios', number: 'D2' }],
    ['p5', 'process', 1000, 370, { label: 'Guardar y abrir en la PC', number: 'P5' }],
    ['fs', 'external', 1300, 400, { label: 'Sistema de archivos de la PC', number: 'b' }, [160, 70]],
  ],
  [
    ['usr', 'p1', 'stimulusFlow', { label: 'acción de edición' }],
    ['p1', 'd1', 'dataFlow', { label: 'diagrama' }],
    ['d1', 'p1', 'dataFlow', { label: 'diagrama' }],
    ['p1', 'usr', 'dataFlow', { label: 'vista del diagrama' }],
    ['d1', 'p2', 'dataFlow', { label: 'diagrama' }],
    ['p2', 'usr', 'dataFlow', { label: 'avisos de revisión' }],
    ['usr', 'p3', 'dataFlow', { label: 'definición de datos' }],
    ['d1', 'p3', 'dataFlow', { label: 'diagrama' }],
    ['p3', 'd2', 'dataFlow', { label: 'diccionario' }],
    ['p3', 'usr', 'dataFlow', { label: 'reporte del diccionario' }],
    ['usr', 'p4', 'stimulusFlow', { label: 'pedido de exportación' }],
    ['d1', 'p4', 'dataFlow', { label: 'diagrama' }],
    ['d2', 'p4', 'dataFlow', { label: 'diccionario' }],
    ['p4', 'usr', 'dataFlow', { label: 'archivo exportado' }],
    ['d1', 'p5', 'dataFlow', { label: 'diagrama' }],
    ['d2', 'p5', 'dataFlow', { label: 'diccionario' }],
    ['p5', 'fs', 'dataFlow', { label: 'archivo de proyecto' }],
    ['fs', 'p5', 'dataFlow', { label: 'archivo abierto' }],
    ['p5', 'd1', 'dataFlow', { label: 'diagrama' }],
  ],
);

/* ------------------------------------------------------------------ */
/* Diagrama de contexto (nivel 0), armado desde el DFD                 */
/* ------------------------------------------------------------------ */

const ctxParts = contextFromDfd(dfd, 'Diagramador');
const context: Diagram = { id: id(), name: 'Diagrama de contexto – Diagramador', type: 'context', notation: 'yourdon', ...ctxParts, updatedAt: Date.now() };
// Entidades a izquierda y derecha del sistema
for (const n of context.nodes) {
  if (n.data.label === 'Usuario') n.position = { x: -120, y: 265 };
  if (n.data.label === 'Sistema de archivos de la PC') {
    n.position = { x: 840, y: 265 };
    n.width = 160;
  }
  if (n.data.kind === 'process') n.position = { x: 340, y: 215 };
}

/* ------------------------------------------------------------------ */
/* Casos de uso                                                        */
/* ------------------------------------------------------------------ */

const useCases = build(
  'Casos de uso – Diagramador',
  'usecase',
  'uml',
  [
    ['lim', 'boundary', 200, 0, { label: 'Diagramador' }, [620, 820]],
    ['usr', 'actor', 40, 330, { label: 'Usuario' }],
    ['fs', 'actor', 900, 600, { label: 'Sistema de archivos' }, [60, 110]],
    ['crear', 'usecase', 260, 50, { label: 'Crear diagrama' }, [190, 64]],
    ['armar', 'usecase', 560, 50, { label: 'Armar contexto desde el DFD' }, [210, 64]],
    ['editar', 'usecase', 260, 150, { label: 'Editar diagrama' }, [190, 64]],
    ['conectar', 'usecase', 560, 150, { label: 'Conectar elementos' }, [190, 64]],
    ['revisar', 'usecase', 260, 260, { label: 'Revisar consistencia' }, [190, 64]],
    ['dicc', 'usecase', 260, 370, { label: 'Completar diccionario de datos' }, [210, 64]],
    ['gen', 'usecase', 560, 370, { label: 'Generar entradas desde el DFD' }, [210, 64]],
    ['png', 'usecase', 260, 480, { label: 'Exportar imagen' }, [190, 64]],
    ['txt', 'usecase', 560, 480, { label: 'Exportar diccionario' }, [190, 64]],
    ['guardar', 'usecase', 260, 600, { label: 'Guardar carpeta en la PC' }, [210, 64]],
    ['abrir', 'usecase', 560, 600, { label: 'Abrir carpeta de la PC' }, [200, 64]],
    ['org', 'usecase', 260, 710, { label: 'Organizar en carpetas' }, [190, 64]],
  ],
  [
    ['usr', 'crear', 'ucAssociation'],
    ['usr', 'editar', 'ucAssociation'],
    ['usr', 'revisar', 'ucAssociation'],
    ['usr', 'dicc', 'ucAssociation'],
    ['usr', 'png', 'ucAssociation'],
    ['usr', 'guardar', 'ucAssociation'],
    ['usr', 'org', 'ucAssociation'],
    ['armar', 'crear', 'extend'],
    ['editar', 'conectar', 'include'],
    ['dicc', 'gen', 'include'],
    ['txt', 'dicc', 'extend'],
    ['abrir', 'guardar', 'extend'],
    ['guardar', 'fs', 'ucAssociation'],
    ['abrir', 'fs', 'ucAssociation'],
  ],
);

/* ------------------------------------------------------------------ */
/* Clases UML                                                          */
/* ------------------------------------------------------------------ */

const classes = build(
  'Clases UML – Diagramador',
  'class',
  'uml',
  [
    ['carpeta', 'class', 0, 0, { label: 'Carpeta', attributes: '- id: String\n- nombre: String\n- carpetaPC: String [0..1]', methods: '+ vincularConPC(): void\n+ exportar(): Archivo' }],
    ['doc', 'class', 330, 0, { label: 'Documento', abstract: true, attributes: '# id: String\n# nombre: String\n# actualizado: Date', methods: '+ guardar(): void' }],
    ['diag', 'class', 160, 260, { label: 'Diagrama', attributes: '- tipo: TipoDiagrama\n- notacion: Notacion', methods: '+ agregarElemento(e: Elemento): void\n+ conectar(o: Elemento, d: Elemento): Relacion\n+ revisar(): Aviso[*]' }],
    ['dic', 'class', 560, 260, { label: 'Diccionario', attributes: '', methods: '+ actualizarDesdeDFD(): int\n+ exportarTXT(): String' }],
    ['elem', 'class', 0, 560, { label: 'Elemento', attributes: '- id: String\n- tipo: String\n- etiqueta: String\n- identificador: String [0..1]\n- posicion: Punto', methods: '+ mover(p: Punto): void' }],
    ['rel', 'class', 330, 560, { label: 'Relacion', attributes: '- id: String\n- tipo: String\n- nombre: String [0..1]\n- curva: Punto [0..1]', methods: '+ reconectar(e: Elemento): void' }],
    ['ent', 'class', 700, 560, { label: 'EntradaDiccionario', attributes: '- nombre: String\n- tipo: TipoEntrada\n- contenido: String\n- descripcion: String [0..1]', methods: '+ faltantes(): String[*]' }],
    ['tdiag', 'enum', -260, 290, { label: 'TipoDiagrama', attributes: 'CONTEXTO\nDFD\nCASOS_DE_USO\nCLASES\nDER' }],
    ['tent', 'enum', 1100, 590, { label: 'TipoEntrada', attributes: 'FD\nDEM\nED\nDE' }],
    ['revisable', 'interface', 700, 0, { label: 'Revisable', methods: '+ revisar(): Aviso[*]' }],
  ],
  [
    ['carpeta', 'doc', 'aggregation', { sourceLabel: '0..1', targetLabel: '0..*', label: 'contiene' }],
    ['diag', 'doc', 'generalization'],
    ['dic', 'doc', 'generalization'],
    ['diag', 'elem', 'composition', { sourceLabel: '1', targetLabel: '0..*' }],
    ['diag', 'rel', 'composition', { sourceLabel: '1', targetLabel: '0..*' }],
    ['rel', 'elem', 'directedAssociation', { label: 'origen / destino', targetLabel: '2' }],
    ['dic', 'ent', 'composition', { sourceLabel: '1', targetLabel: '0..*' }],
    ['diag', 'tdiag', 'dependency'],
    ['ent', 'tent', 'dependency'],
    ['diag', 'revisable', 'realization'],
    ['dic', 'revisable', 'realization'],
  ],
);

/* ------------------------------------------------------------------ */
/* DER                                                                 */
/* ------------------------------------------------------------------ */

const derCrow = build(
  'DER (pata de gallo) – Diagramador',
  'er',
  'crowsfoot',
  [
    ['car', 'table', 0, 0, { label: 'CARPETA', attributes: 'PK id_carpeta: varchar(20)\nnombre: varchar(80)\ncarpeta_pc: varchar(255)' }],
    ['dia', 'table', 340, 0, { label: 'DIAGRAMA', attributes: 'PK id_diagrama: varchar(20)\nFK id_carpeta: varchar(20)\nnombre: varchar(80)\ntipo: varchar(10)\nnotacion: varchar(12)\nactualizado: datetime' }],
    ['ele', 'table', 700, 0, { label: 'ELEMENTO', attributes: 'PK id_elemento: varchar(20)\nFK id_diagrama: varchar(20)\ntipo: varchar(20)\netiqueta: varchar(120)\nidentificador: varchar(10)\nx: int\ny: int' }],
    ['rel', 'table', 700, 300, { label: 'RELACION', attributes: 'PK id_relacion: varchar(20)\nFK id_diagrama: varchar(20)\nFK id_origen: varchar(20)\nFK id_destino: varchar(20)\ntipo: varchar(20)\nnombre: varchar(120)' }],
    ['dic', 'table', 0, 300, { label: 'DICCIONARIO', attributes: 'PK id_diccionario: varchar(20)\nFK id_carpeta: varchar(20)\nnombre: varchar(80)' }],
    ['ent', 'table', 340, 330, { label: 'ENTRADA', attributes: 'PK id_entrada: varchar(20)\nFK id_diccionario: varchar(20)\nnombre: varchar(120)\ntipo: char(3)\ncontenido: text\ndescripcion: text' }],
  ],
  [
    ['car', 'dia', 'crowRel', { sourceCard: 'zeroOrOne', targetCard: 'zeroOrMany', label: 'contiene' }],
    ['dia', 'ele', 'crowRel', { sourceCard: 'one', targetCard: 'zeroOrMany', identifying: true, label: 'tiene' }],
    ['dia', 'rel', 'crowRel', { sourceCard: 'one', targetCard: 'zeroOrMany', identifying: true, label: 'tiene' }],
    ['ele', 'rel', 'crowRel', { sourceCard: 'one', targetCard: 'zeroOrMany', label: 'origen / destino' }],
    ['car', 'dic', 'crowRel', { sourceCard: 'zeroOrOne', targetCard: 'zeroOrMany', label: 'contiene' }],
    ['dic', 'ent', 'crowRel', { sourceCard: 'one', targetCard: 'zeroOrMany', identifying: true, label: 'tiene' }],
  ],
);

const derChen = build(
  'DER (Chen) – Diagramador',
  'er',
  'chen',
  [
    ['car', 'entity', 0, 200, { label: 'CARPETA' }],
    ['dia', 'entity', 420, 200, { label: 'DIAGRAMA' }],
    ['ele', 'weakEntity', 840, 200, { label: 'ELEMENTO' }],
    ['dic', 'entity', 0, 520, { label: 'DICCIONARIO' }],
    ['ent', 'weakEntity', 420, 520, { label: 'ENTRADA' }],
    ['cont', 'relationship', 210, 190, { label: 'contiene' }],
    ['tiene', 'identifyingRelationship', 640, 190, { label: 'tiene' }, [130, 76]],
    ['agrupa', 'relationship', 0, 360, { label: 'agrupa' }],
    ['define', 'identifyingRelationship', 210, 510, { label: 'define' }, [130, 76]],
    ['conecta', 'relationship', 840, 360, { label: 'se conecta con' }, [150, 76]],
    ['a_car', 'attribute', -40, 80, { label: 'id_carpeta', variant: 'key' }],
    ['a_carn', 'attribute', 120, 60, { label: 'nombre' }],
    ['a_dia', 'attribute', 340, 70, { label: 'id_diagrama', variant: 'key' }],
    ['a_tipo', 'attribute', 500, 70, { label: 'tipo' }],
    ['a_not', 'attribute', 600, 300, { label: 'notación' }],
    ['a_ele', 'attribute', 820, 70, { label: 'id_elemento', variant: 'partialKey' }],
    ['a_etq', 'attribute', 980, 90, { label: 'etiqueta' }],
    ['a_ent', 'attribute', 360, 660, { label: 'nombre', variant: 'partialKey' }],
    ['a_tent', 'attribute', 540, 660, { label: 'tipo' }],
    ['a_cont', 'attribute', 620, 560, { label: 'contenido' }],
    ['a_falt', 'attribute', 620, 450, { label: 'datos faltantes', variant: 'derived' }],
  ],
  [
    ['car', 'cont', 'erLine', { sourceLabel: '1' }],
    ['cont', 'dia', 'erLine', { targetLabel: 'N', total: true }],
    ['dia', 'tiene', 'erLine', { sourceLabel: '1' }],
    ['tiene', 'ele', 'erLine', { targetLabel: 'N', total: true }],
    ['car', 'agrupa', 'erLine', { sourceLabel: '1' }],
    ['agrupa', 'dic', 'erLine', { targetLabel: 'N', total: true }],
    ['dic', 'define', 'erLine', { sourceLabel: '1' }],
    ['define', 'ent', 'erLine', { targetLabel: 'N', total: true }],
    ['ele', 'conecta', 'erLine', { sourceLabel: 'M' }],
    ['conecta', 'ele', 'erLine', { targetLabel: 'N' }],
    ['car', 'a_car', 'erLine'],
    ['car', 'a_carn', 'erLine'],
    ['dia', 'a_dia', 'erLine'],
    ['dia', 'a_tipo', 'erLine'],
    ['dia', 'a_not', 'erLine'],
    ['ele', 'a_ele', 'erLine'],
    ['ele', 'a_etq', 'erLine'],
    ['ent', 'a_ent', 'erLine'],
    ['ent', 'a_tent', 'erLine'],
    ['ent', 'a_cont', 'erLine'],
    ['ent', 'a_falt', 'erLine'],
  ],
);

/* ------------------------------------------------------------------ */
/* Diccionario de datos                                                */
/* ------------------------------------------------------------------ */

const content: Record<string, string> = {
  // Flujos y demoras
  'acción de edición': 'Acción_Edición',
  'vista del diagrama': 'Diagrama',
  diagrama: 'Diagrama',
  Diagramas: 'Diagrama',
  'avisos de revisión': 'Aviso *(0,n)',
  'definición de datos': 'Entrada_Diccionario',
  diccionario: 'Diccionario',
  Diccionarios: 'Diccionario',
  'reporte del diccionario': 'Diccionario',
  'pedido de exportación': 'Pedido_Exportación',
  'archivo exportado': 'Archivo_Exportado',
  'archivo de proyecto': 'Archivo_Proyecto',
  'archivo abierto': 'Archivo_Proyecto',
};

const extra: [string, 'estructura' | 'elemento', string, string][] = [
  ['Acción_Edición', 'estructura', 'Tipo_Acción\nId_Elemento\n(Texto_Ingresado)\n(Posición)', 'Lo que el usuario hace sobre el lienzo.'],
  ['Diagrama', 'estructura', 'Id_Diagrama\nNombre_Diagrama\nTipo_Diagrama\nNotación\nElemento *(0,n)\nRelación *(0,n)', ''],
  ['Elemento', 'estructura', 'Id_Elemento\nTipo_Elemento\nEtiqueta\n(Identificador)\nPosición\n(Tamaño)', ''],
  ['Relación', 'estructura', 'Id_Relación\nTipo_Relación\nId_Origen\nId_Destino\n(Nombre_Flujo)\n(Punto_Curva)', ''],
  ['Posición', 'estructura', 'Coordenada_X\nCoordenada_Y', ''],
  ['Tamaño', 'estructura', 'Ancho\nAlto', ''],
  ['Punto_Curva', 'estructura', 'Coordenada_X\nCoordenada_Y', ''],
  ['Aviso', 'estructura', 'Id_Elemento\nMensaje_Aviso', 'Un problema de consistencia encontrado al revisar.'],
  ['Diccionario', 'estructura', 'Id_Diccionario\nNombre_Diccionario\nEntrada_Diccionario *(0,n)', ''],
  ['Entrada_Diccionario', 'estructura', 'Nombre_Entrada\nTipo_Entrada\n(Origen_Destino) *(0,n)\n(Código_Demora)\n(Contenido)\n(Descripción)', ''],
  ['Pedido_Exportación', 'estructura', 'Formato_Exportación\n[ Id_Diagrama / Id_Diccionario ]', ''],
  ['Archivo_Exportado', 'estructura', 'Nombre_Archivo\nFormato_Exportación\nContenido_Archivo', ''],
  ['Archivo_Proyecto', 'estructura', 'Nombre_Archivo\nFormato_Archivo\n[ Diagrama / Diccionario ]', 'Un .json por diagrama o diccionario dentro de la carpeta de la PC.'],
  ['Tipo_Acción', 'elemento', 'carácter 12 (AGREGAR/MOVER/CONECTAR/EDITAR/BORRAR)', ''],
  ['Id_Elemento', 'elemento', 'alfanumérico 20', ''],
  ['Texto_Ingresado', 'elemento', 'carácter 200', ''],
  ['Id_Diagrama', 'elemento', 'alfanumérico 20', ''],
  ['Nombre_Diagrama', 'elemento', 'carácter 80', ''],
  ['Tipo_Diagrama', 'elemento', 'carácter 8 (CONTEXTO/DFD/CU/CLASES/DER)', ''],
  ['Notación', 'elemento', 'carácter 12 (Yourdon/Gane-Sarson/UML/Chen/Pata de gallo)', ''],
  ['Tipo_Elemento', 'elemento', 'carácter 20 (proceso, entidad externa, almacén, clase, actor…)', ''],
  ['Etiqueta', 'elemento', 'carácter 120', ''],
  ['Identificador', 'elemento', 'alfanumérico 6 (P1, D1, a…)', ''],
  ['Coordenada_X', 'elemento', 'numérico 6 (puede ser negativo)', ''],
  ['Coordenada_Y', 'elemento', 'numérico 6 (puede ser negativo)', ''],
  ['Ancho', 'elemento', 'numérico 4 (mayor a 0)', ''],
  ['Alto', 'elemento', 'numérico 4 (mayor a 0)', ''],
  ['Id_Relación', 'elemento', 'alfanumérico 20', ''],
  ['Tipo_Relación', 'elemento', 'carácter 20 (flujo de datos, flujo estímulo, asociación…)', ''],
  ['Id_Origen', 'elemento', 'alfanumérico 20', ''],
  ['Id_Destino', 'elemento', 'alfanumérico 20', ''],
  ['Nombre_Flujo', 'elemento', 'carácter 120', ''],
  ['Mensaje_Aviso', 'elemento', 'carácter 250', ''],
  ['Id_Diccionario', 'elemento', 'alfanumérico 20', ''],
  ['Nombre_Diccionario', 'elemento', 'carácter 80', ''],
  ['Nombre_Entrada', 'elemento', 'carácter 120', ''],
  ['Tipo_Entrada', 'elemento', 'carácter 3 (FD/DEM/ED/DE)', ''],
  ['Origen_Destino', 'elemento', 'carácter 15 (p. ej. P1 - a)', ''],
  ['Código_Demora', 'elemento', 'alfanumérico 4 (D1, D2…)', ''],
  ['Contenido', 'elemento', 'carácter 2000', ''],
  ['Descripción', 'elemento', 'carácter 500', ''],
  ['Formato_Exportación', 'elemento', 'carácter 4 (PNG/SVG/TXT/CSV)', ''],
  ['Nombre_Archivo', 'elemento', 'carácter 120', ''],
  ['Contenido_Archivo', 'elemento', 'binario (imagen o texto)', ''],
  ['Formato_Archivo', 'elemento', 'carácter 15 (diagramador/v1)', ''],
];

const found = collectDictionary([context, dfd]);
let { entries } = mergeDictionary([], found);
for (const e of entries) e.composition = content[e.name] ?? '';
entries.push(...extra.map(([name, type, composition, description], i) => ({ id: `dd_x${i}`, name, type, composition, description, where: [], fromDiagrams: false })));
entries = syncStoreFlows(entries).entries;
entries = addReferencedEntries(entries).entries;
const dictionary: Dictionary = { kind: 'dictionary', id: id(), name: 'Diccionario de datos – Diagramador', entries, updatedAt: Date.now() };

export const pending = entries.filter((e) => !e.composition.trim() || (e.type === 'almacen' && !e.code)).map((e) => `${e.name} (${e.type})`);
export const folderJson = folderToJson('Diagramador', [context, dfd, useCases, classes, derChen, derCrow, dictionary]);
