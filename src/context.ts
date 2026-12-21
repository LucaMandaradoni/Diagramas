import { createContext, useContext } from 'react';
import type { DiagramType, Notation } from './model';
import type { Ports } from './geometry';

export type DiagramCtx = { type: DiagramType; notation: Notation; issues?: Map<string, string>;
  /** Problemas por relación (p. ej. flujo del contexto que falta en el DFD). */
  edgeIssues?: Map<string, string>;
  /** Entidades externas y demoras repetidas (se dibujan con su marca de duplicado). */
  duplicates?: Set<string>;
  /** Cambia el origen o el destino de una relación (validando la conexión). */
  reconnect?: (edgeId: string, end: 'source' | 'target', nodeId: string) => void;
};

export const DiagramContext = createContext<DiagramCtx>({ type: 'class', notation: 'uml' });

export const useDiagram = () => useContext(DiagramContext);

/** Corrimientos de las puntas (aparte, para no redibujar los nodos al mover). */
export const PortsContext = createContext<Ports>(new Map());
