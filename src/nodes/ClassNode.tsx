import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { DNode } from '../model';
import { EditableText, Handles } from './common';

/** Formatea un miembro UML: «static» se subraya y «abstract» va en cursiva. */
function Member({ line }: { line: string }) {
  let text = line;
  let isStatic = false;
  let isAbstract = false;
  for (;;) {
    const m = /^\s*(static|abstract|\{static\}|\{abstract\})\s+/i.exec(text);
    if (!m) break;
    if (m[1].toLowerCase().includes('static')) isStatic = true;
    else isAbstract = true;
    text = text.slice(m[0].length);
  }
  return (
    <div className="member" style={{ textDecoration: isStatic ? 'underline' : undefined, fontStyle: isAbstract ? 'italic' : undefined }}>
      {text || '\u00a0'}
    </div>
  );
}

const renderMembers = (v: string) => v.split('\n').map((l, i) => <Member key={i} line={l} />);

function ClassNode({ id, data, selected }: NodeProps<DNode>) {
  const isEnum = data.kind === 'enum';
  const isInterface = data.kind === 'interface';
  const showAttrs = !isInterface || !!data.attributes?.trim();
  const showMethods = !isEnum || !!data.methods?.trim();
  return (
    <div className={`uml-class ${selected ? 'selected' : ''}`}>
      <Handles />
      <div className="uml-class-header">
        {data.stereotype && <div className="stereotype">«{data.stereotype}»</div>}
        <EditableText
          nodeId={id}
          field="label"
          value={data.label}
          multiline={false}
          className="uml-class-name"
          style={{ fontStyle: data.abstract ? 'italic' : undefined }}
        />
      </div>
      {showAttrs && (
        <EditableText
          nodeId={id}
          field="attributes"
          value={data.attributes ?? ''}
          className="uml-compartment"
          listMode
          render={renderMembers}
          placeholder={isEnum ? 'literales' : ''}
        />
      )}
      {showMethods && (
        <EditableText nodeId={id} field="methods" value={data.methods ?? ''} className="uml-compartment" listMode render={renderMembers} />
      )}
    </div>
  );
}

export default memo(ClassNode);
