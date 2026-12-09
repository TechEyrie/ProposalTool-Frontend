import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from './brand';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_460px]">
      {/* Form side */}
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Link href="/" className="w-fit rounded-md">
          <Wordmark />
        </Link>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[380px] animate-fade-up">
            <h1 className="font-display text-[30px] leading-[1.15] text-ink">{title}</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{subtitle}</p>
            <div className="mt-8">{children}</div>
            {footer ? <div className="mt-6 text-[13px] text-mute">{footer}</div> : null}
          </div>
        </div>

        <p className="text-[12px] text-mute">
          © {new Date().getFullYear()} Proposal Studio · Proposals in, PDFs out.
        </p>
      </div>

      {/* Editorial side */}
      <aside aria-hidden="true" className="relative hidden overflow-hidden bg-rail lg:block">
        <div className="texture-grain absolute inset-0" />
        <div
          className="absolute inset-0 opacity-[0.55]"
          style={{
            background:
              'radial-gradient(120% 80% at 10% 0%, rgba(180,67,46,0.35), transparent 55%), radial-gradient(90% 60% at 90% 100%, rgba(62,92,118,0.28), transparent 60%)',
          }}
        />
        <div className="relative flex h-full flex-col justify-between p-10">
          <p className="max-w-[26ch] font-display text-[26px] leading-[1.25] text-paper/95">
            “Say what you want. Watch it land on the page. Print it.”
          </p>

          <div className="relative">
            <div className="mx-auto w-[290px] rotate-[-1.4deg] rounded-[6px] bg-paper p-5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]">
              <p className="text-[8px] font-medium uppercase tracking-[0.22em] text-mute">Proposal</p>
              <p className="mt-2 font-display text-[19px] leading-tight text-ink">
                Brand system rebuild for Nordwell
              </p>
              <div className="mt-3 h-px w-full bg-line" />
              <div className="mt-3 space-y-1.5">
                <div className="h-[3px] w-full rounded-full bg-ink/12" />
                <div className="h-[3px] w-[92%] rounded-full bg-ink/12" />
                <div className="h-[3px] w-[76%] rounded-full bg-ink/12" />
              </div>
              <div className="mt-4 rounded-[3px] border border-line">
                <div className="flex justify-between border-b border-line bg-desk/60 px-2 py-1 text-[7px] font-medium uppercase tracking-wide text-mute">
                  <span>Scope</span>
                  <span>Investment</span>
                </div>
                {[
                  ['Discovery & audit', '$4,200'],
                  ['Design system', '$9,800'],
                  ['Build & handover', '$6,500'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between border-b border-line/70 px-2 py-1 text-[8px] text-ink-soft last:border-0"
                  >
                    <span>{label}</span>
                    <span className="font-medium text-ink">{value}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[7.5px] text-mute">Page 1 of 6 · Generated 12 seconds ago</p>
            </div>

            <div className="mx-auto mt-6 flex w-[250px] items-center gap-2 rounded-[10px] border border-white/10 bg-white/5 px-3 py-2 backdrop-blur">
              <span className="size-1.5 animate-pulse rounded-full bg-[#8BC7A8]" />
              <p className="text-[12px] text-paper/80">
                Adding a pricing table <span className="text-paper/40">·</span> 3 blocks
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-[12.5px] text-paper/60">
            {['PDF in, PDF out — no conversion drift', 'Every edit reversible', 'Workspaces, roles and share links'].map(
              (item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="size-1 rounded-full bg-accent" />
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>
      </aside>
    </div>
  );
}
