import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Project questionnaire',
  robots: { index: false, follow: false, nocache: true },
};

export default function IntakeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
