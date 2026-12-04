'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

type State = 'working' | 'done' | 'failed';

function VerifyInner() {
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<State>('working');
  const [message, setMessage] = useState('Confirming your email…');

  useEffect(() => {
    if (!token) {
      setState('failed');
      setMessage('This link is missing its token.');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await api('/auth/verify', { method: 'POST', body: { token } });
        // Verifying also starts a session, so drop the cached "signed out"
        // answer before the workspace gate reads it.
        await queryClient.invalidateQueries();
        if (!cancelled) {
          setState('done');
          setMessage('Your email is confirmed. You are signed in.');
        }
      } catch (err) {
        if (!cancelled) {
          setState('failed');
          setMessage((err as ApiError).message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, queryClient]);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-[12px] border border-line bg-desk/40 p-4">
        {state === 'working' ? (
          <Loader2 className="mt-0.5 size-4 animate-spin text-mute" />
        ) : state === 'done' ? (
          <CheckCircle2 className="mt-0.5 size-4 text-sage" />
        ) : (
          <CircleAlert className="mt-0.5 size-4 text-[#8f3220]" />
        )}
        <p className="text-[13px] leading-relaxed text-ink-soft">{message}</p>
      </div>

      {state === 'done' ? (
        <div className="space-y-4">
          <Button size="lg" className="w-full" onClick={() => router.replace('/dashboard')}>
            Go to your workspace
          </Button>
          <p className="text-center text-[12.5px] text-mute">
            Not signed in?{' '}
            <Link href="/login" className="font-medium text-accent hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      ) : null}

      {state === 'failed' ? (
        <Link href="/login" className="inline-block text-[13px] font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      ) : null}
    </div>
  );
}

export default function VerifyPage() {
  return (
    <AuthLayout title="Confirming your email." subtitle="This keeps your workspace recoverable.">
      <Suspense fallback={<div className="h-[120px]" />}>
        <VerifyInner />
      </Suspense>
    </AuthLayout>
  );
}
