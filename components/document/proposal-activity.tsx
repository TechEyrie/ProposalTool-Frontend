import clsx from 'clsx';
import { AlertTriangle, Check, Eye, Link2, Trophy } from 'lucide-react';
import { relativeTime } from '@/components/ui';

/** The client's latest verdict on a shared proposal. */
export type ProposalReview = {
  outcome: 'approved' | 'changes_requested';
  reviewedAt: string;
  feedback: string;
  name: string;
} | null;

/** What the share links for one proposal have seen so far. */
export type ProposalShare = {
  links: number;
  activeLinks: number;
  views: number;
  sharedAt: string | null;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  /** The soonest expiry among the links that still work. */
  expiresAt?: string | null;
} | null;

/** Won or lost, once the studio closed the deal. */
export type ProposalOutcome = 'won' | 'lost' | null;

const SOON_MS = 3 * 24 * 60 * 60 * 1000;

/** "Expires in 2 days" only when that is close enough to act on. */
function expiryNote(expiresAt: string | null | undefined): string | null {
  if (!expiresAt) return null;
  const at = new Date(expiresAt).getTime();
  if (Number.isNaN(at)) return null;
  const left = at - Date.now();
  if (left <= 0) return 'Link expired';
  if (left > SOON_MS) return null;
  const days = Math.ceil(left / 86_400_000);
  return days <= 1 ? 'Link expires today' : `Link expires in ${days} days`;
}

/**
 * The client's answer and the share activity of one proposal, as small chips.
 * Used on the dashboard list and on the proposal cards.
 */
export function ProposalActivity({
  review,
  share,
  outcome,
  className,
}: {
  review: ProposalReview;
  share: ProposalShare;
  outcome?: ProposalOutcome;
  className?: string;
}) {
  const expiry = expiryNote(share?.expiresAt);
  const expired = Boolean(share?.expiresAt) && new Date(share!.expiresAt!).getTime() <= Date.now();

  return (
    <div className={clsx('flex flex-wrap items-center gap-1.5', className)}>
      {outcome ? (
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium',
            outcome === 'won' ? 'bg-sage/15 text-sage' : 'bg-ink/[0.07] text-mute',
          )}
        >
          <Trophy className="size-3" />
          {outcome === 'won' ? 'Won' : 'Lost'}
        </span>
      ) : null}

      {review ? (
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium',
            review.outcome === 'approved' ? 'bg-sage/10 text-sage' : 'bg-amber/10 text-amber',
          )}
          title={review.feedback || undefined}
        >
          {review.outcome === 'approved' ? <Check className="size-3" /> : null}
          {review.outcome === 'approved' ? 'Approved' : 'Changes requested'}
        </span>
      ) : null}

      <span
        className="inline-flex items-center gap-1 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[12px] text-mute"
        title={
          share
            ? `${share.links} share link${share.links === 1 ? '' : 's'}, ${share.activeLinks} still open`
            : 'No share link yet'
        }
      >
        {share ? <Eye className="size-3" /> : <Link2 className="size-3" />}
        {!share
          ? 'Not shared'
          : share.views === 0
            ? 'Shared · not opened yet'
            : `${share.views} view${share.views === 1 ? '' : 's'}${
                share.lastViewedAt ? ` · opened ${relativeTime(share.lastViewedAt)}` : ''
              }`}
      </span>

      {expiry ? (
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium',
            expired ? 'bg-[#fbeeea] text-[#8f3220]' : 'bg-amber/10 text-amber',
          )}
        >
          <AlertTriangle className="size-3" />
          {expiry}
        </span>
      ) : null}
    </div>
  );
}
