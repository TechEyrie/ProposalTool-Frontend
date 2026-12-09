import Link from 'next/link';
import { ArrowRight, FileDown, MousePointerClick, Sparkles, Undo2 } from 'lucide-react';
import { Wordmark } from '@/components/brand';

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <nav className="hidden items-center gap-7 text-[13.5px] text-ink-soft sm:flex">
            <a href="#how" className="transition hover:text-ink">
              How it works
            </a>
            <a href="#pdf" className="transition hover:text-ink">
              PDF native
            </a>
            <a href="#teams" className="transition hover:text-ink">
              Teams
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-[9px] px-3.5 py-2 text-[13.5px] font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-ink px-3.5 py-2 text-[13.5px] font-medium text-paper transition hover:bg-[#26282d]"
            >
              Start free
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-16 sm:pt-24">
          <div className="grid items-center gap-12 lg:grid-cols-[440px_1fr]">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/60 px-3 py-1 text-[12px] font-medium uppercase tracking-[0.14em] text-mute">
                <Sparkles className="size-3 text-accent" />
                PDF-native proposals
              </span>
              <h1 className="mt-5 font-display text-[44px] leading-[1.05] tracking-[-0.03em] text-ink sm:text-[52px]">
                The proposal writes itself.
                <span className="text-mute"> You just approve it.</span>
              </h1>
              <p className="mt-5 max-w-[46ch] text-[15.5px] leading-relaxed text-ink-soft">
                Talk it through in the panel on the left — scope, dates, pricing, the tone you want. Watch it land
                on a real A4 page on the right. Export a print-ready PDF you cannot tell from a designer's file.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center gap-2 rounded-[12px] bg-accent px-6 text-[15px] font-medium text-paper shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_10px_24px_-12px_rgba(180,67,46,0.85)] transition hover:bg-accent-hover"
                >
                  Write my first proposal
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center rounded-[12px] border border-line bg-white/60 px-5 text-[14.5px] font-medium text-ink transition hover:border-mute/50"
                >
                  I already have an account
                </Link>
              </div>
              <p className="mt-4 text-[12.5px] text-mute">
                Free to start · No card · Your documents stay yours
              </p>
            </div>

            <ProductMock />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-px overflow-hidden rounded-[18px] border border-line bg-line sm:grid-cols-3">
          {[
            {
              icon: <MousePointerClick className="size-4" />,
              title: 'Say it once',
              body: '“A six-page rebrand proposal for Nordwell, twelve grand, three phases, confident but warm.” That is the whole briefing.',
            },
            {
              icon: <Sparkles className="size-4" />,
              title: 'Watch it land',
              body: 'Blocks appear on the page as they are written — covers, pricing tables, timelines. Nothing is invented silently.',
            },
            {
              icon: <FileDown className="size-4" />,
              title: 'Print the real thing',
              body: 'Export uses the page you are already looking at. Text stays selectable, margins stay exact, page count matches.',
            },
          ].map((item, index) => (
            <div key={item.title} className="bg-paper p-7">
              <div className="flex items-center gap-2 text-accent">
                {item.icon}
                <span className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">
                  Step {index + 1}
                </span>
              </div>
              <h3 className="mt-4 font-display text-[21px] text-ink">{item.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PDF promise */}
      <section id="pdf" className="border-y border-line bg-desk/40">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[34px] leading-tight text-ink">
              One document format. Done properly.
            </h2>
            <p className="mt-4 max-w-[52ch] text-[14.5px] leading-relaxed text-ink-soft">
              Import a PDF and it becomes editable structure — headings, lists, tables. Export and you get the same
              pages back, vector text and all. There is no HTML-to-PDF conversion step, so there is nothing to drift.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                'A4 pagination measured at real content width',
                'Pricing tables split by row, never mid-row',
                'Signatures stay with their heading',
                'PDFs are generated on demand and never stored',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-[13.5px] text-ink-soft">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[16px] border border-line bg-paper p-6 shadow-lift">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">Coming from a PDF?</p>
            <p className="mt-3 font-display text-[22px] text-ink">Drop it in, keep the words.</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
              You review what was understood before anything is saved — original page on the left, editable blocks
              on the right. Nothing is silently mangled.
            </p>
            <div className="mt-5 flex items-center gap-2 rounded-[10px] border border-dashed border-line bg-desk/40 px-4 py-3 text-[12.5px] text-mute">
              <FileDown className="size-4" />
              nordwell-proposal.pdf · 6 pages
            </div>
          </div>
        </div>
      </section>

      {/* Teams */}
      <section id="teams" className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-6 sm:grid-cols-3">
          {[
            {
              title: 'Workspaces',
              body: 'Separate clients, separate spaces. Invite the team with owner, admin, editor or viewer roles.',
            },
            {
              title: 'Nothing lost',
              body: 'Every AI turn is one change set. Undo the whole thing, or one block inside it.',
            },
            {
              title: 'Share safely',
              body: 'Send a read-only link with an optional password and expiry, then revoke it whenever you like.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-[16px] border border-line bg-paper p-6">
              <h3 className="text-[15px] font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{item.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center rounded-[20px] border border-line bg-rail px-6 py-14 text-center">
          <h2 className="max-w-[24ch] font-display text-[32px] leading-tight text-paper">
            Write the next one in four minutes.
          </h2>
          <p className="mt-3 max-w-[44ch] text-[14px] text-paper/60">
            Start with an empty page, or drop in the proposal you already sent.
          </p>
          <Link
            href="/register"
            className="mt-7 inline-flex h-11 items-center gap-2 rounded-[11px] bg-paper px-5 text-[14.5px] font-medium text-ink transition hover:bg-white"
          >
            Create a workspace
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-[12.5px] text-mute sm:flex-row">
          <Wordmark />
          <p className="flex items-center gap-2">
            <Undo2 className="size-3.5" />
            Built for people who send proposals, not slide decks.
          </p>
        </div>
      </footer>
    </div>
  );
}

function ProductMock() {
  return (
    <div className="animate-fade-up" aria-hidden="true">
      <div className="overflow-hidden rounded-[18px] border border-line bg-desk shadow-paper">
        <div className="flex items-center gap-1.5 border-b border-line/80 bg-paper/70 px-4 py-2.5">
          <span className="size-2 rounded-full bg-[#D9A79B]" />
          <span className="size-2 rounded-full bg-[#D9C6A0]" />
          <span className="size-2 rounded-full bg-[#A9C4B3]" />
          <span className="ml-3 text-[12px] text-mute">Nordwell — rebrand proposal</span>
          <span className="ml-auto rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-[#8f3220]">
            Saved
          </span>
        </div>

        <div className="grid grid-cols-[158px_1fr] sm:grid-cols-[190px_1fr]">
          {/* Chat rail */}
          <div className="bg-rail p-3">
            <div className="space-y-2.5">
              <div className="rounded-[8px] rounded-bl-[2px] bg-white/[0.07] px-2.5 py-2">
                <p className="text-[10px] leading-relaxed text-paper/80">
                  Rebrand proposal for Nordwell, 6 pages, 12k, confident tone.
                </p>
              </div>
              <div className="rounded-[8px] rounded-bl-[2px] bg-white/[0.07] px-2.5 py-2">
                <p className="text-[10px] leading-relaxed text-paper/80">
                  Add a three-tier pricing table under scope.
                </p>
              </div>
              <div className="rounded-[8px] border border-accent/40 bg-accent/15 px-2.5 py-2">
                <p className="text-[9px] font-medium uppercase tracking-wide text-[#E9B5A5]">Page updated</p>
                <p className="mt-1 text-[10px] leading-relaxed text-paper/75">Pricing table · 3 tiers</p>
                <p className="mt-1.5 text-[9px] text-paper/40">Undo this change</p>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <span className="h-1 w-1 animate-pulse rounded-full bg-[#8BC7A8]" />
                <span className="text-[9px] text-paper/45">Writing page 3…</span>
              </div>
            </div>
          </div>

          {/* Paper */}
          <div className="relative p-3 sm:p-5">
            <div className="mx-auto max-w-[260px] rounded-[3px] bg-paper p-4 shadow-[0_10px_24px_-14px_rgba(23,24,27,0.5)]">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <span className="text-[7px] font-medium uppercase tracking-[0.2em] text-mute">Nordwell</span>
                <span className="text-[7px] text-mute">March 2026</span>
              </div>
              <h3 className="mt-3 font-display text-[17px] leading-[1.2] text-ink">
                A brand that earns its second decade.
              </h3>
              <p className="mt-2 text-[7.5px] leading-relaxed text-ink-soft">
                Prepared for the Nordwell leadership team by Studio Marrow.
              </p>
              <div className="mt-3 space-y-1">
                <div className="h-[2.5px] w-full rounded-full bg-ink/10" />
                <div className="h-[2.5px] w-[94%] rounded-full bg-ink/10" />
                <div className="h-[2.5px] w-[88%] rounded-full bg-ink/10" />
                <div className="h-[2.5px] w-[91%] rounded-full bg-ink/10" />
              </div>
              <div className="mt-3 overflow-hidden rounded-[2px] border border-line">
                <div className="flex justify-between bg-desk/70 px-2 py-1 text-[6.5px] font-medium uppercase tracking-wide text-mute">
                  <span>Phase</span>
                  <span>Investment</span>
                </div>
                {[
                  ['Discovery', '$3,000'],
                  ['System', '$6,400'],
                  ['Build', '$2,600'],
                ].map(([a, b], i) => (
                  <div
                    key={a}
                    className={`flex justify-between px-2 py-1 text-[7px] text-ink-soft ${
                      i === 1 ? 'bg-accent/[0.06]' : ''
                    }`}
                  >
                    <span>{a}</span>
                    <span className="font-medium text-ink">{b}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2.5 text-[6.5px] text-mute">Page 2 of 6</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
