import type { Metadata } from 'next';

export const metadata: Metadata = {
  // The root template is not applied to nested layout titles, so this one is
  // written out in full.
  title: 'Proposals — Proposal Studio',
};

export default function ProposalsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
