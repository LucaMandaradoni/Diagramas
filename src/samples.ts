import { makeEdge, makeNode, type Diagram, type DiagramType, type DEdge, type DNode, type EdgeData, type EdgeKind, type NodeData, type NodeKind, type Notation } from './model';

type NodeSpec = [key: string, kind: NodeKind, x: number, y: number, data?: Partial<NodeData>, size?: [number, number]];
type EdgeSpec = [from: string, to: string, kind: EdgeKind, data?: Partial<EdgeData>];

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
  const edges: DEdge[] = es.map(([a, b, kind, data]) => makeEdge(type, kind, ids[a], ids[b], data));
  return { id: `d_${Math.random().toString(36).slice(2, 10)}`, name, type, notation, nodes, edges, updatedAt: Date.now() };
}

export function sampleDiagrams(): Diagram[] {
  return [
    build(
      'Ejemplo: clases de una tienda',
      'class',
      'uml',
      [
        ['persona', 'class', 40, 20, { label: 'Persona', abstract: true, attributes: '# nombre: String\n# email: String', methods: '+ getNombre(): String' }],
        ['cliente', 'class', 0, 230, { label: 'Cliente', attributes: '- nroCliente: int', methods: '+ realizarPedido(): Pedido' }],
        ['pedido', 'class', 330, 220, { label: 'Pedido', attributes: '- numero: int\n- fecha: Date\n- estado: EstadoPedido', methods: '+ total(): double\n+ confirmar(): void' }],
        ['linea', 'class', 680, 230, { label: 'LineaPedido', attributes: '- cantidad: int\n- precioUnitario: double', methods: '+ subtotal(): double' }],
        ['producto', 'class', 680, 460, { label: 'Producto', attributes: '- codigo: String\n- precio: double\n- static contador: int', methods: '' }],
        ['estado', 'enum', 380, 470, { label: 'EstadoPedido', attributes: 'PENDIENTE\nCONFIRMADO\nENVIADO' }],
        ['pagable', 'interface', 360, 10, { label: 'Pagable', methods: '+ pagar(monto: double): boolean' }],
        ['nota', 'note', 700, 40, { label: 'Un pedido tiene al menos una línea.' }, [180, 60]],
      ],
      [
        ['cliente', 'persona', 'generalization'],
        ['cliente', 'pedido', 'association', { label: 'realiza', sourceLabel: '1', targetLabel: '0..*' }],
        ['pedido', 'linea', 'composition', { sourceLabel: '1', targetLabel: '1..*' }],
        ['linea', 'producto', 'directedAssociation', { targetLabel: '1' }],
        ['pedido', 'estado', 'dependency'],
        ['pedido', 'pagable', 'realization'],
        ['nota', 'linea', 'noteAnchor'],
      ],
    ),
    build(
      'Ejemplo: casos de uso de un cajero',
      'usecase',
      'uml',
      [
        ['sis', 'boundary', 200, 0, { label: 'Cajero automático' }, [380, 440]],
        ['cliente', 'actor', 40, 150, { label: 'Cliente' }],
        ['banco', 'actor', 680, 150, { label: 'Sistema bancario' }],
        ['retirar', 'usecase', 300, 60, { label: 'Retirar efectivo' }],
        ['consultar', 'usecase', 300, 190, { label: 'Consultar saldo' }],
        ['auth', 'usecase', 330, 330, { label: 'Autenticar' }, [140, 60]],
        ['recibo', 'usecase', 430, 140, { label: 'Imprimir recibo' }, [130, 56]],
      ],
      [
        ['cliente', 'retirar', 'ucAssociation'],
        ['cliente', 'consultar', 'ucAssociation'],
        ['retirar', 'banco', 'ucAssociation'],
        ['retirar', 'auth', 'include', { label: '«include»' }],
        ['consultar', 'auth', 'include', { label: '«include»' }],
        ['recibo', 'retirar', 'extend', { label: '«extend»' }],
      ],
    ),
    build(
      'Ejemplo: contexto de un sistema de ventas',
      'context',
      'yourdon',
      [
        ['sis', 'process', 300, 160, { label: 'Sistema de ventas', number: '0' }, [170, 170]],
        ['cli', 'external', 0, 40, { label: 'Cliente', number: 'a' }],
        ['prov', 'external', 640, 40, { label: 'Proveedor', number: 'b' }],
        ['ger', 'external', 320, 440, { label: 'Gerencia', number: 'c' }],
      ],
      [
        ['cli', 'sis', 'dataFlow', { label: 'pedido' }],
        ['sis', 'cli', 'dataFlow', { label: 'factura' }],
        ['sis', 'prov', 'dataFlow', { label: 'orden de compra' }],
        ['prov', 'sis', 'dataFlow', { label: 'remito' }],
        ['sis', 'ger', 'dataFlow', { label: 'reporte de ventas' }],
      ],
    ),
    build(
      'Ejemplo: DFD nivel 1 de ventas',
      'dfd',
      'yourdon',
      [
        ['cli', 'external', 0, 160, { label: 'Cliente', number: 'a' }],
        ['p1', 'process', 260, 20, { label: 'Registrar pedido', number: 'P1' }],
        ['p2', 'process', 520, 220, { label: 'Facturar', number: 'P2' }],
        ['d1', 'store', 240, 300, { label: 'Pedidos', number: 'D1' }],
        ['d2', 'store', 560, 30, { label: 'Productos', number: 'D2' }],
        ['unk', 'unknown', 820, 27],
        ['p3', 'process', 820, 230, { label: 'Reponer stock', number: 'P3' }],
        ['prov', 'external', 1080, 260, { label: 'Proveedor', number: 'b' }],
        ['ger', 'external', 520, 480, { label: 'Gerencia', number: 'c' }],
      ],
      [
        ['cli', 'p1', 'dataFlow', { label: 'pedido' }],
        ['p1', 'd1', 'dataFlow', { label: 'pedido válido' }],
        ['d2', 'p1', 'dataFlow', { label: 'lista de precios' }],
        ['d1', 'p2', 'dataFlow', { label: 'pedido válido' }],
        ['p2', 'cli', 'dataFlow', { label: 'factura' }],
        ['unk', 'd2', 'dataFlow', { label: 'lista de precios' }],
        ['d2', 'p3', 'dataFlow', { label: 'lista de precios' }],
        ['p3', 'prov', 'dataFlow', { label: 'orden de compra' }],
        ['prov', 'p3', 'dataFlow', { label: 'remito' }],
        ['p2', 'ger', 'dataFlow', { label: 'reporte de ventas' }],
      ],
    ),
    build(
      'Ejemplo: DER (Chen)',
      'er',
      'chen',
      [
        ['emp', 'entity', 0, 160, { label: 'EMPLEADO' }],
        ['dep', 'entity', 460, 160, { label: 'DEPARTAMENTO' }],
        ['tra', 'relationship', 230, 150, { label: 'trabaja en' }],
        ['leg', 'attribute', -60, 40, { label: 'legajo', variant: 'key' }],
        ['nom', 'attribute', 80, 30, { label: 'nombre' }],
        ['tel', 'attribute', -60, 290, { label: 'teléfonos', variant: 'multivalued' }],
        ['edad', 'attribute', 90, 300, { label: 'edad', variant: 'derived' }],
        ['cod', 'attribute', 560, 40, { label: 'código', variant: 'key' }],
        ['fam', 'weakEntity', 0, 460, { label: 'FAMILIAR' }],
        ['tiene', 'identifyingRelationship', 0, 340, { label: 'tiene' }, [130, 76]],
      ],
      [
        ['emp', 'tra', 'erLine', { sourceLabel: 'N' }],
        ['tra', 'dep', 'erLine', { targetLabel: '1', total: true }],
        ['leg', 'emp', 'erLine'],
        ['nom', 'emp', 'erLine'],
        ['tel', 'emp', 'erLine'],
        ['edad', 'emp', 'erLine'],
        ['cod', 'dep', 'erLine'],
        ['emp', 'tiene', 'erLine', { sourceLabel: '1' }],
        ['tiene', 'fam', 'erLine', { targetLabel: 'N', total: true }],
      ],
    ),
    build(
      'Ejemplo: DER (pata de gallo)',
      'er',
      'crowsfoot',
      [
        ['cli', 'table', 0, 40, { label: 'CLIENTE', attributes: 'PK id_cliente: int\nnombre: varchar(80)\nemail: varchar(120)' }],
        ['ped', 'table', 360, 40, { label: 'PEDIDO', attributes: 'PK nro_pedido: int\nFK id_cliente: int\nfecha: date' }],
        ['det', 'table', 360, 280, { label: 'DETALLE', attributes: 'PK,FK nro_pedido: int\nPK,FK cod_producto: int\ncantidad: int' }],
        ['pro', 'table', 0, 280, { label: 'PRODUCTO', attributes: 'PK cod_producto: int\ndescripcion: varchar(100)\nprecio: decimal(10,2)' }],
      ],
      [
        ['cli', 'ped', 'crowRel', { label: 'realiza', sourceCard: 'one', targetCard: 'zeroOrMany' }],
        ['ped', 'det', 'crowRel', { sourceCard: 'one', targetCard: 'oneOrMany', identifying: true }],
        ['pro', 'det', 'crowRel', { sourceCard: 'one', targetCard: 'zeroOrMany', identifying: true }],
      ],
    ),
  ];
}
