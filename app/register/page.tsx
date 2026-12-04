'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MailCheck } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, PasswordInput, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [devLink, setDevLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setErrors({});
    setFormError('');

    try {
      const res = await api<{ devVerificationUrl?: string }>('/auth/register', {
        method: 'POST',
        body: { name, email, password },
      });
      await queryClient.invalidateQueries();
      toast.push('Workspace created. Welcome aboard.', 'success');
      if (res.devVerificationUrl) {
        setDevLink(res.devVerificationUrl);
        setLoading(false);
        return;
      }
      router.replace(nextPath());
    } catch (err) {
      const apiErr = err as ApiError;
      setErrors(apiErr.fields ?? {});
      setFormError(apiErr.message);
      setLoading(false);
    }
  }

  function nextPath(): string {
    if (typeof window === 'undefined') return '/dashboard';
    const next = new URLSearchParams(window.location.search).get('next');
    return next && next.startsWith('/') ? next : '/dashboard';
  }

  if (devLink) {
    return (
      <AuthLayout
        title="One more step."
        subtitle="No mail provider is connected yet, so your confirmation link is shown here directly."
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-line bg-desk/40 p-4">
            <div className="flex items-center gap-2 text-accent">
              <MailCheck className="size-4" />
              <p className="text-[13px] font-medium text-ink">Development mode</p>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
              Open the link to confirm your email. It also lands in the API log.
            </p>
            <a
              href={devLink}
              className="mt-3 block break-all rounded-[8px] bg-paper px-3 py-2 text-[11.5px] text-accent underline-offset-2 hover:underline"
            >
              {devLink}
            </a>
          </div>
          <Button size="lg" className="w-full" onClick={() => router.replace(nextPath())}>
            Continue to dashboard
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Start your first proposal."
      subtitle="You get your own workspace immediately. Invite the team when you are ready."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Your name" htmlFor="name" error={errors.name}>
          <Input
            id="name"
            autoComplete="name"
            autoFocus
            required
            placeholder="Ada Marlowe"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <Field label="Work email" htmlFor="email" error={errors.email}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@studio.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password}
          hint="10+ characters, one number or symbol"
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            required
            placeholder="••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        {formError ? (
          <p
            role="alert"
            className="rounded-[9px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12.5px] text-[#8f3220]"
          >
            {formError}
          </p>
        ) : null}

        <Button type="submit" size="lg" loading={loading} className="w-full">
          Create account
          {!loading ? <ArrowRight className="size-4" /> : null}
        </Button>

        <p className="text-center text-[11.5px] leading-relaxed text-mute">
          By continuing you agree to keep client data where it belongs: in your workspace.
        </p>
      </form>
    </AuthLayout>
  );
}
