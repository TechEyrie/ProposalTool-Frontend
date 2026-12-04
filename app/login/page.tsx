'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, PasswordInput, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const next = params.get('next') || '/dashboard';

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setErrors({});
    setFormError('');

    try {
      await api('/auth/login', { method: 'POST', body: { email, password } });
      await queryClient.invalidateQueries();
      toast.push('Welcome back.', 'success');
      router.replace(next);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrors(apiErr.fields ?? {});
      setFormError(apiErr.message);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Email" htmlFor="email" error={errors.email}>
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

      <Field
        label="Password"
        htmlFor="password"
        error={errors.password}
        hint={
          <Link href="/forgot" className="text-accent underline-offset-2 hover:underline">
            Forgot?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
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
        Sign in
        {!loading ? <ArrowRight className="size-4" /> : null}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthLayout
      title="Welcome back."
      subtitle="Pick up where the last page ended."
      footer={
        <>
          New here?{' '}
          <Link href="/register" className="font-medium text-accent underline-offset-2 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="h-[248px]" />}>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
