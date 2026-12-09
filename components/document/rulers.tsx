'use client';

import { useCallback, useRef, useState } from 'react';
import type { GuideLines } from '@/lib/document/schema';

const PAGE_W = 210;
const PAGE_H = 297;
const THICKNESS = 4.5;

/**
 * Millimetre rulers around the sheet. A guide is dragged off the ruler and
 * lives in the document, so it snaps the same way for everyone who opens it.
 * Guides are editor chrome: `data-print-hide` keeps them out of the PDF.
 */
export function HorizontalRuler({
  guides,
  onChange,
}: {
  guides: GuideLines;
  onChange: (next: GuideLines) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<number | null>(null);

  const mmAt = useCallback((clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return 0;
    const value = ((clientX - rect.left) / rect.width) * PAGE_W;
    return Math.round(Math.min(PAGE_W, Math.max(0, value)) * 2) / 2;
  }, []);

  const start = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    let latest = mmAt(event.clientX);
    setDraft(latest);

    const move = (ev: PointerEvent) => {
      latest = mmAt(ev.clientX);
      setDraft(latest);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setDraft(null);
      onChange({ ...guides, x: add(guides.x, latest) });
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div
      ref={ref}
      data-print-hide
      role="presentation"
      onPointerDown={start}
      title="Drag down to add a vertical guide"
      className="relative w-[210mm] shrink-0 cursor-row-resize select-none overflow-hidden rounded-t-[3px] border border-b-0 border-line bg-[#f7f3ea]"
      style={{ height: `${THICKNESS}mm` }}
    >
      <RulerTicks length={PAGE_W} axis="x" />
      <span
        className="pointer-events-none absolute inset-y-0 bg-[#e9e1d4]/60"
        style={{ left: '20mm', width: '170mm' }}
        aria-hidden
      />
      {[0, 50, 100, 150, 200].map((tick) => (
        <span
          key={tick}
          className="pointer-events-none absolute top-[1.4mm] text-[5.5px] leading-none text-[#8a8275]"
          style={{ left: `calc(${tick}mm + 0.6mm)` }}
        >
          {tick}
        </span>
      ))}
      {guides.x.map((value, index) => (
        <GuideMark
          key={`${value}-${index}`}
          value={value}
          axis="x"
          onRemove={() => onChange({ ...guides, x: guides.x.filter((_, i) => i !== index) })}
        />
      ))}
      {draft !== null ? (
        <span
          className="pointer-events-none absolute inset-y-0 w-[0.3mm] bg-accent"
          style={{ left: `${draft}mm` }}
        />
      ) : null}
    </div>
  );
}

export function VerticalRuler({
  guides,
  onChange,
}: {
  guides: GuideLines;
  onChange: (next: GuideLines) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<number | null>(null);

  const mmAt = useCallback((clientY: number) => {
    // The ruler is sticky and spans the document, so a guide dragged while
    // looking at page three must measure against page three, not page one.
    // Thumbnails are pages too; only the sheets in the scroll area count.
    const pages = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-canvas-scroll] [data-doc-page]:not([data-export-skip])',
      ),
    );
    let rect = ref.current?.getBoundingClientRect() ?? null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const page of pages) {
      const next = page.getBoundingClientRect();
      const distance =
        clientY >= next.top && clientY <= next.bottom
          ? 0
          : Math.min(Math.abs(clientY - next.top), Math.abs(clientY - next.bottom));
      if (distance < bestDistance) {
        bestDistance = distance;
        rect = next;
      }
    }
    if (!rect) return 0;
    const value = ((clientY - rect.top) / rect.height) * PAGE_H;
    return Math.round(Math.min(PAGE_H, Math.max(0, value)) * 2) / 2;
  }, []);

  const start = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    let latest = mmAt(event.clientY);
    setDraft(latest);

    const move = (ev: PointerEvent) => {
      latest = mmAt(ev.clientY);
      setDraft(latest);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setDraft(null);
      onChange({ ...guides, y: add(guides.y, latest) });
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div
      ref={ref}
      data-print-hide
      role="presentation"
      onPointerDown={start}
      title="Drag right to add a horizontal guide"
      className="sticky top-0 z-10 shrink-0 cursor-col-resize select-none self-start overflow-hidden rounded-l-[3px] border border-r-0 border-line bg-[#f7f3ea]"
      style={{ width: `${THICKNESS}mm`, height: '297mm' }}
    >
      <RulerTicks length={PAGE_H} axis="y" />
      <span
        className="pointer-events-none absolute inset-x-0 bg-[#e9e1d4]/60"
        style={{ top: '22mm', height: '253mm' }}
        aria-hidden
      />
      {[0, 50, 100, 150, 200, 250].map((tick) => (
        <span
          key={tick}
          className="pointer-events-none absolute left-[0.9mm] text-[5.5px] leading-none text-[#8a8275]"
          style={{ top: `calc(${tick}mm + 0.8mm)` }}
        >
          {tick}
        </span>
      ))}
      {guides.y.map((value, index) => (
        <GuideMark
          key={`${value}-${index}`}
          value={value}
          axis="y"
          onRemove={() => onChange({ ...guides, y: guides.y.filter((_, i) => i !== index) })}
        />
      ))}
      {draft !== null ? (
        <span
          className="pointer-events-none absolute inset-x-0 h-[0.3mm] bg-accent"
          style={{ top: `${draft}mm` }}
        />
      ) : null}
    </div>
  );
}

function RulerTicks({ length, axis }: { length: number; axis: 'x' | 'y' }) {
  const direction = axis === 'x' ? 'to right' : 'to bottom';
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: [
          `repeating-linear-gradient(${direction}, rgba(23,24,27,0.22) 0 0.12mm, transparent 0.12mm 5mm)`,
          `repeating-linear-gradient(${direction}, rgba(23,24,27,0.4) 0 0.16mm, transparent 0.16mm 10mm)`,
        ].join(','),
        backgroundSize: axis === 'x' ? `10mm 1.2mm, 10mm 2mm` : `1.2mm 10mm, 2mm 10mm`,
        backgroundRepeat: axis === 'x' ? 'repeat-x' : 'repeat-y',
        backgroundPosition: axis === 'x' ? '0 100%' : '100% 0',
        maxWidth: axis === 'x' ? `${length}mm` : undefined,
        maxHeight: axis === 'y' ? `${length}mm` : undefined,
      }}
    />
  );
}

function GuideMark({
  value,
  axis,
  onRemove,
}: {
  value: number;
  axis: 'x' | 'y';
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      title="Double-click to remove this guide"
      aria-label={`Remove guide at ${value} millimetres`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute z-10 grid place-items-center text-accent"
      style={
        axis === 'x'
          ? { left: `calc(${value}mm - 1.5mm)`, top: 0, width: '3mm', height: '2.4mm' }
          : { top: `calc(${value}mm - 1.5mm)`, left: 0, width: '2.4mm', height: '3mm' }
      }
    >
      <span
        aria-hidden
        className="bg-accent"
        style={
          axis === 'x'
            ? { width: '0.3mm', height: '100%' }
            : { height: '0.3mm', width: '100%' }
        }
      />
    </button>
  );
}

function add(list: number[], value: number): number[] {
  const rounded = Math.round(value * 2) / 2;
  const next = [...list.filter((entry) => Math.abs(entry - rounded) > 0.4), rounded].sort((a, b) => a - b);
  return next.slice(0, 40);
}
