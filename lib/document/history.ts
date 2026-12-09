import { useCallback, useMemo, useRef, useState } from 'react';
import type { Doc } from './schema';

const LIMIT = 80;
/** Edits closer together than this become one undo step. */
const COALESCE_MS = 500;

/**
 * Local undo/redo for the document being edited.
 *
 * Snapshots are whole documents: the model is small, immutable and already
 * revision-checked by the server, so a stack of them is the simplest thing
 * that cannot corrupt anything. Bursts (typing, dragging) coalesce into one
 * step. The server revision stream stays the source of truth for saving.
 */
export function useDocHistory() {
  const past = useRef<Doc[]>([]);
  const future = useRef<Doc[]>([]);
  const lastAt = useRef(0);
  const [, bump] = useState(0);

  const record = useCallback((current: Doc) => {
    const now = Date.now();
    const coalesce = now - lastAt.current < COALESCE_MS && past.current.length > 0;
    lastAt.current = now;
    if (coalesce) {
      future.current = [];
      bump((value) => value + 1);
      return;
    }
    past.current.push(current);
    if (past.current.length > LIMIT) past.current.shift();
    future.current = [];
    bump((value) => value + 1);
  }, []);

  const undo = useCallback((current: Doc): Doc | null => {
    const previous = past.current.pop();
    if (!previous) return null;
    future.current.push(current);
    lastAt.current = 0;
    bump((value) => value + 1);
    return previous;
  }, []);

  const redo = useCallback((current: Doc): Doc | null => {
    const next = future.current.pop();
    if (!next) return null;
    past.current.push(current);
    lastAt.current = 0;
    bump((value) => value + 1);
    return next;
  }, []);

  const reset = useCallback(() => {
    past.current = [];
    future.current = [];
    lastAt.current = 0;
    bump((value) => value + 1);
  }, []);

  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;

  // A stable identity keeps the editor's callbacks from being rebuilt on every
  // keystroke; the booleans refresh through the bump above.
  return useMemo(
    () => ({ record, undo, redo, reset, canUndo, canRedo }),
    [canRedo, canUndo, record, redo, reset, undo],
  );
}
