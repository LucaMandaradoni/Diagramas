import { createContext, useContext } from 'react';
import type { DiagramType, Notation } from './model';

export type DiagramCtx = { type: DiagramType; notation: Notation; issues?: Map<string, string>;
  /** Problemas por relación (p. ej. flujo del contexto que falta en el DFD). */
  edgeIssues?: Map<string, string>;
  /** Cambia el origen o el destino de una relación (validando la conexión). */
  reconnect?: (edgeId: string, end: 'source' | 'target', nodeId: string) => void;
};

export const DiagramContext = createContext<DiagramCtx>({ type: 'class', notation: 'uml' });

export const useDiagram = () => useContext(DiagramContext);
