'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, PasswordInput, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setFormError('');

    if (password !== confirm) {
      setErrors({ confirm: 'Passwords do not match.' });
      return;
    }

    setLoading(true);
    try {
      await api('/auth/reset', { method: 'POST', body: { token, password } });
      toast.push('Password updated. Sign in with the new one.', 'success');
      router.replace('/login');
    } catch (err) {
      const apiErr = err as ApiError;
      setErrors(apiErr.fields ?? {});
      setFormError(apiErr.message);
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <p className="rounded-[10px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[13px] text-[#8f3220]">
          This link is missing its token. Request a new one.
        </p>
        <Link
          href="/forgot"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
        >
          Request a reset link
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="New password" htmlFor="password" error={errors.password} hint="10+ characters">
        <PasswordInput
          id="password"
          autoComplete="new-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={errors.confirm}>
        <PasswordInput
          id="confirm"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>

      {formError ? (
        <p role="alert" className="rounded-[9px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12.5px] text-[#8f3220]">
          {formError}
        </p>
      ) : null}

      <Button type="submit" size="lg" loading={loading} className="w-full">
        Update password
        {!loading ? <ArrowRight className="size-4" /> : null}
      </Button>
    </form>
  );
}

export default function ResetPage() {
  return (
    <AuthLayout title="Choose a new password." subtitle="This link works once. All other devices will be signed out.">
      <Suspense fallback={<div className="h-[220px]" />}>
        <ResetForm />
      </Suspense>
    </AuthLayout>
  );
}
