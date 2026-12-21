import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { NODE_KINDS, type DNode } from '../model';
import { useDiagram } from '../context';
import { EditableText, Handles, Resizer } from './common';

/** Colores por variables CSS para que el tema claro/oscuro se aplique a las figuras. */
const S = { strokeWidth: 1.5, style: { stroke: 'var(--ink)', fill: 'var(--paper)' } };
const SN = { strokeWidth: 1.5, style: { stroke: 'var(--ink)', fill: 'none' } };
const PAPER = { style: { fill: 'var(--paper)', stroke: 'none' } };

function ShapeNode({ id, data, selected, width, height }: NodeProps<DNode>) {
  const { notation, issues, duplicates } = useDiagram();
  const issue = issues?.get(id);
  const dup = !!duplicates?.has(id);
  const def = NODE_KINDS[data.kind];
  const w = width ?? def.size?.width ?? 120;
  const h = height ?? def.size?.height ?? 60;
  const gane = notation === 'gane';

  let shape: React.ReactNode = null;
  let labelBox: React.CSSProperties = { inset: 0 };
  let labelStyle: React.CSSProperties = {};
  let extra: React.ReactNode = null;

  switch (data.kind) {
    case 'note': {
      const f = 14;
      shape = (
        <>
          <path d={`M0.75 0.75 H${w - f} L${w - 0.75} ${f} V${h - 0.75} H0.75 Z`} strokeWidth={1.5} style={{ stroke: 'var(--ink)', fill: 'var(--note)' }} />
          <path d={`M${w - f} 0.75 V${f} H${w - 0.75}`} {...SN} />
        </>
      );
      labelBox = { inset: '6px 18px 6px 8px', justifyContent: 'flex-start', alignItems: 'flex-start' };
      labelStyle = { textAlign: 'left', fontSize: 12 };
      break;
    }
    case 'actor': {
      const fh = h - 24; // alto de la figura
      const cx = w / 2;
      const r = Math.min(fh * 0.13, w * 0.18);
      const neck = 2 + r * 2;
      const hip = fh * 0.62;
      const arms = fh * 0.36;
      const spread = Math.min(w * 0.32, fh * 0.28);
      shape = (
        <g {...SN}>
          <circle cx={cx} cy={r + 1} r={r} style={{ fill: 'var(--paper)' }} />
          <line x1={cx} y1={neck} x2={cx} y2={hip} />
          <line x1={cx - spread} y1={arms} x2={cx + spread} y2={arms} />
          <line x1={cx} y1={hip} x2={cx - spread} y2={fh - 1} />
          <line x1={cx} y1={hip} x2={cx + spread} y2={fh - 1} />
        </g>
      );
      labelBox = { left: -30, right: -30, top: fh, height: 24 };
      labelStyle = { whiteSpace: 'nowrap' };
      break;
    }
    case 'usecase':
    case 'attribute': {
      const v = data.variant ?? 'normal';
      shape = (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 1} ry={h / 2 - 1} {...S} strokeDasharray={data.kind === 'attribute' && v === 'derived' ? '5 4' : undefined} />
          {data.kind === 'attribute' && v === 'multivalued' && <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 5} ry={h / 2 - 5} {...SN} />}
        </>
      );
      labelBox = { inset: `0 ${w * 0.12}px` };
      if (data.kind === 'attribute') {
        if (v === 'key') labelStyle = { textDecoration: 'underline' };
        if (v === 'partialKey') labelStyle = { textDecoration: 'underline dashed' };
      }
      break;
    }
    case 'process': {
      if (gane) {
        shape = (
          <>
            <rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={10} {...S} />
            <line x1={0.75} y1={26} x2={w - 0.75} y2={26} {...S} />
          </>
        );
        extra = (
          <div className="shape-number" style={{ top: 0, height: 26 }}>
            <EditableText nodeId={id} field="number" value={data.number ?? ''} multiline={false} placeholder="n.º" />
          </div>
        );
        labelBox = { top: 26, left: 6, right: 6, bottom: 4 };
      } else {
        shape = <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 1} ry={h / 2 - 1} {...S} />;
        extra = (
          <div className="shape-number" style={{ top: h * 0.12, height: 20 }}>
            <EditableText nodeId={id} field="number" value={data.number ?? ''} multiline={false} placeholder="n.º" />
          </div>
        );
        labelBox = { top: h * 0.12 + 20, left: w * 0.14, right: w * 0.14, bottom: h * 0.18 };
      }
      break;
    }
    case 'external': {
      {
        // Duplicada: esquina superior derecha tachada (forma un pequeño triángulo)
        const right = gane ? w - 5.25 : w - 0.75;
        const k = 14;
        const mark = dup && <line x1={right - k} y1={0.75} x2={right} y2={0.75 + k} {...SN} />;
        shape = gane ? (
          <>
            <rect x={5} y={5} width={w - 5} height={h - 5} style={{ fill: 'var(--shadow)' }} />
            <rect x={0.75} y={0.75} width={w - 6} height={h - 6} {...S} />
            {mark}
          </>
        ) : (
          <>
            <rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} {...S} />
            {mark}
          </>
        );
      }
      labelBox = gane ? { left: 0, top: 0, right: 5, bottom: 5 } : { inset: 0 };
      labelStyle = { fontWeight: 600 };
      // Identificador de la entidad (a, b, c…) en la esquina inferior derecha
      if (data.number)
        extra = (
          <div className="entity-id" style={{ right: gane ? 11 : 6, bottom: gane ? 9 : 4 }}>
            <EditableText nodeId={id} field="number" value={data.number} multiline={false} />
          </div>
        );
      break;
    }
    case 'unknown': {
      const r = Math.min(w, h) / 2 - 1;
      shape = (
        <>
          <text x={w / 2} y={h / 2} dy="0.36em" textAnchor="middle" fontSize={r * 1.7} fontWeight={700} style={{ fill: 'var(--ink)' }}>
            ?
          </text>
        </>
      );
      break;
    }
    case 'store': {
      if (gane) {
        shape = (
          <>
            <rect x={0} y={0} width={w} height={h} {...PAPER} />
            <path d={`M${w} 0.75 H0.75 V${h - 0.75} H${w}`} {...SN} />
            <line x1={40} y1={0.75} x2={40} y2={h - 0.75} {...S} />
            {dup && <line x1={44} y1={0.75} x2={44} y2={h - 0.75} {...S} />}
          </>
        );
        extra = (
          <div className="shape-number" style={{ left: 0, width: 40, top: 0, bottom: 0 }}>
            <EditableText nodeId={id} field="number" value={data.number ?? ''} multiline={false} placeholder="D?" />
          </div>
        );
        labelBox = { left: dup ? 48 : 44, right: 4, top: 0, bottom: 0 };
      } else {
        // Yourdon / DeMarco: dos líneas paralelas; el identificador va a la izquierda separado por una línea
        shape = (
          <>
            <rect x={0} y={0} width={w} height={h} {...PAPER} />
            <line x1={0} y1={0.75} x2={w} y2={0.75} {...S} />
            <line x1={0} y1={h - 0.75} x2={w} y2={h - 0.75} {...S} />
            <line x1={40} y1={0.75} x2={40} y2={h - 0.75} {...S} />
            {dup && <line x1={44} y1={0.75} x2={44} y2={h - 0.75} {...S} />}
          </>
        );
        extra = (
          <div className="shape-number" style={{ left: 0, width: 40, top: 0, bottom: 0 }}>
            <EditableText nodeId={id} field="number" value={data.number ?? ''} multiline={false} placeholder="D?" />
          </div>
        );
        labelBox = { left: dup ? 48 : 44, right: 4, top: 0, bottom: 0 };
      }
      break;
    }
    case 'entity':
    case 'weakEntity':
      shape = (
        <>
          <rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} {...S} />
          {data.kind === 'weakEntity' && <rect x={5} y={5} width={w - 10} height={h - 10} {...SN} />}
        </>
      );
      labelStyle = { fontWeight: 600 };
      break;
    case 'relationship':
    case 'identifyingRelationship': {
      const pts = (k: number) => `${w / 2},${k} ${w - k},${h / 2} ${w / 2},${h - k} ${k},${h / 2}`;
      shape = (
        <>
          <polygon points={pts(1)} {...S} />
          {data.kind === 'identifyingRelationship' && <polygon points={pts(8)} {...SN} />}
        </>
      );
      labelBox = { inset: `${h * 0.2}px ${w * 0.2}px` };
      break;
    }
  }

  return (
    <div className={`shape-node kind-${data.kind} ${selected ? 'selected' : ''} ${issue ? 'has-issue' : ''}`} style={{ width: w, height: h }}>
      <Resizer selected={!!selected} minWidth={data.kind === 'actor' ? 40 : 50} minHeight={data.kind === 'actor' ? 60 : data.kind === 'store' ? 22 : 30} />
      <Handles />
      <svg className="shape-svg" width={w} height={h} overflow="visible">
        {shape}
      </svg>
      {extra}
      {data.kind !== 'unknown' && (
        <div className="shape-label" style={labelBox}>
          <EditableText nodeId={id} field="label" value={data.label} style={labelStyle} />
        </div>
      )}
      {issue && (
        <div className="issue-badge" title={issue}>
          !
        </div>
      )}
    </div>
  );
}

export default memo(ShapeNode);
