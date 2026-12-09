'use client';

import type { CommentThread } from '@/lib/document/schema';

/** A numbered pin where a review comment was anchored. */
export function CommentPin({
  thread,
  index,
  onClick,
}: {
  thread: CommentThread;
  index: number;
  onClick?: (id: string) => void;
}) {
  return (
    <button
      type="button"
      data-print-hide
      data-no-drag
      title={thread.messages[0]?.body ?? 'Comment'}
      aria-label={`Comment ${index + 1}${thread.resolved ? ' (resolved)' : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(thread.id);
      }}
      className={
        thread.resolved
          ? 'doc-comment-pin doc-comment-pin--resolved'
          : 'doc-comment-pin'
      }
      style={{ left: `${thread.x}mm`, top: `${thread.y}mm` }}
    >
      {index + 1}
    </button>
  );
}
