import type { NodeTypes } from '@xyflow/react';
import ClassNode from './ClassNode';
import TableNode from './TableNode';
import ShapeNode from './ShapeNode';
import BoundaryNode from './BoundaryNode';

export const nodeTypes: NodeTypes = {
  class: ClassNode,
  interface: ClassNode,
  enum: ClassNode,
  table: TableNode,
  boundary: BoundaryNode,
  note: ShapeNode,
  actor: ShapeNode,
  usecase: ShapeNode,
  process: ShapeNode,
  external: ShapeNode,
  unknown: ShapeNode,
  store: ShapeNode,
  entity: ShapeNode,
  weakEntity: ShapeNode,
  relationship: ShapeNode,
  identifyingRelationship: ShapeNode,
  attribute: ShapeNode,
};
