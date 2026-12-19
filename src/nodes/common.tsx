import { useEffect, useRef, useState } from 'react';
import { Handle, NodeResizer, Position, useReactFlow } from '@xyflow/react';

/** Cuatro puntos de conexión (aparecen al pasar el mouse). Las flechas igual se recalculan al borde real. */
export function Handles() {
  return (
    <>
      <Handle type="source" position={Position.Top} id="t" className="h" />
      <Handle type="source" position={Position.Right} id="r" className="h" />
      <Handle type="source" position={Position.Bottom} id="b" className="h" />
      <Handle type="source" position={Position.Left} id="l" className="h" />
    </>
  );
}

export function Resizer({ selected, minWidth = 40, minHeight = 30, keepAspectRatio = false }: { selected: boolean; minWidth?: number; minHeight?: number; keepAspectRatio?: boolean }) {
  return (
    <NodeResizer
      isVisible={selected}
      minWidth={minWidth}
      minHeight={minHeight}
      keepAspectRatio={keepAspectRatio}
      color="#0b6bcb"
      handleClassName="resize-handle"
    />
  );
}

/** Texto editable con doble clic. Enter confirma (Shift+Enter = nueva línea), Esc cancela. */
export function EditableText({
  nodeId,
  field,
  value,
  className,
  style,
  multiline = true,
  placeholder,
  listMode = false,
  render,
}: {
  nodeId: string;
  field: string;
  value: string;
  className?: string;
  style?: React.CSSProperties;
  multiline?: boolean;
  placeholder?: string;
  /** En listas (atributos, operaciones) Enter agrega una línea y Ctrl+Enter confirma. */
  listMode?: boolean;
  render?: (value: string) => React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const { updateNodeData } = useReactFlow();

  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      ref.current.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) updateNodeData(nodeId, { [field]: draft });
  };

  if (editing) {
    return (
      <textarea
        ref={ref}
        className={`inline-edit nodrag nowheel ${className ?? ''}`}
        style={style}
        value={draft}
        rows={Math.max(1, draft.split('\n').length)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          } else if (e.key === 'Enter' && (listMode ? e.ctrlKey || e.metaKey : !multiline || !e.shiftKey)) {
            e.preventDefault();
            commit();
          }
        }}
      />
    );
  }
  return (
    <div
      className={className}
      style={style}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(value);
        setEditing(true);
      }}
      title={listMode ? 'Doble clic para editar (una línea por elemento, Ctrl+Enter para confirmar)' : 'Doble clic para editar'}
    >
      {value ? (render ? render(value) : value) : <span className="placeholder">{placeholder ?? ' '}</span>}
    </div>
  );
}
