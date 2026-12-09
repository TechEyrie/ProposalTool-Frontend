import clsx from 'clsx';
import { Eye, Link2 } from 'lucide-react';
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
} | null;

/**
 * The client's answer and the share activity of one proposal, as small chips.
 * Used on the dashboard list and on the proposal cards.
 */
export function ProposalActivity({
  review,
  share,
  className,
}: {
  review: ProposalReview;
  share: ProposalShare;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-wrap items-center gap-1.5', className)}>
      {review ? (
        <span
          className={clsx(
            'rounded-full px-2 py-0.5 text-[12px] font-medium',
            review.outcome === 'approved' ? 'bg-sage/10 text-sage' : 'bg-amber/10 text-amber',
          )}
          title={review.feedback || undefined}
        >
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
    </div>
  );
}
