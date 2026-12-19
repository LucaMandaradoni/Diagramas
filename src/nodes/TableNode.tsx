import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { DNode } from '../model';
import { EditableText, Handles } from './common';

/** Separa el prefijo de clave (PK, FK, PK,FK) del resto de la columna. */
function parseColumn(line: string) {
  const m = /^\s*((?:PK|FK|UK)(?:\s*[,/]\s*(?:PK|FK|UK))*)\s+(.*)$/i.exec(line);
  if (!m) return { key: '', rest: line };
  return { key: m[1].toUpperCase().replace(/\s+/g, ''), rest: m[2] };
}

const renderColumns = (v: string) => (
  <table className="er-cols">
    <tbody>
      {v.split('\n').map((l, i) => {
        const c = parseColumn(l);
        return (
          <tr key={i} className={c.key.includes('PK') ? 'pk' : ''}>
            <td className="er-key">{c.key}</td>
            <td style={{ textDecoration: c.key.includes('PK') ? 'underline' : undefined }}>{c.rest || '\u00a0'}</td>
          </tr>
        );
      })}
    </tbody>
  </table>
);

function TableNode({ id, data, selected }: NodeProps<DNode>) {
  return (
    <div className={`er-table ${selected ? 'selected' : ''}`}>
      <Handles />
      <EditableText nodeId={id} field="label" value={data.label} multiline={false} className="er-table-name" />
      <EditableText nodeId={id} field="attributes" value={data.attributes ?? ''} className="er-table-body" listMode render={renderColumns} />
    </div>
  );
}

export default memo(TableNode);
