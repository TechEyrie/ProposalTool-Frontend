'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2, CircleAlert } from 'lucide-react';
import { Wordmark } from '@/components/brand';
import { Badge, Button, Card, Spinner, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useIsAuthed } from '@/lib/auth';
import { ROLE_LABEL, type InvitePreview } from '@/lib/types';

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { isAuthed, isPending } = useIsAuthed();
  const [error, setError] = useState('');

  const preview = useQuery<InvitePreview, ApiError>({
    queryKey: ['invite-preview', token],
    queryFn: () => api<InvitePreview>(`/invites/preview?token=${encodeURIComponent(token)}`),
    enabled: token.length > 10,
  });

  const accept = useMutation({
    mutationFn: () => api<{ workspaceId: string }>('/invites/accept', { method: 'POST', body: { token } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.push('Invitation accepted.', 'success');
      router.replace('/dashboard');
    },
    onError: (err) => setError((err as ApiError).message),
  });

  const next = `/invite/${token}`;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center texture-desk px-5 py-12">
      <div className="w-full max-w-[440px] animate-fade-up">
        <div className="mb-6 flex justify-center">
          <Link href="/" className="rounded-md">
            <Wordmark />
          </Link>
        </div>

        <Card className="p-6 shadow-paper">
          {preview.isPending || isPending ? (
            <div className="flex flex-col items-center gap-3 py-10">
              <Spinner className="text-mute" />
              <p className="text-[12.5px] text-mute">Checking this invitation…</p>
            </div>
          ) : preview.data?.valid === false || preview.error ? (
            <div className="py-6 text-center">
              <CircleAlert className="mx-auto size-6 text-[#8f3220]" />
              <h1 className="mt-3 font-display text-[24px] text-ink">This invitation is no longer valid.</h1>
              <p className="mt-2 text-[13px] leading-relaxed text-mute">
                It may have expired or been revoked. Ask a workspace admin for a new link.
              </p>
              <Link
                href="/login"
                className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
              >
                Go to sign in
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : preview.data?.valid ? (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-[11px] bg-accent/10 text-accent">
                  <Building2 className="size-5" />
                </span>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-mute">Invitation</p>
                  <h1 className="font-display text-[24px] leading-tight text-ink">{preview.data.workspaceName}</h1>
                </div>
              </div>

              <div className="mt-5 space-y-2 rounded-[11px] border border-line bg-desk/40 p-3.5 text-[12.5px]">
                <div className="flex justify-between gap-3">
                  <span className="text-mute">Invited by</span>
                  <span className="font-medium text-ink">{preview.data.invitedBy}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-mute">For</span>
                  <span className="font-medium text-ink">{preview.data.email}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-mute">Role</span>
                  <Badge tone="accent">{ROLE_LABEL[preview.data.role]}</Badge>
                </div>
              </div>

              {error ? (
                <p className="mt-3 rounded-[9px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12.5px] text-[#8f3220]">
                  {error}
                </p>
              ) : null}

              {isAuthed ? (
                <Button
                  size="lg"
                  className="mt-5 w-full"
                  loading={accept.isPending}
                  onClick={() => accept.mutate()}
                >
                  Accept and open workspace
                  <ArrowRight className="size-4" />
                </Button>
              ) : (
                <div className="mt-5 space-y-2">
                  <Link href={`/register?next=${encodeURIComponent(next)}`} className="block">
                    <Button size="lg" className="w-full">
                      Create an account to join
                      <ArrowRight className="size-4" />
                    </Button>
                  </Link>
                  <Link href={`/login?next=${encodeURIComponent(next)}`} className="block">
                    <Button size="lg" variant="secondary" className="w-full">
                      I already have an account
                    </Button>
                  </Link>
                </div>
              )}

              <p className="mt-4 text-center text-[11.5px] text-mute">
                Sign in with the email address this invitation was sent to.
              </p>
            </>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
