'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { Check, MapPin, MessageSquarePlus, Trash2 } from 'lucide-react';
import type { CommentThread } from '@/lib/document/schema';
import { openThreadCount, sortThreads } from '@/lib/document/comments';

/** Review comments: add, reply, resolve and jump to the pin. */
export function CommentsPanel({
  threads,
  author,
  activeThreadId,
  disabled,
  onAdd,
  onReply,
  onResolve,
  onDelete,
  onFocus,
  onClose,
}: {
  threads: CommentThread[];
  author: string;
  activeThreadId: string | null;
  disabled?: boolean;
  onAdd: (body: string) => void;
  onReply: (id: string, body: string) => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  onFocus: (id: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const sorted = sortThreads(threads);

  return (
    <div className="space-y-2" data-testid="comments-panel">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
          Comments ({openThreadCount(threads)} open)
        </p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-[4px] px-1.5 py-0.5 text-[12px] text-mute hover:text-ink"
        >
          Close
        </button>
      </div>

      <div className="rounded-[7px] border border-line bg-white/60 p-1.5">
        <textarea
          value={draft}
          rows={2}
          placeholder="Leave a note on the current page"
          aria-label="New comment"
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          className="w-full resize-none rounded-[5px] bg-transparent text-[12px] text-ink outline-none"
        />
        <button
          type="button"
          disabled={disabled || draft.trim().length === 0}
          onClick={() => {
            onAdd(draft);
            setDraft('');
          }}
          className="inline-flex items-center gap-1 rounded-[5px] bg-ink px-2 py-1 text-[12px] font-medium text-paper disabled:opacity-40"
        >
          <MessageSquarePlus className="size-3" /> Add comment
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="text-[12px] text-mute">
          No comments yet. Add one here, or Alt-double-click a spot on the page.
        </p>
      ) : null}

      <ul className="space-y-2">
        {sorted.map((thread, index) => (
          <li
            key={thread.id}
            className={clsx(
              'rounded-[7px] border p-1.5',
              activeThreadId === thread.id ? 'border-accent/60 bg-accent/5' : 'border-line',
            )}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onFocus(thread.id)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-soft hover:text-ink"
                title="Show this pin"
              >
                <MapPin className="size-3" /> {index + 1} · page {thread.page + 1}
              </button>
              {thread.from === 'client' ? (
                <span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                  Client
                </span>
              ) : null}
              <span className="ml-auto text-[10px] text-mute">
                {thread.messages.length} message{thread.messages.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                title={thread.resolved ? 'Reopen' : 'Resolve'}
                aria-label={thread.resolved ? 'Reopen comment' : 'Resolve comment'}
                aria-pressed={Boolean(thread.resolved)}
                onClick={() => onResolve(thread.id, !thread.resolved)}
                className={clsx(
                  'grid size-5 place-items-center rounded-[3px]',
                  thread.resolved ? 'bg-sage text-white' : 'text-mute hover:bg-ink/5 hover:text-ink',
                )}
              >
                <Check className="size-3" />
              </button>
              <button
                type="button"
                title="Delete thread"
                aria-label="Delete comment"
                onClick={() => onDelete(thread.id)}
                className="grid size-5 place-items-center rounded-[3px] text-mute hover:bg-ink/5 hover:text-[#a8432f]"
              >
                <Trash2 className="size-3" />
              </button>
            </div>

            <ul className="mt-1 space-y-1">
              {thread.messages.map((message) => (
                <li key={message.id} className="text-[12px] leading-snug text-ink">
                  <span className="font-medium">{message.author}</span>
                  <span className="text-mute"> · {new Date(message.at).toLocaleString()}</span>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                </li>
              ))}
            </ul>

            {thread.resolved ? null : replyFor === thread.id ? (
              <div className="mt-1">
                <textarea
                  value={reply}
                  rows={2}
                  aria-label="Reply"
                  onChange={(event) => setReply(event.target.value)}
                  className="w-full resize-none rounded-[5px] border border-line bg-white/70 px-1.5 py-1 text-[12px] outline-none"
                />
                <div className="mt-1 flex gap-1">
                  <button
                    type="button"
                    disabled={reply.trim().length === 0}
                    onClick={() => {
                      onReply(thread.id, reply);
                      setReply('');
                      setReplyFor(null);
                    }}
                    className="rounded-[5px] bg-ink px-2 py-0.5 text-[12px] text-paper disabled:opacity-40"
                  >
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyFor(null)}
                    className="rounded-[5px] px-2 py-0.5 text-[12px] text-mute hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setReplyFor(thread.id)}
                className="mt-1 text-[12px] text-mute hover:text-ink"
              >
                Reply
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[10px] text-mute">You are commenting as {author}.</p>
    </div>
  );
}
