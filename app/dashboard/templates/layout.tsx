import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Templates — Proposal Studio',
};

export default function TemplatesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
