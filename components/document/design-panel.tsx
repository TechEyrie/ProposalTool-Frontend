'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Upload } from 'lucide-react';
import { ApiError, uploadImage } from '@/lib/api';
import { FONT_KEYS, FONT_LABEL } from '@/lib/document/style';
import {
  PRESET_LABEL,
  type Doc,
  type FontKey,
  type FurnitureBand,
  type PageNumberStyle,
  type ThemePreset,
  type Typography,
} from '@/lib/document/schema';
import { BAND_STYLES, currentBandStyle } from '@/lib/document/band-styles';
import { pageMargins } from '@/lib/document/page';
import { replaceTokens } from '@/lib/document/furniture';

/**
 * The whole look of the document in one rail: theme, logo, header, footer,
 * page numbers, margins and type. It lives in the right rail rather than a
 * popover, so the canvas stays visible and nothing can clip the controls.
 */

export type DesignFocus = 'header' | 'footer' | null;

const ACCENTS = ['#B4432E', '#1F3A5F', '#2F6B57', '#6B4E8F', '#8A6A2F', '#17181B'];

const PRESET_LOOK: Record<ThemePreset, { paper: string; ink: string; mark: string; short: string }> = {
  slate: { paper: '#fffefb', ink: '#17181b', mark: '#b4432e', short: 'Slate' },
  ink: { paper: '#ffffff', ink: '#101010', mark: '#101010', short: 'Ink' },
  crimson: { paper: '#fdf6f2', ink: '#33121c', mark: '#8f2d4c', short: 'Crimson' },
  noir: { paper: '#000000', ink: '#ffffff', mark: '#c8f04a', short: 'Noir' },
};

const LABEL = 'text-[10px] font-medium uppercase tracking-[0.16em] text-mute';
const FIELD =
  'rounded-[6px] border border-line bg-white px-1.5 py-1 text-[12px] focus:border-accent/60 focus:outline-none';

const TOKENS = ['{page}', '{pages}', '{title}', '{date}', '{studio}'];

