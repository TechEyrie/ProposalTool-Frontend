import { describe, expect, it } from 'vitest';
import {
  addThread,
  clampAnchor,
  openThreadCount,
  removeThread,
  replyToThread,
  setThreadResolved,
  sortThreads,
} from './comments';

describe('comments', () => {
  it('clamps an anchor to the sheet', () => {
    expect(clampAnchor({ page: -3, x: 300, y: 400 })).toEqual({ page: 0, x: 210, y: 297 });
    expect(clampAnchor({ page: 2.4, x: 20.3, y: 30.1 })).toEqual({ page: 2, x: 20.5, y: 30 });
  });

  it('adds a thread with its first message', () => {
    const threads = addThread(undefined, {
      page: 1,
      x: 40,
      y: 60,
      author: 'Ada',
      body: '  Tighten this paragraph. ',
    });
    expect(threads).toHaveLength(1);
    expect(threads[0].messages[0]).toMatchObject({ author: 'Ada', body: 'Tighten this paragraph.' });
    expect(threads[0].resolved).toBeUndefined();
  });

  it('replies without touching other threads', () => {
    const first = addThread(undefined, { page: 0, x: 1, y: 1, author: 'A', body: 'one' });
    const second = addThread(first, { page: 1, x: 2, y: 2, author: 'B', body: 'two' });
    const replied = replyToThread(second, second[0].id, { author: 'B', body: 'reply' });
    expect(replied[0].messages).toHaveLength(2);
    expect(replied[1].messages).toHaveLength(1);
  });

  it('ignores an empty reply', () => {
    const threads = addThread(undefined, { page: 0, x: 1, y: 1, author: 'A', body: 'one' });
    expect(replyToThread(threads, threads[0].id, { author: 'A', body: '   ' })).toEqual(threads);
  });

  it('resolves, counts and removes', () => {
    const threads = addThread(undefined, { page: 0, x: 1, y: 1, author: 'A', body: 'one' });
    const resolved = setThreadResolved(threads, threads[0].id, true);
    expect(openThreadCount(resolved)).toBe(0);
    expect(removeThread(resolved, threads[0].id)).toHaveLength(0);
    expect(openThreadCount(threads)).toBe(1);
  });

  it('lists open threads before resolved ones', () => {
    const base = addThread(undefined, { page: 0, x: 1, y: 1, author: 'A', body: 'one' });
    const withSecond = addThread(base, { page: 0, x: 2, y: 2, author: 'B', body: 'two' });
    const resolvedFirst = setThreadResolved(withSecond, withSecond[0].id, true);
    const sorted = sortThreads(resolvedFirst);
    expect(sorted[0].id).toBe(withSecond[1].id);
    expect(sorted[1].resolved).toBe(true);
  });
});
