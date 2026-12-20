/**
 * Guardado en carpetas y archivos de la PC (File System Access API).
 * Funciona en Chrome y Edge de escritorio. En otros navegadores (o dentro de un iframe)
 * se usa la descarga de archivos como alternativa.
 */
import { FILE_FORMAT, isDictionary, type Doc } from './model';

type Perm = 'granted' | 'denied' | 'prompt';
type PermHandle = {
  queryPermission(o: { mode: 'readwrite' }): Promise<Perm>;
  requestPermission(o: { mode: 'readwrite' }): Promise<Perm>;
};
export type DirHandle = FileSystemDirectoryHandle & PermHandle & { values(): AsyncIterable<FileSystemHandle> };
export type FileHandle = FileSystemFileHandle & PermHandle;

type Picker = {
  showDirectoryPicker(o?: { mode?: 'readwrite'; id?: string }): Promise<DirHandle>;
  showSaveFilePicker(o?: { suggestedName?: string; types?: { description: string; accept: Record<string, string[]> }[] }): Promise<FileHandle>;
};

/** true si el navegador deja guardar directo en la PC. */
export const DISK_SUPPORTED = (() => {
  try {
    return typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.self === window.top;
  } catch {
    return false;
  }
})();

const picker = () => window as unknown as Picker;

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export const safeFileName = (s: string) =>
  [...s]
    .map((c) => (c.charCodeAt(0) < 32 ? ' ' : c))
    .join('')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80) || 'Sin título';

/* ---------------- Contenido de los archivos ---------------- */

export function docToJson(doc: Doc): string {
  const body = isDictionary(doc)
    ? { format: FILE_FORMAT, kind: 'dictionary', name: doc.name, entries: doc.entries }
    : { format: FILE_FORMAT, kind: 'diagram', name: doc.name, type: doc.type, notation: doc.notation, nodes: doc.nodes, edges: doc.edges };
  return JSON.stringify(body, null, 2);
}

export function folderToJson(name: string, docs: Doc[]): string {
  return JSON.stringify({ format: FILE_FORMAT, kind: 'folder', name, docs: docs.map((d) => JSON.parse(docToJson(d))) }, null, 2);
}

/* ---------------- Manijas guardadas (IndexedDB) ---------------- */

const DB = 'diagramador-disco';
const STORE = 'manijas';

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export const saveHandle = (key: string, h: FileSystemHandle) => tx('readwrite', (s) => s.put(h, key)).catch(() => undefined);
export const dropHandle = (key: string) => tx('readwrite', (s) => s.delete(key)).catch(() => undefined);

export async function loadHandles(): Promise<Map<string, FileSystemHandle>> {
  try {
    const keys = (await tx('readonly', (s) => s.getAllKeys())) as string[];
    const vals = (await tx('readonly', (s) => s.getAll())) as FileSystemHandle[];
    return new Map(keys.map((k, i) => [k, vals[i]]));
  } catch {
    return new Map();
  }
}

/* ---------------- Operaciones ---------------- */

export const pickFolder = () => picker().showDirectoryPicker({ mode: 'readwrite', id: 'diagramador' });

export const pickSaveFile = (name: string) =>
  picker().showSaveFilePicker({
    suggestedName: `${safeFileName(name)}.json`,
    types: [{ description: 'Diagrama de Diagramador', accept: { 'application/json': ['.json'] } }],
  });

export async function hasPermission(h: FileSystemHandle, ask: boolean) {
  const p = h as unknown as PermHandle;
  if ((await p.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return ask && (await p.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export async function writeFile(h: FileSystemFileHandle, text: string) {
  const w = await h.createWritable();
  await w.write(text);
  await w.close();
}

export async function writeInDir(dir: FileSystemDirectoryHandle, fileName: string, text: string) {
  await writeFile(await dir.getFileHandle(fileName, { create: true }), text);
}

export async function removeInDir(dir: FileSystemDirectoryHandle, fileName: string) {
  try {
    await dir.removeEntry(fileName);
  } catch {
    /* ya no estaba */
  }
}

/** Lee los archivos .json de Diagramador que hay en la carpeta (sin subcarpetas). */
export async function readDir(dir: DirHandle): Promise<{ fileName: string; json: unknown }[]> {
  const out: { fileName: string; json: unknown }[] = [];
  for await (const h of dir.values()) {
    if (h.kind !== 'file' || !h.name.toLowerCase().endsWith('.json')) continue;
    try {
      const json = JSON.parse(await (await (h as FileSystemFileHandle).getFile()).text());
      if (json && (json as { format?: string }).format === FILE_FORMAT) out.push({ fileName: h.name, json });
    } catch {
      /* no es nuestro */
    }
  }
  return out.sort((a, b) => a.fileName.localeCompare(b.fileName, 'es'));
}

export async function fileNamesIn(dir: DirHandle): Promise<Set<string>> {
  const s = new Set<string>();
  for await (const h of dir.values()) if (h.kind === 'file') s.add(h.name.toLowerCase());
  return s;
}
