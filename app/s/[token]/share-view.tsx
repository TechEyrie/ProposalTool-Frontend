'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileWarning,
  Loader2,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  PencilLine,
  RefreshCw,
  X,
} from 'lucide-react';
import { Button, Spinner, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from '@/components/document/doc-pages';
import type { PatchFn } from '@/components/document/block-view';
import { API_BASE } from '@/lib/api';
import { exportDocToPdf } from '@/lib/document/export';
import { migrateDoc } from '@/lib/document/migrate';
import type { CommentThread, Doc } from '@/lib/document/schema';

type Review = {
  outcome: 'approved' | 'changes_requested';
  reviewedAt: string;
  feedback: string;
  name: string;
};

type SharedPayload = {
  title: string;
  client: string;
  doc: Doc;
  revision: number;
  updatedAt: string;
  studio: { name: string };
  expiresAt: string | null;
  review: Review | null;
  comments?: CommentThread[];
};

type StatusPayload = {
  revision: number;
  updatedAt: string;
  expiresAt: string | null;
  review: Review | null;
  comments?: CommentThread[];
};

type Draft = { page: number; x: number; y: number; blockId?: string };

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

const SOON_MS = 3 * 24 * 60 * 60 * 1000;

export function ShareView({ token }: { token: string }) {
  const toast = useToast();
  const [state, setState] = useState<{ status: 'loading' | 'error' | 'ready'; data?: SharedPayload }>({
    status: 'loading',
  });
  const [exporting, setExporting] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [name, setName] = useState('');
  const [sending, setSending] = useState<'approved' | 'changes_requested' | null>(null);
  const [decisionError, setDecisionError] = useState('');
  const [zoom, setZoom] = useState(0.82);

  // Comments: the client can drop a note on any page. Pins come from the
  // document, so the studio sees the same anchors in its editor.
  const [comments, setComments] = useState<CommentThread[]>([]);
  const [commentMode, setCommentMode] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftBody, setDraftBody] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState('');

  // A tab left open must notice a newer revision instead of approving stale
  // pages, so the page polls the cheap status route.
  const [stale, setStale] = useState(false);
  const [checking, setChecking] = useState(false);
  const revisionRef = useRef(0);

  const load = useCallback(async () => {
    const res = await fetch(`${API_BASE}/api/public/shares/${encodeURIComponent(token)}`, {
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('unavailable');
    const data = (await res.json()) as SharedPayload;
    revisionRef.current = data.revision;
    setState({ status: 'ready', data });
    setReview(data.review);
    setComments(data.comments ?? []);
    setNotes(data.review?.feedback ?? '');
    setName(data.review?.name ?? '');
    setStale(false);
  }, [token]);

  // The page is A4; a phone has to see all of it, not a sideways slice.
  useEffect(() => {
    const fit = () => {
      const available = Math.max(window.innerWidth - 32, 240);
      setZoom(Math.min(0.82, available / 794));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (state.status !== 'ready') return;

    const check = async () => {
      setChecking(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/public/shares/${encodeURIComponent(token)}/status`,
          { credentials: 'omit', cache: 'no-store' },
        );
        // A dead link is the error screen's job on the next full load.
        if (!res.ok) return;
        const data = (await res.json()) as StatusPayload;
        if (data.revision !== revisionRef.current) setStale(true);
        setReview(data.review);
        setComments(data.comments ?? []);
      } catch {
        // Offline for a moment: the next tick tries again.
      } finally {
        setChecking(false);
      }
    };

    const id = window.setInterval(check, 20_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [state.status, token]);

  async function handleExport(title: string) {
    setExporting(true);
    try {
      const result = await exportDocToPdf({ title });
      if (!result.ok) {
        toast.push(result.reason, 'error');
        return;
      }
      toast.push('Print dialog opened — choose "Save as PDF".', 'success');
    } finally {
      setExporting(false);
    }
  }

  async function decide(outcome: 'approved' | 'changes_requested') {
    setSending(outcome);
    setDecisionError('');
    try {
      const res = await fetch(`${API_BASE}/api/public/shares/${encodeURIComponent(token)}/decision`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome,
          feedback: outcome === 'changes_requested' ? notes : '',
          name,
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? 'That could not be sent.');
      }
      const payload = (await res.json()) as { review: Review };
      setReview(payload.review);
      setNotesOpen(false);
      toast.push(
        outcome === 'approved'
          ? 'Approved. The studio has been told.'
          : 'Sent. The studio knows what to change.',
        'success',
      );
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'That could not be sent.');
    } finally {
      setSending(null);
    }
  }

  function handlePageClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!commentMode) return;
    const target = event.target as HTMLElement;
    // Pins, buttons and links keep their own behaviour.
    if (target.closest('button, a, input, textarea, .doc-comment-pin')) return;
    const page = target.closest<HTMLElement>('[data-doc-page]');
    if (!page) return;
    const rect = page.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 210;
    const y = ((event.clientY - rect.top) / rect.height) * 297;
    const blockId = target.closest<HTMLElement>('[data-mid]')?.dataset.mid;
    setDraft({
      page: Number(page.dataset.pageIndex ?? 0),
      x: Math.min(210, Math.max(0, x)),
      y: Math.min(297, Math.max(0, y)),
      ...(blockId ? { blockId } : {}),
    });
    setDraftBody('');
    setCommentError('');
  }

  async function sendComment() {
    if (!draft || draftBody.trim().length === 0) return;
    setCommentBusy(true);
    setCommentError('');
    try {
      const res = await fetch(`${API_BASE}/api/public/shares/${encodeURIComponent(token)}/comments`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, body: draftBody.trim(), name }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? 'That note could not be sent.');
      }
      const payload = (await res.json()) as { comment: CommentThread; revision: number };
      setComments((current) => [...current, payload.comment]);
      revisionRef.current = payload.revision;
      setDraft(null);
      setDraftBody('');
      setCommentMode(false);
      toast.push('Note added. The studio sees it on the page.', 'success');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'That note could not be sent.');
    } finally {
      setCommentBusy(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="text-mute" />
      </div>
    );
  }

  if (state.status === 'error' || !state.data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <FileWarning className="size-8 text-mute" />
        <p className="mt-3 font-display text-[24px] text-ink">This link is not available</p>
        <p className="mt-2 text-[14px] leading-relaxed text-mute">
          It may have expired, been revoked by the sender, or the proposal was archived. Ask whoever shared it for a
          fresh link.
        </p>
      </div>
    );
  }

  const { data } = state;
  const updated = new Date(data.updatedAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const expiry = (() => {
    const at = data.expiresAt ? new Date(data.expiresAt).getTime() : null;
    if (!at) return null;
    if (at <= Date.now()) return 'This link has expired.';
    const left = at - Date.now();
    if (left > SOON_MS) return null;
    const days = Math.ceil(left / 86_400_000);
    return days <= 1 ? 'This link expires today.' : `This link expires in ${days} days.`;
  })();

  return (
    <div className="min-h-dvh bg-desk/40">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium text-ink">{data.title}</p>
            <p className="mt-0.5 truncate text-[12.5px] text-mute">
              {[data.client, data.studio.name, `updated ${updated}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="hidden rounded-full border border-line px-2 py-0.5 text-[12px] uppercase tracking-wide text-mute sm:inline">
            Read only
          </span>
          <Button
            size="sm"
            className="h-10 sm:h-8"
            variant={commentMode ? 'primary' : 'secondary'}
            aria-pressed={commentMode}
            onClick={() => {
              setCommentMode((current) => !current);
              setDraft(null);
            }}
            icon={<MessageSquarePlus className="size-3.5" />}
          >
            {commentMode ? 'Cancel note' : 'Add a note'}
          </Button>
          <Button
            size="sm"
            className="h-10 sm:h-8"
            loading={exporting}
            onClick={() => handleExport(data.title || 'Proposal')}
            icon={<Download className="size-3.5" />}
          >
            Print / PDF
          </Button>
        </div>
      </header>

      {stale ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 border-b border-amber/30 bg-amber/[0.09] px-4 py-2 text-[13px] text-ink"
        >
          <span className="min-w-0 flex-1">
            A newer version of this proposal is available. Read the latest before you answer.
          </span>
          <Button
            size="sm"
            loading={checking}
            icon={<RefreshCw className="size-3.5" />}
            onClick={() => {
              void load().catch(() => setState({ status: 'error' }));
            }}
          >
            Show latest
          </Button>
        </div>
      ) : null}

      {expiry ? (
        <p className="border-b border-line bg-desk/50 px-4 py-2 text-center text-[12.5px] text-mute">
          {expiry} Ask the studio for a fresh link if you need more time.
        </p>
      ) : null}

      <main className="mx-auto w-fit px-4 py-8">
        <div className="mb-5 w-full max-w-[210mm] rounded-[12px] border border-line bg-paper px-4 py-4 sm:px-5">
          <ShareDecision
            studio={data.studio.name}
            review={review}
            notesOpen={notesOpen}
            notes={notes}
            name={name}
            sending={sending}
            error={decisionError}
            onNotes={setNotes}
            onName={setName}
            onApprove={() => decide('approved')}
            onRequestChanges={() => {
              if (notesOpen) void decide('changes_requested');
              else setNotesOpen(true);
            }}
            onCancelNotes={() => setNotesOpen(false)}
          />
        </div>

        {commentMode || draft ? (
          <div className="mb-4 w-full max-w-[210mm] rounded-[12px] border border-accent/30 bg-paper p-4">
            {draft ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                    <MapPin className="size-3.5 text-accent" />
                    Note on page {draft.page + 1}
                  </p>
                  <button
                    type="button"
                    aria-label="Cancel this note"
                    onClick={() => setDraft(null)}
                    className="rounded-full p-1 text-mute hover:bg-ink/5 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <textarea
                  value={draftBody}
                  onChange={(event) => setDraftBody(event.target.value)}
                  rows={3}
                  maxLength={2000}
                  autoFocus
                  placeholder="For example: this price is higher than we agreed."
                  aria-label="Your note"
                  className="w-full rounded-[8px] border border-line bg-white/70 px-3 py-2 text-[14px] leading-relaxed text-ink outline-none focus:border-accent/60"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={120}
                    placeholder="Your name (optional)"
                    aria-label="Your name"
                    className="min-w-[180px] flex-1 rounded-[8px] border border-line bg-white/70 px-3 py-1.5 text-[13.5px] text-ink outline-none focus:border-accent/60"
                  />
                  <Button
                    size="sm"
                    loading={commentBusy}
                    disabled={draftBody.trim().length === 0}
                    onClick={() => sendComment()}
                  >
                    Send note
                  </Button>
                </div>
                {commentError ? (
                  <p className="rounded-[8px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[13px] text-[#8f3220]">
                    {commentError}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-ink-soft">
                <MessageSquare className="size-4 text-accent" />
                Click a spot on any page to place your note.
              </p>
            )}
          </div>
        ) : null}

        <div
          onClick={handlePageClick}
          className={commentMode ? 'cursor-crosshair' : undefined}
        >
          <DocPages
            doc={migrateDoc(data.doc)}
            editing={false}
            zoom={zoom}
            onPatch={NO_PATCH}
            actions={NO_ACTIONS}
            comments={comments}
          />
        </div>

        {comments.length > 0 ? (
          <div className="mt-5 w-full max-w-[210mm] rounded-[12px] border border-line bg-paper px-4 py-3">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">
              Your notes ({comments.length})
            </p>
            <ul className="mt-2 space-y-1.5">
              {comments.map((thread) => (
                <li key={thread.id} className="rounded-[8px] border border-line bg-white/60 px-3 py-2">
                  <p className="text-[11.5px] text-mute">
                    Page {thread.page + 1} · {new Date(thread.messages[0]?.at ?? 0).toLocaleString()}
                  </p>
                  {thread.messages.map((message) => (
                    <p key={message.id} className="mt-0.5 text-[13px] leading-snug text-ink">
                      {message.body}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-5 text-center text-[12px] text-mute">
          Shared by {data.studio.name || 'a Proposal Studio workspace'} · view only
        </p>
      </main>
    </div>
  );
}

/*
 * The client's answer is the reason the link exists: it sits above the pages,
 * stays visible as they read, and confirms in place instead of opening a modal.
 */
function ShareDecision({
  studio,
  review,
  notesOpen,
  notes,
  name,
  sending,
  error,
  onNotes,
  onName,
  onApprove,
  onRequestChanges,
  onCancelNotes,
}: {
  studio: string;
  review: Review | null;
  notesOpen: boolean;
  notes: string;
  name: string;
  sending: 'approved' | 'changes_requested' | null;
  error: string;
  onNotes: (value: string) => void;
  onName: (value: string) => void;
  onApprove: () => void;
  onRequestChanges: () => void;
  onCancelNotes: () => void;
}) {
  const decided = review
    ? new Date(review.reviewedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {review ? (
          <span
            className={
              review.outcome === 'approved'
                ? 'inline-flex items-center gap-1.5 rounded-full bg-sage/10 px-2.5 py-1 text-[12.5px] font-medium text-sage'
                : 'inline-flex items-center gap-1.5 rounded-full bg-amber/10 px-2.5 py-1 text-[12.5px] font-medium text-amber'
            }
          >
            {review.outcome === 'approved' ? (
              <Check className="size-3.5" />
            ) : (
              <MessageSquare className="size-3.5" />
            )}
            {review.outcome === 'approved' ? 'You approved this' : 'You asked for changes'} · {decided}
          </span>
        ) : (
          <p className="text-[14px] font-medium text-ink">Does this work for you?</p>
        )}
        <p className="min-w-0 basis-full text-[13px] leading-relaxed text-mute sm:basis-0 sm:flex-1">
          {review
            ? `Thanks${review.name ? `, ${review.name}` : ''} — ${studio || 'the studio'} has your answer. You can change it any time.`
            : `Approve it, or tell ${studio || 'the studio'} what to change. No account needed.`}
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            className="h-10 sm:h-8"
            loading={sending === 'approved'}
            disabled={sending !== null}
            onClick={onApprove}
            icon={<Check className="size-3.5" />}
          >
            Approve
          </Button>
          <Button
            size="sm"
            className="h-10 sm:h-8"
            variant="secondary"
            loading={sending === 'changes_requested'}
            disabled={sending !== null}
            onClick={onRequestChanges}
            icon={<PencilLine className="size-3.5" />}
          >
            Request changes
          </Button>
        </div>
      </div>

      {review?.outcome === 'changes_requested' && review.feedback && !notesOpen ? (
        <p className="mt-2 rounded-[8px] bg-desk/60 px-3 py-2 text-[13px] leading-relaxed text-ink-soft">
          “{review.feedback}”
        </p>
      ) : null}

      {notesOpen ? (
        <div className="mt-3 space-y-2">
          <label htmlFor="share-notes" className="block text-[12.5px] font-medium text-ink">
            What should change?
          </label>
          <textarea
            id="share-notes"
            value={notes}
            onChange={(event) => onNotes(event.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="For example: swap the second tier for a monthly retainer, and add a start date."
            className="w-full rounded-[8px] border border-line bg-white/70 px-3 py-2 text-[14px] leading-relaxed text-ink outline-none focus:border-accent/60"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={name}
              onChange={(event) => onName(event.target.value)}
              maxLength={120}
              placeholder="Your name (optional)"
              aria-label="Your name"
              className="min-w-[180px] flex-1 rounded-[8px] border border-line bg-white/70 px-3 py-1.5 text-[13.5px] text-ink outline-none focus:border-accent/60"
            />
            <Button
              size="sm"
              className="h-10 sm:h-8"
              loading={sending === 'changes_requested'}
              disabled={sending !== null || notes.trim().length < 3}
              onClick={onRequestChanges}
            >
              Send note
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancelNotes}>
              Cancel
            </Button>
          </div>
          {sending === 'changes_requested' ? (
            <p className="flex items-center gap-1.5 text-[12.5px] text-mute">
              <Loader2 className="size-3.5 animate-spin" /> Sending…
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="mt-2 rounded-[8px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[13px] text-[#8f3220]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
