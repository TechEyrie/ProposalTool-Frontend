'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  ArrowRight,
  CircleAlert,
  FileText,
  Mail,
  MailPlus,
  MessageSquare,
  Plus,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  buttonClass,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  SectionHeading,
  Select,
  Spinner,
  relativeTime,
  useToast,
} from '@/components/ui';
import { ProposalActivity, type ProposalReview, type ProposalShare } from '@/components/document/proposal-activity';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { ROLE_HINT, ROLE_LABEL, type Role, type WorkspaceDetail } from '@/lib/types';

export default function DashboardPage() {
  const { active, me } = useActiveWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);

  const detail = useQuery<WorkspaceDetail, ApiError>({
    queryKey: ['workspace', active?.id],
    queryFn: () => api<WorkspaceDetail>(`/workspaces/${active!.id}`),
    enabled: Boolean(active?.id),
  });

  const proposals = useQuery<{ proposals: ProposalRow[]; total: number }, ApiError>({
    queryKey: ['proposals', active?.id],
    queryFn: () =>
      api<{ proposals: ProposalRow[]; total: number }>(
        `/workspaces/${active!.id}/proposals?limit=6`,
      ),
    enabled: Boolean(active?.id),
  });

  const stats = useQuery<WorkspaceStats, ApiError>({
    queryKey: ['stats', active?.id],
    queryFn: () => api<WorkspaceStats>(`/workspaces/${active!.id}/stats`),
    enabled: Boolean(active?.id),
  });

  const activity = useQuery<{ activity: ActivityRow[] }, ApiError>({
    queryKey: ['activity', active?.id],
    queryFn: () => api<{ activity: ActivityRow[] }>(`/workspaces/${active!.id}/activity`),
    enabled: Boolean(active?.id),
  });

  const canManage = active ? active.role === 'owner' || active.role === 'admin' : false;
  const canEdit = Boolean(active && (active.role === 'owner' || active.role === 'admin' || active.role === 'editor'));
  const members = detail.data?.members ?? [];
  const invites = detail.data?.invites ?? [];
  const allProposals = proposals.data?.proposals ?? [];
  const recent = allProposals.slice(0, 4);
  const latest = allProposals[0];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['workspace', active?.id] });

  const changeRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: Role }) =>
      api(`/workspaces/${active!.id}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    onSuccess: async () => {
      await invalidate();
      toast.push('Role updated.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const removeMember = useMutation({
    mutationFn: (memberId: string) =>
      api(`/workspaces/${active!.id}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidate();
      toast.push('Member removed.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const revokeInvite = useMutation({
    mutationFn: (inviteId: string) =>
      api(`/workspaces/${active!.id}/invites/${inviteId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidate();
      toast.push('Invitation revoked.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  if (!active) {
    return (
      <div className="mx-auto max-w-xl py-20 text-center">
        <p className="font-display text-[26px] text-ink">No workspace yet.</p>
        <p className="mt-2 text-[13.5px] text-mute">Create one from the switcher on the left to get started.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-mute">Workspace</p>
          <h1 className="mt-1.5 font-display text-[30px] leading-tight text-ink">{active.name}</h1>
          <p className="mt-1 text-[13.5px] text-ink-soft">
            {detail.data ? `${members.length} member${members.length === 1 ? '' : 's'}` : 'Loading…'} ·{' '}
            {ROLE_LABEL[active.role]} access
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/proposals?new=1" className={buttonClass()}>
              <Plus className="size-4" />
              New proposal
            </Link>
            {canManage ? (
              <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)}>
                Invite people
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<FileText className="size-4" />}
          label="Proposals"
          value={proposals.data ? String(proposals.data.total) : '—'}
          note={latest ? `Last edited ${relativeTime(latest.updatedAt)}` : 'Nothing written yet'}
        />
        <StatCard
          icon={<MessageSquare className="size-4" />}
          label="Changes requested"
          value={stats.data ? String(stats.data.changesRequested) : '—'}
          note={
            (stats.data?.changesRequested ?? 0) > 0
              ? 'Changes requested — open the proposal'
              : 'No changes requested'
          }
        />
        <StatCard
          icon={<Trophy className="size-4" />}
          label="Win rate"
          value={stats.data?.winRate != null ? `${stats.data.winRate}%` : '—'}
          note={
            stats.data
              ? `${stats.data.won} won · ${stats.data.lost} lost`
              : 'Mark a proposal won or lost'
          }
        />
        <StatCard
          icon={<Users className="size-4" />}
          label="Awaiting reply"
          value={stats.data ? String(stats.data.awaitingReply) : '—'}
          note={
            stats.data?.avgDaysToVerdict == null
              ? 'No replies yet'
              : stats.data.avgDaysToVerdict < 1
                ? 'Verdicts usually come back the same day'
                : `A verdict takes about ${stats.data.avgDaysToVerdict} days`
          }
        />
      </div>

      {proposals.isPending ? (
        <div className="flex justify-center py-14">
          <Spinner className="text-mute" />
        </div>
      ) : proposals.isError ? (
        <Card className="p-5">
          <EmptyState
            icon={<CircleAlert className="size-5" />}
            title="We could not load your proposals"
            description="The server did not answer. Your work is safe — try again in a moment."
            action={
              <Button size="sm" onClick={() => proposals.refetch()}>
                Try again
              </Button>
            }
          />
        </Card>
      ) : allProposals.length === 0 ? (
        <Card className="overflow-hidden">
          <div className="border-b border-line/70 bg-desk/30 px-6 py-7">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">Start here</p>
            <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">
              Your first proposal is one page away.
            </h2>
            <p className="mt-1.5 max-w-[52ch] text-[14px] leading-relaxed text-ink-soft">
              Pick a template, answer a few questions, or bring an existing PDF. Everything lands on an
              A4 page you can edit line by line and print exactly as it looks.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/dashboard/proposals?new=1" className={buttonClass()}>
                Start from a template
              </Link>
              <Link href="/dashboard/proposals?import=1" className={buttonClass('secondary')}>
                Import a PDF
              </Link>
              <Link href="/dashboard/proposals?guided=1" className={buttonClass('ghost')}>
                Answer a guided form
              </Link>
            </div>
          </div>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-3">
            {[
              ['01', 'Pick a starting page', 'Studio templates, from a one-page quote to a full rebrand.'],
              ['02', 'Make it yours', 'Edit every line on the canvas, or ask the assistant to do it.'],
              ['03', 'Send and print', 'Share a read-only link, then export a text-selectable PDF.'],
            ].map(([step, title, body]) => (
              <div key={step}>
                <span className="font-display text-[13px] text-accent">{step}</span>
                <p className="mt-1 text-[13px] font-medium text-ink">{title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-mute">{body}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card className="p-5">
          <SectionHeading
            title="Your proposals"
            description="Pick up where you left off."
            action={
              <Link
                href="/dashboard/proposals"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
              >
                All proposals <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          <ul className="mt-3 divide-y divide-line/70">
            {recent.map((entry) => (
              <li key={entry.id}>
                <Link
                  href={`/dashboard/proposals/${entry.id}`}
                  className="flex flex-col gap-2 rounded-[8px] px-1 py-3 transition hover:bg-ink/[0.03] sm:flex-row sm:items-center sm:gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{entry.title}</p>
                    <p className="mt-0.5 truncate text-[12.5px] text-mute">
                      {entry.client || 'No client'} · edited {relativeTime(entry.updatedAt)}
                    </p>
                  </div>
                  <ProposalActivity
                    review={entry.review}
                    share={entry.share ?? null}
                    outcome={entry.outcome ?? null}
                    className="sm:shrink-0 sm:justify-end"
                  />
                  <ArrowRight className="hidden size-3.5 shrink-0 text-mute sm:block" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHeading
            title="Team"
            description="Owners and admins manage the workspace; editors write; viewers read."
            action={
              canManage ? (
                <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
                  Invite
                </Button>
              ) : null
            }
          />

          <div className="mt-4 divide-y divide-line/70">
            {detail.isPending ? (
              <div className="flex justify-center py-8">
                <Spinner className="text-mute" />
              </div>
            ) : (
              members.map((member) => (
                <div key={member.id} className="flex items-center gap-3 py-3">
                  <Avatar name={member.name} color={member.avatarColor} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-ink">
                      {member.name}
                      {member.userId === me?.id ? (
                        <span className="text-[12px] font-normal text-mute">(you)</span>
                      ) : null}
                    </p>
                    <p className="truncate text-[12px] text-mute">{member.email}</p>
                  </div>

                  {canManage && member.role !== 'owner' && member.userId !== me?.id ? (
                    <div className="flex items-center gap-1">
                      <Select
                        aria-label={`Role for ${member.name}`}
                        value={member.role}
                        onChange={(e) =>
                          changeRole.mutate({ memberId: member.id, role: e.target.value as Role })
                        }
                        className="h-8 w-[104px] py-0 text-[12px]"
                      >
                        {(['admin', 'editor', 'viewer'] as Role[]).map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </Select>
                      <button
                        onClick={() => removeMember.mutate(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="rounded-md p-1.5 text-mute transition hover:bg-[#fbeeea] hover:text-[#8f3220]"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <Badge tone={member.role === 'owner' ? 'accent' : 'neutral'}>{ROLE_LABEL[member.role]}</Badge>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="min-w-0 p-5">
          <SectionHeading title="Pending invitations" description="Links expire after seven days." />

          <div className="mt-4 space-y-2">
            {detail.isPending ? (
              <div className="flex justify-center py-6">
                <Spinner className="text-mute" />
              </div>
            ) : invites.length === 0 ? (
              <EmptyState
                icon={<Mail className="size-5" />}
                title="No open invitations"
                description="Invite a collaborator and they appear here until they accept."
              />
            ) : (
              invites.map((invite) => (
                <div
                  key={invite.id}
                  className="group flex items-center gap-2.5 rounded-[10px] border border-line bg-white/60 px-3 py-2.5"
                >
                  <MailPlus className="size-4 shrink-0 text-mute" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-ink">{invite.email}</p>
                    <p className="text-[12px] text-mute">
                      {ROLE_LABEL[invite.role]} · invited {relativeTime(invite.createdAt)}
                    </p>
                  </div>
                  {canManage ? (
                    <button
                      onClick={() => revokeInvite.mutate(invite.id)}
                      aria-label={`Revoke invitation for ${invite.email}`}
                      className="rounded-md p-1.5 text-mute opacity-0 transition group-hover:opacity-100 hover:bg-[#fbeeea] hover:text-[#8f3220]"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {canManage ? (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 w-full"
              icon={<UserPlus className="size-3.5" />}
              onClick={() => setInviteOpen(true)}
            >
              Invite by email
            </Button>
          ) : null}
        </Card>
      </div>

      <Card className="p-5">
        <SectionHeading
          title="Recent activity"
          description="The last things people did here, from the workspace audit trail."
        />
        <div className="mt-4">
          {activity.isPending ? (
            <div className="flex justify-center py-6">
              <Spinner className="text-mute" />
            </div>
          ) : (activity.data?.activity.length ?? 0) === 0 ? (
            <p className="py-4 text-[12.5px] text-mute">Nothing has happened here yet.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {activity.data?.activity.slice(0, 10).map((entry) => (
                <li key={entry.id} className="flex items-center gap-2.5 py-2 first:pt-0">
                  <span className="size-1.5 shrink-0 rounded-full bg-accent/70" aria-hidden />
                  <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                    <span className="font-medium text-ink">{activityActor(entry)}</span> {activityLabel(entry)}
                  </p>
                  <span className="shrink-0 text-[12px] text-mute">{relativeTime(entry.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} onInvited={invalidate} />
    </div>
  );
}

type ProposalRow = {
  id: string;
  title: string;
  client: string;
  updatedAt: string;
  review: ProposalReview;
  share?: ProposalShare;
  outcome?: 'won' | 'lost' | null;
};

type WorkspaceStats = {
  proposals: number;
  shared: number;
  opened: number;
  decided: number;
  approved: number;
  changesRequested: number;
  awaitingReply: number;
  won: number;
  lost: number;
  winRate: number | null;
  avgDaysToVerdict: number | null;
};

type ActivityRow = {
  id: string;
  action: string;
  actor: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

const ACTIVITY_LABEL: Record<string, string> = {
  'proposal.created': 'created a proposal',
  'proposal.archived': 'archived a proposal',
  'proposal.unarchived': 'restored a proposal',
  'proposal.restored': 'restored an earlier version',
  'proposal.shared': 'created a share link',
  'proposal.share.revoked': 'revoked a share link',
  'proposal.bulk.archive': 'archived several proposals',
  'proposal.bulk.restore': 'restored several proposals',
  'proposal.outcome': 'closed a proposal',
  'share.viewed': 'opened a shared proposal',
  'share.decided': 'answered a shared proposal',
  'share.comment': 'left a note on a shared proposal',
  'workspace.exported': 'exported the workspace data',
  'workspace.created': 'created this workspace',
  'workspace.updated': 'updated the workspace',
  'member.invited': 'invited a collaborator',
  'member.role_changed': 'changed a role',
  'member.removed': 'removed a member',
  'invite.revoked': 'revoked an invitation',
};

/** Client events have no account: the name on the note or the link is the actor. */
function activityActor(entry: ActivityRow): string {
  if (entry.actor && entry.actor !== 'System') return entry.actor;
  const name = entry.meta?.name;
  return typeof name === 'string' && name ? name : entry.actor;
}

function activityLabel(entry: ActivityRow): string {
  const known = ACTIVITY_LABEL[entry.action];
  if (known) return known;
  // Fall back to the action path so a new event still reads sensibly.
  return entry.action.split('.').slice(1).join(' ').replace(/_/g, ' ') || 'did something';
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-mute">
        {icon}
        <span className="text-[12px] font-medium uppercase tracking-[0.14em]">{label}</span>
      </div>
      <p className="mt-2.5 text-[26px] font-medium tabular-nums leading-none tracking-[-0.02em] text-ink">
        {value}
      </p>
      <p className="mt-1.5 text-[12.5px] text-mute">{note}</p>
    </Card>
  );
}

function InviteModal({
  open,
  onClose,
  onInvited,
}: {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
}) {
  const { active } = useActiveWorkspace();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const [error, setError] = useState('');
  const [devLink, setDevLink] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: () =>
      api<{ devInviteUrl?: string }>(`/workspaces/${active!.id}/invites`, {
        method: 'POST',
        body: { email, role },
      }),
    onSuccess: (data) => {
      toast.push(`Invitation sent to ${email}.`, 'success');
      setDevLink(data.devInviteUrl ?? null);
      setEmail('');
      setError('');
      onInvited();
      if (!data.devInviteUrl) onClose();
    },
    onError: (err) => {
      const apiErr = err as ApiError;
      setError(apiErr.message);
    },
  });

  return (
    <Modal
      open={open}
      onClose={() => {
        setDevLink(null);
        onClose();
      }}
      title="Invite to workspace"
      description="They get an email link. Roles decide what they can change."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Done
          </Button>
          <Button
            size="sm"
            loading={invite.isPending}
            disabled={!email.includes('@')}
            onClick={() => invite.mutate()}
          >
            Send invitation
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="Email address" htmlFor="invite-email" error={error}>
          <Input
            id="invite-email"
            type="email"
            autoFocus
            placeholder="teammate@studio.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError('');
            }}
          />
        </Field>

        <Field label="Role" htmlFor="invite-role" hint={ROLE_HINT[role]}>
          <Select id="invite-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </Select>
        </Field>

        {devLink ? (
          <div className="rounded-[10px] border border-line bg-desk/40 p-3">
            <p className="text-[12px] font-medium uppercase tracking-wide text-mute">Development link</p>
            <a
              href={devLink}
              className="mt-1 block break-all text-[12px] text-accent underline-offset-2 hover:underline"
            >
              {devLink}
            </a>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
