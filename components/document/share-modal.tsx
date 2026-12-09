'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, Trash2 } from 'lucide-react';
import { Button, Modal, Spinner, relativeTime, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

type ShareRow = {
  id: string;
  createdAt: string;
  expiresAt: string | null;
  viewCount: number;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  /** Only editors receive this; a viewer sees the activity but no link. */
  token: string | null;
  review: {
    outcome: 'approved' | 'changes_requested';
    reviewedAt: string;
    feedback: string;
    name: string;
  } | null;
};

/** How long a link has left, in words a studio can act on. */
function expiryFor(expiresAt: string | null): { text: string; urgent: boolean } {
  if (!expiresAt) return { text: 'No expiry', urgent: false };
  const left = new Date(expiresAt).getTime() - Date.now();
  if (left <= 0) return { text: 'Expired', urgent: true };
  const days = Math.ceil(left / 86_400_000);
  if (days <= 1) return { text: 'Expires today', urgent: true };
  if (days <= 3) return { text: `Expires in ${days} days`, urgent: true };
  return {
    text: `Expires ${new Date(expiresAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`,
    urgent: false,
  };
}

const EXPIRY_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Never expires', value: null },
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
];

export function ShareModal({
  workspaceId,
  proposalId,
  canEdit,
  open,
  onClose,
}: {
  workspaceId: string;
  proposalId: string;
  canEdit: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [days, setDays] = useState<number | null>(null);
  const [created, setCreated] = useState<{ id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const shares = useQuery<{ shares: ShareRow[] }, ApiError>({
    queryKey: ['shares', workspaceId, proposalId],
    queryFn: () => api(`/workspaces/${workspaceId}/proposals/${proposalId}/shares`),
    enabled: open,
    retry: false,
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ share: { id: string; token: string } }>(
        `/workspaces/${workspaceId}/proposals/${proposalId}/shares`,
        { method: 'POST', body: { days } },
      ),
    onSuccess: async (data) => {
      const url = `${window.location.origin}/s/${data.share.token}`;
      setCreated({ id: data.share.id, url });
      setCopied(false);
      await queryClient.invalidateQueries({ queryKey: ['shares', workspaceId, proposalId] });
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        // Clipboard access can be denied; the link is on screen to copy by hand.
      }
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const revoke = useMutation({
    mutationFn: (shareId: string) =>
      api(`/workspaces/${workspaceId}/proposals/${proposalId}/shares/${shareId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['shares', workspaceId, proposalId] });
      toast.push('Link revoked. It stops working immediately.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.push('Link copied.', 'success');
    } catch {
      toast.push('Copy the link from the field instead.', 'error');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Share a read-only link"
      description="Anyone with the link can read and print this proposal. No account needed, and you can revoke it at any time."
      footer={
        <Button size="sm" variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-2 rounded-[10px] border border-line bg-desk/30 p-3">
          <label className="flex-1 text-[12px] font-medium uppercase tracking-[0.14em] text-mute">
            Expiry
            <select
              value={days === null ? 'never' : String(days)}
              onChange={(event) =>
                setDays(event.target.value === 'never' ? null : Number(event.target.value))
              }
              className="mt-1 block w-full rounded-[7px] border border-line bg-paper px-2 py-1.5 text-[12px] font-normal normal-case tracking-normal text-ink focus:border-accent/60 focus:outline-none"
            >
              {EXPIRY_OPTIONS.map((option) => (
                <option key={option.label} value={option.value === null ? 'never' : String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" loading={create.isPending} icon={<Link2 className="size-3.5" />} onClick={() => create.mutate()}>
            Create link
          </Button>
        </div>
      ) : (
        <p className="rounded-[10px] border border-dashed border-line px-3 py-2 text-[12px] text-mute">
          Only editors can create share links.
        </p>
      )}

      {created ? (
        <div className="mt-3 rounded-[10px] border border-accent/30 bg-accent/[0.06] p-3">
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#8f3220]">New link</p>
          <div className="mt-1.5 flex gap-1.5">
            <input
              readOnly
              value={created.url}
              aria-label="Share link"
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 flex-1 rounded-[7px] border border-line bg-paper px-2 py-1.5 text-[12px] text-ink"
            />
            <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => copyLink(created.url)}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="mt-1.5 text-[12px] text-mute">
            The link is private. The client can approve the proposal or ask for changes from it, and you see
            their answer here.
          </p>
        </div>
      ) : null}

      <div className="mt-4">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">Active links</p>
        {shares.isPending ? (
          <div className="flex justify-center py-6">
            <Spinner className="text-mute" />
          </div>
        ) : shares.data && shares.data.shares.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {shares.data.shares.map((share) => (
              <li
                key={share.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-line px-2.5 py-2"
              >
                <div className="min-w-0 text-[12.5px] text-mute">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink">
                    <span>
                      Created {relativeTime(share.createdAt)} ·{' '}
                      <span className="tabular-nums">{share.viewCount}</span>{' '}
                      {share.viewCount === 1 ? 'open' : 'opens'}
                    </span>
                    {share.review ? (
                      <span
                        className={
                          share.review.outcome === 'approved'
                            ? 'rounded-full bg-sage/10 px-2 py-0.5 text-[12px] font-medium text-sage'
                            : 'rounded-full bg-amber/10 px-2 py-0.5 text-[12px] font-medium text-amber'
                        }
                        title={share.review.feedback || undefined}
                      >
                        {share.review.outcome === 'approved' ? 'Approved' : 'Changes requested'}
                        {share.review.name ? ` · ${share.review.name}` : ''}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5">
                    {share.firstViewedAt
                      ? `First opened ${relativeTime(share.firstViewedAt)}`
                      : 'Not opened yet'}
                    {share.lastViewedAt ? ` · last opened ${relativeTime(share.lastViewedAt)}` : ''}
                  </p>
                  <p className="mt-0.5">
                    <span className={expiryFor(share.expiresAt).urgent ? 'font-medium text-[#8f3220]' : ''}>
                      {expiryFor(share.expiresAt).text}
                    </span>
                    {share.review ? ` · answered ${relativeTime(share.review.reviewedAt)}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {share.token ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Copy className="size-3" />}
                      onClick={() =>
                        copyLink(`${window.location.origin}/s/${share.token}`)
                      }
                    >
                      Copy
                    </Button>
                  ) : null}
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={
                        revoke.isPending && revoke.variables === share.id ? (
                          <Check className="size-3" />
                        ) : (
                          <Trash2 className="size-3" />
                        )
                      }
                      onClick={() => revoke.mutate(share.id)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] text-mute">No links yet.</p>
        )}
      </div>
    </Modal>
  );
}