export function DesignPanel({
  doc,
  workspaceId,
  fonts = [],
  focus = null,
  onChange,
  onLogo,
}: {
  doc: Doc;
  workspaceId: string;
  fonts?: { key: string; name: string }[];
  focus?: DesignFocus;
  onChange: (patch: Partial<Doc['theme']>) => void;
  onLogo: (url: string) => void;
}) {
  const headerRef = useRef<HTMLElement | null>(null);
  const footerRef = useRef<HTMLElement | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focus) return;
    const node = focus === 'header' ? headerRef.current : footerRef.current;
    node?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [focus]);

  const furniture = doc.theme.furniture ?? {};
  const typography = doc.theme.typography ?? {};
  const coverLogo = doc.blocks.find((block) => block.type === 'cover')?.logo;
  const numberStyle: PageNumberStyle =
    furniture.pageNumberStyle ?? (doc.theme.pageNumbers ? 'x-of-y' : 'none');

  const setType = (patch: Partial<Typography>) => {
    const next: Record<string, unknown> = { ...typography };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    onChange({ typography: Object.keys(next).length > 0 ? (next as Typography) : undefined });
  };

  const patchBand = (kind: 'header' | 'footer', patch: Partial<FurnitureBand>) =>
    onChange({
      furniture: {
        ...furniture,
        [kind]: { ...(furniture[kind] ?? {}), ...patch },
      },
    });

  const uploadBandLogo = async (kind: 'header' | 'footer', file: File) => {
    const image = await uploadImage(workspaceId, file);
    patchBand(kind, { logo: image.url });
  };

  async function handleLogoFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLogoError('');
    setLogoBusy(true);
    try {
      const image = await uploadImage(workspaceId, file);
      onLogo(image.url);
    } catch (err) {
      setLogoError(err instanceof ApiError ? err.message : 'That image could not be uploaded.');
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-2" data-testid="design-panel">
      {/* Theme */}
      <section>
        <p className={LABEL}>Theme</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {(Object.keys(PRESET_LABEL) as ThemePreset[]).map((preset) => {
            const look = PRESET_LOOK[preset];
            const selected = doc.theme.preset === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ preset })}
                aria-pressed={selected}
                title={PRESET_LABEL[preset]}
                className={clsx(
                  'rounded-[8px] border p-1.5 text-left transition',
                  selected
                    ? 'border-accent bg-accent/10'
                    : 'border-line hover:border-mute/50',
                )}
              >
                <span
                  className="block h-11 w-full overflow-hidden rounded-[3px] border border-ink/10"
                  style={{ background: look.paper }}
                  aria-hidden
                >
                  <span className="mx-auto mt-2 block h-1 w-5 rounded-full" style={{ background: look.mark }} />
                  <span
                    className="mx-auto mt-1 block h-[2px] w-8 rounded-full"
                    style={{ background: look.ink, opacity: 0.4 }}
                  />
                  <span
                    className="mx-auto mt-1 block h-[2px] w-6 rounded-full"
                    style={{ background: look.ink, opacity: 0.2 }}
                  />
                </span>
                <span className="mt-1 block truncate text-[11.5px] font-medium text-ink">
                  {look.short}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 flex items-center justify-between text-[12px] text-ink">
          Accent
          <span className="flex gap-1">
            {ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => onChange({ accent: color })}
                aria-label={`Accent ${color}`}
                aria-pressed={doc.theme.accent === color}
                className="size-5 rounded-full transition hover:scale-110"
                style={{
                  background: color,
                  boxShadow:
                    doc.theme.accent === color
                      ? '0 0 0 2px #FBF9F5, 0 0 0 3.5px #17181B'
                      : '0 0 0 1px rgba(23,24,27,0.12)',
                }}
              />
            ))}
          </span>
        </p>
      </section>

      {/* Cover logo */}
      <section className="rounded-[8px] border border-line p-2">
        <p className={LABEL}>Logo</p>
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-line bg-white/70">
            {coverLogo ? (
              <img src={coverLogo} alt="Document logo" className="max-h-7 max-w-12 object-contain" />
            ) : (
              <span className="text-[9.5px] text-mute">None</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={logoBusy}
            className="rounded-[7px] border border-line px-2 py-1.5 text-[12px] font-medium text-ink transition hover:border-mute/50 disabled:opacity-60"
          >
            {logoBusy ? 'Uploading…' : 'Upload'}
          </button>
          {coverLogo ? (
            <button
              type="button"
              onClick={() => onLogo('')}
              className="rounded-[7px] px-1.5 py-1.5 text-[12px] text-mute transition hover:text-ink"
            >
              Clear
            </button>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleLogoFile}
            className="hidden"
          />
        </div>
        {logoError ? <p className="mt-1 text-[12px] text-[#9c3724]">{logoError}</p> : null}
        <input
          value={doc.theme.siteUrl ?? ''}
          onChange={(event) => onChange({ siteUrl: event.target.value })}
          placeholder="www.yourstudio.com"
          aria-label="Studio web address"
          className="mt-1.5 w-full rounded-[7px] border border-line bg-white/70 px-2 py-1.5 text-[12px] focus:border-accent/60 focus:outline-none"
        />
      </section>

      {/* Header */}
      <section ref={headerRef} className="scroll-mt-2 rounded-[8px] border border-line p-2">
        <BandEditor
          kind="header"
          band={furniture.header}
          siteUrl={doc.theme.siteUrl}
          onPatch={(patch) => patchBand('header', patch)}
          onUpload={(file) => uploadBandLogo('header', file)}
        />
      </section>

      {/* Footer */}
      <section ref={footerRef} className="scroll-mt-2 rounded-[8px] border border-line p-2">
        <BandEditor
          kind="footer"
          band={furniture.footer}
          fallback={doc.theme.footerLabel}
          siteUrl={doc.theme.siteUrl}
          onPatch={(patch) => patchBand('footer', patch)}
          onUpload={(file) => uploadBandLogo('footer', file)}
        />
      </section>

      {/* Page numbers */}
      <section className="rounded-[8px] border border-line p-2">
        <p className={LABEL}>Page numbers</p>
        <div className="mt-1.5 flex gap-1">
          {(
            [
              ['x-of-y', '2 / 9'],
              ['simple', '2'],
              ['none', 'None'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() =>
                onChange({
                  pageNumbers: value !== 'none',
                  furniture: { ...furniture, pageNumberStyle: value },
                })
              }
              aria-pressed={numberStyle === value}
              className={clsx(
                'flex-1 rounded-[6px] border px-1 py-1 text-[11.5px] transition',
                numberStyle === value
                  ? 'border-accent bg-accent/10 text-ink'
                  : 'border-line text-mute hover:border-mute/50',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="mt-2 flex items-center justify-between text-[12px] text-ink">
          Hide on the first page
          <input
            type="checkbox"
            checked={Boolean(furniture.hideOnFirst)}
            onChange={(event) =>
              onChange({ furniture: { ...furniture, hideOnFirst: event.target.checked } })
            }
            className="size-3.5 accent-[#B4432E]"
          />
        </label>
      </section>

      {/* Margins */}
      <section>
        <p className={LABEL}>Page margins · mm</p>
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {(['top', 'right', 'bottom', 'left'] as const).map((edge) => (
            <label key={edge} className="block text-[9.5px] uppercase text-mute">
              {edge.slice(0, 1)}
              <input
                type="number"
                min={6}
                max={80}
                value={pageMargins(doc.theme)[edge]}
                aria-label={`${edge} margin in millimetres`}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  onChange({
                    page: { margins: { ...(doc.theme.page?.margins ?? {}), [edge]: value } },
                  });
                }}
                className="mt-0.5 w-full rounded-[5px] border border-line bg-white px-1 py-1 text-[12px] tabular-nums"
              />
            </label>
          ))}
        </div>
        <label className="mt-2 flex items-center justify-between text-[12px] text-ink">
          Page colour
          <span className="flex items-center gap-1">
            <input
              type="color"
              value={doc.theme.pageBackground?.color ?? PRESET_LOOK[doc.theme.preset].paper}
              aria-label="Page background colour"
              onChange={(event) => onChange({ pageBackground: { color: event.target.value } })}
              className="h-6 w-8 cursor-pointer rounded-[4px] border border-line bg-white p-0.5"
            />
            {doc.theme.pageBackground ? (
              <button
                type="button"
                onClick={() => onChange({ pageBackground: undefined })}
                className="rounded-[5px] px-1 text-[10px] text-mute hover:text-ink"
              >
                Clear
              </button>
            ) : null}
          </span>
        </label>
      </section>

      {/* Type */}
      <section>
        <p className={LABEL}>Type</p>
        <div className="mt-1.5 space-y-1.5">
          <label className="flex items-center justify-between gap-2 text-[12px] text-ink">
            Headings
            <select
              value={typography.headingFont ?? ''}
              aria-label="Heading font"
              onChange={(event) =>
                setType({
                  headingFont: event.target.value ? (event.target.value as FontKey) : undefined,
                })
              }
              className={clsx(FIELD, 'w-[124px]')}
            >
              <option value="">Theme</option>
              {FONT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {FONT_LABEL[key]}
                </option>
              ))}
              {fonts.map((font) => (
                <option key={font.key} value={font.key}>
                  {font.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between gap-2 text-[12px] text-ink">
            Body
            <select
              value={typography.bodyFont ?? ''}
              aria-label="Body font"
              onChange={(event) =>
                setType({
                  bodyFont: event.target.value ? (event.target.value as FontKey) : undefined,
                })
              }
              className={clsx(FIELD, 'w-[124px]')}
            >
              <option value="">Theme</option>
              {FONT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {FONT_LABEL[key]}
                </option>
              ))}
              {fonts.map((font) => (
                <option key={font.key} value={font.key}>
                  {font.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-between gap-2 text-[12px] text-ink">
            Base size
            <span className="flex items-center gap-1">
              <input
                type="number"
                min={8}
                max={16}
                step={0.5}
                value={typography.baseSize ?? ''}
                placeholder="10.5"
                aria-label="Body text size in points"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setType({ baseSize: Number.isFinite(value) && value > 0 ? value : undefined });
                }}
                className={clsx(FIELD, 'w-14 tabular-nums')}
              />
              <span className="text-[12px] text-mute">pt</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[12px] text-ink">
            Heading scale
            <span className="flex items-center gap-1.5">
              <input
                type="range"
                min={0.7}
                max={1.6}
                step={0.05}
                value={typography.scale ?? 1}
                aria-label="Heading scale"
                onChange={(event) => setType({ scale: Number(event.target.value) })}
                className="w-16 accent-[#B4432E]"
              />
              <span className="w-7 text-right text-[12px] tabular-nums text-mute">
                {(typography.scale ?? 1).toFixed(2)}×
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[12px] text-ink">
            Colours
            <span className="flex items-center gap-1.5">
              <input
                type="color"
                value={typography.headingColor ?? '#17181b'}
                aria-label="Heading colour"
                title="Heading colour"
                onChange={(event) => setType({ headingColor: event.target.value })}
                className="h-6 w-8 cursor-pointer rounded-[4px] border border-line bg-white p-0.5"
              />
              <input
                type="color"
                value={typography.bodyColor ?? '#2f2b26'}
                aria-label="Body colour"
                title="Body colour"
                onChange={(event) => setType({ bodyColor: event.target.value })}
                className="h-6 w-8 cursor-pointer rounded-[4px] border border-line bg-white p-0.5"
              />
              <button
                type="button"
                onClick={() => onChange({ typography: undefined })}
                className="rounded-[5px] px-1.5 py-0.5 text-[10px] text-mute transition hover:bg-ink/5 hover:text-ink"
              >
                Reset
              </button>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

function BandEditor({
  kind,
  band,
  fallback,
  siteUrl,
  onPatch,
  onUpload,
}: {
  kind: 'header' | 'footer';
  band?: FurnitureBand;
  fallback?: string;
  siteUrl?: string;
  onPatch: (patch: Partial<FurnitureBand>) => void;
  onUpload: (file: File) => Promise<void>;
}) {
  const title = kind === 'header' ? 'Header' : 'Footer';
  const fileInput = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState<'left' | 'center' | 'right'>('center');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const style = currentBandStyle(band);
  const slots = [
    ['left', 'Left', band?.left ?? ''],
    ['center', 'Centre', band?.center ?? fallback ?? ''],
    ['right', 'Right', band?.right ?? ''],
  ] as const;

  const preview = {
    page: 2,
    pages: 9,
    title: 'Proposal',
    date: 'December 2026',
    studio: siteUrl ?? '',
  };

  return (
    <div data-band={kind}>
      <div className="flex items-center justify-between">
        <p className={LABEL}>{title}</p>
        <span className="flex items-center gap-1">
          <input
            type="color"
            value={band?.color ?? '#8a8275'}
            aria-label={`${title} colour`}
            title={`${title} colour`}
            onChange={(event) => onPatch({ color: event.target.value })}
            className="h-5 w-6 cursor-pointer rounded-[4px] border border-line bg-white p-0.5"
          />
          <input
            type="number"
            min={4}
            max={24}
            step={0.5}
            value={band?.size ?? 7.6}
            aria-label={`${title} size in points`}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value)) onPatch({ size: value });
            }}
            className="w-11 rounded-[4px] border border-line bg-white px-1 py-0.5 text-[10px] tabular-nums"
          />
          <span className="text-[9.5px] text-mute">pt</span>
        </span>
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-1">
        {BAND_STYLES.map((styleOption) => (
          <button
            key={styleOption.id}
            type="button"
            title={styleOption.hint}
            onClick={() => onPatch({ ...styleOption.patch })}
            aria-pressed={style === styleOption.id}
            className={clsx(
              'rounded-[6px] border px-1 py-1 text-[11px] transition',
              style === styleOption.id
                ? 'border-accent bg-accent/10 text-ink'
                : 'border-line text-mute hover:border-mute/50',
            )}
          >
            {styleOption.label}
          </button>
        ))}
      </div>

      <div
        className="mt-2 grid grid-cols-3 gap-1 rounded-[5px] bg-[#fbf9f5] px-1.5 py-1.5"
        aria-live="polite"
        style={{
          borderTop: (band?.rule ?? true) ? '1px solid #d9d2c6' : '1px solid transparent',
          color: band?.color ?? '#8a8275',
          fontSize: '8px',
          fontWeight: band?.bold ? 600 : 400,
          letterSpacing: '0.04em',
        }}
      >
        {(['left', 'center', 'right'] as const).map((key) => (
          <span
            key={key}
            className={clsx(
              'truncate',
              key === 'center' && 'text-center',
              key === 'right' && 'text-right',
            )}
          >
            {replaceTokens((band?.[key] ?? (key === 'center' ? fallback : '')) || '', preview)}
          </span>
        ))}
      </div>

      <div className="mt-1.5 grid grid-cols-3 gap-1">
        {slots.map(([key, label, value]) => (
          <label key={key} className="block text-[9px] text-mute">
            {label}
            <input
              value={value}
              placeholder={key === 'center' ? '{page} / {pages}' : 'Optional'}
              aria-label={`${title} ${label.toLowerCase()}`}
              onFocus={() => setSlot(key)}
              onChange={(event) => onPatch({ [key]: event.target.value })}
              className="mt-0.5 w-full min-w-0 rounded-[4px] border border-line bg-white/70 px-1 py-1 text-[12px]"
            />
          </label>
        ))}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-0.5">
        <span className="mr-0.5 text-[9.5px] text-mute">Add:</span>
        {TOKENS.map((token) => (
          <button
            key={token}
            type="button"
            onClick={() => onPatch({ [slot]: `${band?.[slot] ?? ''}${token}` })}
            className="rounded-[4px] border border-line px-1 py-0.5 text-[9.5px] text-ink-soft transition hover:border-mute/50 hover:text-ink"
          >
            {token}
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-mute">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={band?.rule ?? true}
            onChange={(event) => onPatch({ rule: event.target.checked })}
            className="size-3 accent-[#B4432E]"
          />
          Line
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={Boolean(band?.bold)}
            onChange={(event) => onPatch({ bold: event.target.checked })}
            className="size-3 accent-[#B4432E]"
          />
          Bold
        </label>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-[5px] border border-line px-1.5 py-0.5 text-[10px] text-ink hover:border-mute/50 disabled:opacity-60"
        >
          <Upload className="size-3" />
          {busy ? 'Uploading…' : band?.logo ? 'Replace logo' : 'Logo'}
        </button>
        {band?.logo ? (
          <button
            type="button"
            onClick={() => onPatch({ logo: undefined })}
            className="text-[10px] text-mute hover:text-ink"
          >
            Remove
          </button>
        ) : null}
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            setError('');
            setBusy(true);
            try {
              await onUpload(file);
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'That logo could not be uploaded.');
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      {error ? <p className="mt-1 text-[10px] text-[#9c3724]">{error}</p> : null}
    </div>
  );
}
