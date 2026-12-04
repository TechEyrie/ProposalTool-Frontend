'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BrandMark } from './brand';
import { useIsAuthed } from '@/lib/auth';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isPending, isAuthed, isSignedOut } = useIsAuthed();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isSignedOut) {
      const next = encodeURIComponent(pathname || '/dashboard');
      router.replace(`/login?next=${next}`);
    }
  }, [isSignedOut, pathname, router]);

  if (isPending) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-paper">
        <BrandMark size={34} className="animate-pulse text-accent" />
        <p className="text-[12.5px] uppercase tracking-[0.18em] text-mute">Opening your workspace</p>
      </div>
    );
  }

  if (!isAuthed) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-paper">
        <BrandMark size={30} className="text-mute" />
        <p className="text-[13px] text-mute">Taking you to sign in…</p>
      </div>
    );
  }

  return <>{children}</>;
}
