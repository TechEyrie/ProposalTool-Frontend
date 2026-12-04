import type { Metadata } from 'next';
import { ShareView } from './share-view';

export const metadata: Metadata = {
  title: 'Shared proposal',
  robots: { index: false, follow: false, nocache: true },
};

export default async function SharedProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ShareView token={token} />;
}
