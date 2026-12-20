import { createContext, useContext } from 'react';
import type { DiagramType, Notation } from './model';

export type DiagramCtx = { type: DiagramType; notation: Notation; issues?: Map<string, string> };

export const DiagramContext = createContext<DiagramCtx>({ type: 'class', notation: 'uml' });

export const useDiagram = () => useContext(DiagramContext);
