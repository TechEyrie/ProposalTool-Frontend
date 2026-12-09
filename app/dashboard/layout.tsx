import type { Metadata } from 'next';
import { AppShell } from '@/components/shell';
import { RequireAuth } from '@/components/require-auth';

export const metadata: Metadata = {
  title: 'Workspace',
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
