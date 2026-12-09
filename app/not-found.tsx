import Link from 'next/link';
import { Wordmark } from '@/components/brand';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center texture-desk px-5 py-16 text-center">
      <Link href="/" className="rounded-md">
        <Wordmark />
      </Link>
      <p className="mt-10 text-[12px] font-medium uppercase tracking-[0.18em] text-mute">404</p>
      <h1 className="mt-2 font-display text-[34px] leading-tight text-ink">
        That page is not on the shelf.
      </h1>
      <p className="mt-3 max-w-[44ch] text-[14px] leading-relaxed text-mute">
        The link may be old, or the document may have moved. Nothing was lost — your proposals are in the
        workspace.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-[10px] bg-accent px-4 text-sm font-medium text-paper transition hover:bg-accent-hover"
        >
          Go to your workspace
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-[10px] border border-line bg-paper px-4 text-sm font-medium text-ink transition hover:border-mute/60"
        >
          Back to the homepage
        </Link>
      </div>
    </main>
  );
}
