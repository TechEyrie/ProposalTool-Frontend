import { useCallback, useState } from 'react';

const KEY = 'proposal-recent-colors-v1';
const LIMIT = 12;

function read(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => /^#[0-9a-fA-F]{6}$/.test(String(value))).slice(0, LIMIT);
  } catch {
    return [];
  }
}

function write(colors: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(colors));
  } catch {
    // Private mode: the palette simply resets next time.
  }
}

/** Newest first, de-duplicated. */
export function rememberColor(color: string): string[] {
  const hex = color.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(hex)) return read();
  const next = [hex, ...read().filter((entry) => entry !== hex)].slice(0, LIMIT);
  write(next);
  return next;
}

/**
 * The colours this studio actually uses, so a repeat job does not mean
 * re-picking the same hex every time.
 */
export function useRecentColors() {
  const [recent, setRecent] = useState<string[]>(() => read());

  const remember = useCallback((color: string) => {
    setRecent(rememberColor(color));
  }, []);

  return { recent, remember };
}
