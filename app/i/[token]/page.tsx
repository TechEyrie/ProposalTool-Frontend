'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, Loader2 } from 'lucide-react';
import { BrandMark } from '@/components/brand';
import { IntakeForm } from '@/components/document/intake-form';
import { DocPages, type CanvasActions } from '@/components/document/doc-pages';
import type { PatchFn } from '@/components/document/block-view';
import { API_BASE } from '@/lib/api';
import { buildProposalDoc, emptyAnswers, type IntakeAnswers } from '@/lib/document/intake';
import { TEMPLATES, templateById, type TemplateId } from '@/lib/document/templates';

type LinkPayload = {
  templateId: string;
  purpose: string;
  label: string;
  studio: { name: string };
  expiresAt: string | null;
  submitted: boolean;
};

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

function asTemplateId(value: string): TemplateId {
  return TEMPLATES.some((template) => template.id === value) ? (value as TemplateId) : 'service';
}

/**
 * The client's side: a branded form with a live preview of the proposal being
 * written. No account, no editor — just answers.
 */
export default function IntakePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const [status, setStatus] = useState<'loading' | 'error' | 'ready' | 'done' | 'already'>('loading');
  const [data, setData] = useState<LinkPayload | null>(null);
  const [answers, setAnswers] = useState<IntakeAnswers>(() => emptyAnswers());
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [website, setWebsite] = useState('');
  const [draft, setDraft] = useState<'none' | 'restored' | 'saved'>('none');
  const draftKey = `ps-intake:${token}`;

  // A questionnaire is longer than one sitting: a wrong tab, a phone call or a
  // reload should not cost the client their answers. The draft stays on this
  // device and is removed the moment the form is actually sent.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(draftKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<IntakeAnswers>;
      if (parsed && typeof parsed === 'object') {
        setAnswers((current) => ({ ...current, ...parsed }));
        setDraft('restored');
      }
    } catch {
      // A corrupted draft is not worth blocking the form over.
    }
  }, [draftKey]);

  useEffect(() => {
    if (!token || status === 'done' || status === 'already') return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(answers));
        setDraft((current) => (current === 'restored' ? 'restored' : 'saved'));
      } catch {
        // Private mode can refuse storage; the form still works without it.
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [answers, draftKey, status, token]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/public/intake/${encodeURIComponent(token)}`, {
          credentials: 'omit',
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('unavailable');
        const payload = (await res.json()) as LinkPayload;
        if (cancelled) return;
        setData(payload);
        setStatus(payload.submitted ? 'already' : 'ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const templateId = data ? asTemplateId(data.templateId) : 'service';
  const template = templateById(templateId);
  const preview = useMemo(() => buildProposalDoc(templateId, answers), [answers, templateId]);

  async function submit() {
    setSending(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/public/intake/${encodeURIComponent(token)}`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, website }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? 'That could not be sent.');
      }
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // nothing to clean up
      }
      setStatus('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That could not be sent.');
    } finally {
      setSending(false);
    }
  }

  const ready = Boolean((answers.clientName ?? '').trim() && (answers.projectTitle ?? '').trim());

  return (
    <main className="min-h-dvh bg-paper">
      <header className="border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1040px] items-center gap-2 px-5 py-3">
          <BrandMark size={26} className="text-accent" />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-medium text-ink">
              {data?.studio.name || 'Proposal Studio'}
            </p>
            <p className="text-[12px] text-mute">Project questionnaire</p>
          </div>
          <span className="ml-auto rounded-full border border-line px-2 py-0.5 text-[12px] text-mute">
            {template.name}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-[1040px] px-5 py-8">
        {status === 'loading' ? (
          <p className="flex items-center gap-2 py-24 text-[13px] text-mute">
            <Loader2 className="size-4 animate-spin" /> Opening the form…
          </p>
        ) : null}

        {status === 'error' ? (
          <div className="mx-auto max-w-md rounded-[12px] border border-line bg-paper px-5 py-8 text-center">
            <p className="font-display text-[22px] text-ink">This link is not available.</p>
            <p className="mt-2 text-[13px] text-mute">
              It may have expired or been withdrawn. Ask your studio for a fresh one.
            </p>
          </div>
        ) : null}

        {status === 'already' ? (
          <div className="mx-auto max-w-md rounded-[12px] border border-line bg-paper px-5 py-8 text-center">
            <span className="mx-auto grid size-10 place-items-center rounded-full bg-sage/10 text-sage">
              <Check className="size-5" />
            </span>
            <p className="mt-3 font-display text-[22px] text-ink">Already sent — thank you.</p>
            <p className="mt-2 text-[13px] text-mute">
              Your studio has the answers and will follow up with the proposal.
            </p>
          </div>
        ) : null}

        {status === 'done' ? (
          <div className="mx-auto max-w-md rounded-[12px] border border-line bg-paper px-5 py-8 text-center">
            <span className="mx-auto grid size-10 place-items-center rounded-full bg-sage/10 text-sage">
              <Check className="size-5" />
            </span>
            <p className="mt-3 font-display text-[22px] text-ink">Sent. Thank you.</p>
            <p className="mt-2 text-[13px] text-mute">
              {data?.studio.name || 'Your studio'} has your answers and will send the finished proposal.
            </p>
          </div>
        ) : null}

        {status === 'ready' ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-mute">
                {data?.studio.name || 'Your studio'}
              </p>
              <h1 className="mt-1.5 font-display text-[30px] leading-tight text-ink">
                Tell us about the project
              </h1>
              <p className="mt-1 max-w-[560px] text-[13.5px] leading-relaxed text-ink-soft">
                Answer in your own words. These answers become the first draft of your proposal — your
                studio will refine it before sending.
              </p>

              <div className="mt-6 rounded-[12px] border border-line bg-paper p-4">
                <IntakeForm answers={answers} onChange={(patch) => setAnswers((current) => ({ ...current, ...patch }))} />

                {/* Honeypot: hidden from people, irresistible to bots. */}
                <label className="sr-only" aria-hidden>
                  Website
                  <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </label>

                {error ? (
                  <p className="mt-4 rounded-[8px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12.5px] text-[#8f3220]">
                    {error}
                  </p>
                ) : null}

                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={submit}
                    disabled={sending || !ready}
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-accent px-5 text-[14px] font-medium text-paper transition hover:bg-accent-hover disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="size-4 animate-spin" /> : null}
                    Send to the studio
                  </button>
                  {!ready ? (
                    <span className="text-[12.5px] text-mute">Client name and project title are required.</span>
                  ) : (
                    <span className="text-[12.5px] text-mute">
                      {draft === 'restored'
                        ? 'Draft restored on this device.'
                        : draft === 'saved'
                          ? 'Draft saved on this device.'
                          : 'Answers are kept in this browser until you send them.'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <aside className="hidden lg:block">
              <div className="sticky top-6">
                <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.16em] text-mute">
                  Your proposal, as you type
                </p>
                <div className="max-h-[70vh] overflow-y-auto rounded-[10px] bg-desk/40 p-2">
                  <DocPages doc={preview} editing={false} zoom={0.42} onPatch={NO_PATCH} actions={NO_ACTIONS} />
                </div>
              </div>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
