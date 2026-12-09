import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: {
    default: 'Proposal Studio — proposals written with AI, delivered as PDF',
    template: '%s — Proposal Studio',
  },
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
        {/*
          The document fonts. Every family in lib/document/style.ts is loaded
          here once: the page and the print clone share these stylesheets, so
          an exported PDF uses the same faces the canvas shows.
        */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:ital,wght@0,300..700;1,400&family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..600&family=Playfair+Display:ital,wght@0,400..700;1,400&family=Space+Grotesk:wght@300..700&family=Newsreader:ital,opsz,wght@0,6..72,300..600;1,6..72,300..600&family=JetBrains+Mono:wght@400;600&family=Roboto+Slab:wght@300..700&family=Source+Sans+3:ital,wght@0,300..700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
