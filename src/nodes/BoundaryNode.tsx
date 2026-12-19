import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { DNode } from '../model';
import { EditableText, Resizer } from './common';

/**
 * Límite del sistema (casos de uso). Solo el borde y el título capturan el mouse,
 * así se puede seleccionar y conectar lo que está adentro.
 */
function BoundaryNode({ id, data, selected, width, height }: NodeProps<DNode>) {
  return (
    <div className={`boundary ${selected ? 'selected' : ''}`} style={{ width: width ?? 360, height: height ?? 420 }}>
      <Resizer selected={!!selected} minWidth={160} minHeight={120} />
      <div className="boundary-edge top" />
      <div className="boundary-edge right" />
      <div className="boundary-edge bottom" />
      <div className="boundary-edge left" />
      <div className="boundary-title">
        <EditableText nodeId={id} field="label" value={data.label} multiline={false} />
      </div>
    </div>
  );
}

export default memo(BoundaryNode);
