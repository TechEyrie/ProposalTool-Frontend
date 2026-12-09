'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Field, Input, Select, inputClass } from '@/components/ui';
import type { IntakeAnswers, PricingRow } from '@/lib/document/intake';

/**
 * The questions a client answers.
 *
 * One component serves the studio wizard, the editor's "update from form" and
 * the public intake page, so the same answers always mean the same thing.
 */
export function IntakeForm({
  answers,
  onChange,
  disabled,
  compact,
}: {
  answers: IntakeAnswers;
  onChange: (patch: Partial<IntakeAnswers>) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const pricing = answers.pricing ?? [];

  const setRow = (index: number, patch: Partial<PricingRow>) => {
    const next = pricing.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row));
    onChange({ pricing: next });
  };

  const addRow = () => onChange({ pricing: [...pricing, { item: '', qty: '1', price: '' }] });
  const removeRow = (index: number) => onChange({ pricing: pricing.filter((_, i) => i !== index) });

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <section className="space-y-3">
        <SectionTitle>Client & project</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Client name" htmlFor="intake-client">
            <Input
              id="intake-client"
              value={answers.clientName ?? ''}
              disabled={disabled}
              placeholder="Nordwell"
              autoComplete="organization"
              onChange={(event) => onChange({ clientName: event.target.value })}
            />
          </Field>
          <Field label="Project title" htmlFor="intake-project">
            <Input
              id="intake-project"
              value={answers.projectTitle ?? ''}
              disabled={disabled}
              placeholder="Website design & development"
              onChange={(event) => onChange({ projectTitle: event.target.value })}
            />
          </Field>
        </div>

        <Field
          label="What is this project, in a paragraph?"
          htmlFor="intake-summary"
          hint="Becomes the introduction"
        >
          <textarea
            id="intake-summary"
            rows={3}
            disabled={disabled}
            value={answers.summary ?? ''}
            placeholder="Nordwell needs a five-page marketing site that makes its packaging range easy to browse and enquiry about."
            onChange={(event) => onChange({ summary: event.target.value })}
            className={inputClass}
          />
        </Field>
      </section>

      <section className="space-y-3">
        <SectionTitle>Scope</SectionTitle>
        <Field label="Services" hint="One per line">
          <textarea
            rows={3}
            disabled={disabled}
            value={answers.services ?? ''}
            placeholder={'Website design\nFront-end build\nCMS setup'}
            onChange={(event) => onChange({ services: event.target.value })}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Deliverables" hint="One per line">
            <textarea
              rows={3}
              disabled={disabled}
              value={answers.deliverables ?? ''}
              placeholder={'5 page designs\nResponsive build\nAdmin training'}
              onChange={(event) => onChange({ deliverables: event.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Goals" hint="Optional, one per line">
            <textarea
              rows={3}
              disabled={disabled}
              value={answers.goals ?? ''}
              placeholder={'More enquiries\nClearer product story'}
              onChange={(event) => onChange({ goals: event.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Timeline" htmlFor="intake-timeline" hint="Weeks, phases or dates">
          <textarea
            id="intake-timeline"
            rows={2}
            disabled={disabled}
            value={answers.timeline ?? ''}
            placeholder="Kick-off in March, design in weeks 1–3, build in weeks 4–6."
            onChange={(event) => onChange({ timeline: event.target.value })}
            className={inputClass}
          />
        </Field>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <SectionTitle>Investment</SectionTitle>
          <button
            type="button"
            onClick={addRow}
            disabled={disabled}
            className="inline-flex min-h-9 items-center gap-1 rounded-[6px] border border-line px-2.5 py-1 text-[12.5px] font-medium text-ink transition hover:border-mute/50"
          >
            <Plus className="size-3" /> Add line
          </button>
        </div>

        <div className="space-y-1.5">
          {pricing.length === 0 ? (
            <p className="rounded-[8px] border border-dashed border-line px-3 py-3 text-[12px] text-mute">
              No pricing lines yet — the template&apos;s own table stays as it is.
            </p>
          ) : null}
          {pricing.map((row, index) => (
            <div key={index} className="grid grid-cols-[1fr_58px_92px_28px] items-center gap-1.5">
              <Input
                aria-label={`Line ${index + 1} item`}
                value={row.item}
                disabled={disabled}
                placeholder="Discovery workshop"
                onChange={(event) => setRow(index, { item: event.target.value })}
                className="h-9 px-2 py-1 text-[12.5px]"
              />
              <Input
                aria-label={`Line ${index + 1} quantity`}
                value={row.qty ?? ''}
                disabled={disabled}
                placeholder="1"
                onChange={(event) => setRow(index, { qty: event.target.value })}
                className="h-9 px-2 py-1 text-center text-[12.5px]"
              />
              <Input
                aria-label={`Line ${index + 1} price`}
                value={row.price}
                disabled={disabled}
                placeholder="2,400"
                onChange={(event) => setRow(index, { price: event.target.value })}
                className="h-9 px-2 py-1 text-right text-[12.5px] tabular-nums"
              />
              <button
                type="button"
                aria-label={`Remove line ${index + 1}`}
                onClick={() => removeRow(index)}
                disabled={disabled}
                className="grid size-7 place-items-center rounded-[5px] text-mute transition hover:bg-ink/5 hover:text-[#a8432f]"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Currency" htmlFor="intake-currency">
            <Select
              id="intake-currency"
              value={answers.currency ?? 'USD'}
              disabled={disabled}
              onChange={(event) => onChange({ currency: event.target.value })}
            >
              {['USD', 'EUR', 'GBP', 'INR', 'AED', 'SAR', 'PKR', 'AUD', 'CAD'].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quote valid for" htmlFor="intake-validity">
            <Input
              id="intake-validity"
              value={answers.validity ?? ''}
              disabled={disabled}
              placeholder="30 days"
              onChange={(event) => onChange({ validity: event.target.value })}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle>Brand & contact</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Brand colour" htmlFor="intake-brand" hint="Tints the document">
            <div className="flex items-center gap-2">
              <input
                id="intake-brand"
                type="color"
                value={answers.brandColor || '#b4432e'}
                disabled={disabled}
                onChange={(event) => onChange({ brandColor: event.target.value })}
                className="h-9 w-12 cursor-pointer rounded-[8px] border border-line bg-white p-1"
              />
              <Input
                aria-label="Brand colour hex"
                value={answers.brandColor ?? ''}
                disabled={disabled}
                placeholder="#b4432e"
                onChange={(event) => onChange({ brandColor: event.target.value })}
                className="h-9 px-2 py-1 text-[12.5px]"
              />
            </div>
          </Field>
          <Field label="Logo URL" htmlFor="intake-logo" hint="Optional">
            <Input
              id="intake-logo"
              value={answers.logoUrl ?? ''}
              disabled={disabled}
              placeholder="https://…/logo.png"
              onChange={(event) => onChange({ logoUrl: event.target.value })}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Your name / studio" htmlFor="intake-contact">
            <Input
              id="intake-contact"
              value={answers.contactName ?? ''}
              disabled={disabled}
              placeholder="Ayesha Khan"
              onChange={(event) => onChange({ contactName: event.target.value })}
            />
          </Field>
          <Field label="Contact email" htmlFor="intake-email" hint="Optional">
            <Input
              id="intake-email"
              type="email"
              value={answers.contactEmail ?? ''}
              disabled={disabled}
              placeholder="hello@studio.com"
              onChange={(event) => onChange({ contactEmail: event.target.value })}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[12.5px] text-ink">
          <input
            type="checkbox"
            checked={answers.includeTerms !== false}
            disabled={disabled}
            onChange={(event) => onChange({ includeTerms: event.target.checked })}
            className="size-3.5 accent-[#B4432E]"
          />
          Keep the terms & signature page
        </label>
      </section>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">{children}</p>
  );
}
