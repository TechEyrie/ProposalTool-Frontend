import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Proposal Studio — proposals written with AI, delivered as PDF',
  description:
    'Describe the proposal you need. Watch it appear on the page. Export a print-ready PDF in one click.',
  applicationName: 'Proposal Studio',
  openGraph: {
    title: 'Proposal Studio',
    description: 'Chat on the left, a live PDF page on the right. Written with AI, exported in a click.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:ital,wght@0,300..700;1,400&family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
