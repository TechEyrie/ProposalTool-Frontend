'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api<{ devResetUrl?: string }>('/auth/forgot', {
        method: 'POST',
        body: { email },
      });
      setDevResetUrl(res.devResetUrl ?? null);
      setSent(true);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password."
      subtitle="We will send a one-time link that expires in an hour."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline">
          <ArrowLeft className="size-3.5" />
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <div className="rounded-[12px] border border-line bg-desk/40 p-4">
            <div className="flex items-center gap-2 text-sage">
              <MailCheck className="size-4" />
              <p className="text-[13px] font-medium text-ink">Reset link ready</p>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
              If an account exists for <span className="font-medium text-ink">{email}</span>, its reset link is
              shown below — no mail provider is connected yet.
            </p>
            {devResetUrl ? (
              <a
                href={devResetUrl}
                className="mt-3 block break-all rounded-[8px] bg-paper px-3 py-2 text-[11.5px] text-accent underline-offset-2 hover:underline"
              >
                {devResetUrl}
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email" error={error}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              required
              placeholder="you@studio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
