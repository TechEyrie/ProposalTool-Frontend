import type { CommentThread } from './schema';
import { newId } from './schema';

/**
 * Comment threads anchored to a page position. Pure reducers so the editor,
 * the side list and the tests all agree on ordering, replies and resolution.
 */

export function clampAnchor(anchor: { page: number; x: number; y: number }): {
  page: number;
  x: number;
  y: number;
} {
  return {
    page: Math.max(0, Math.round(anchor.page)),
    x: Math.min(210, Math.max(0, Math.round(anchor.x * 2) / 2)),
    y: Math.min(297, Math.max(0, Math.round(anchor.y * 2) / 2)),
  };
}

export function addThread(
  threads: CommentThread[] | undefined,
  input: { page: number; x: number; y: number; blockId?: string; author: string; body: string },
): CommentThread[] {
  const anchor = clampAnchor(input);
  const thread: CommentThread = {
    id: newId('cmt'),
    page: anchor.page,
    x: anchor.x,
    y: anchor.y,
    ...(input.blockId ? { blockId: input.blockId } : {}),
    messages: [
      { id: newId('msg'), author: input.author, body: input.body.trim(), at: Date.now() },
    ],
  };
  return [...(threads ?? []), thread];
}

export function replyToThread(
  threads: CommentThread[] | undefined,
  threadId: string,
  input: { author: string; body: string },
): CommentThread[] {
  const body = input.body.trim();
  if (!body) return threads ?? [];
  return (threads ?? []).map((thread) =>
    thread.id === threadId
      ? {
          ...thread,
          messages: [
            ...thread.messages,
            { id: newId('msg'), author: input.author, body, at: Date.now() },
          ],
        }
      : thread,
  );
}

export function setThreadResolved(
  threads: CommentThread[] | undefined,
  threadId: string,
  resolved: boolean,
): CommentThread[] {
  return (threads ?? []).map((thread) =>
    thread.id === threadId ? { ...thread, resolved } : thread,
  );
}

export function removeThread(
  threads: CommentThread[] | undefined,
  threadId: string,
): CommentThread[] {
  return (threads ?? []).filter((thread) => thread.id !== threadId);
}

/** Open threads first, newest last, so the list reads like a conversation. */
export function sortThreads(threads: CommentThread[] | undefined): CommentThread[] {
  return [...(threads ?? [])].sort((a, b) => {
    if (Boolean(a.resolved) !== Boolean(b.resolved)) return a.resolved ? 1 : -1;
    return (a.messages[0]?.at ?? 0) - (b.messages[0]?.at ?? 0);
  });
}

export function openThreadCount(threads: CommentThread[] | undefined): number {
  return (threads ?? []).filter((thread) => !thread.resolved).length;
}
