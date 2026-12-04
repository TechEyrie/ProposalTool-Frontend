'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { BlockView, type PatchFn } from './block-view';
import { blockLabel, type BlockType, type Doc } from '@/lib/document/schema';
import { planPages, type BlockMetrics, type PageRecord } from '@/lib/document/paginate';

export type CanvasActions = {
  onInsertAfter: (id: string | null, type: BlockType) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
};

const INSERTABLE: BlockType[] = [
  'heading',
  'paragraph',
  'list',
  'table',
  'callout',
  'columns',
  'image',
  'quote',
  'signature',
  'terms',
  'pagebreak',
];

export function DocPages({
  doc,
  editing = true,
  zoom = 1,
  onPatch,
  onUploadImage,
  actions,
  className,
  limit,
}: {
  doc: Doc;
  editing?: boolean;
  zoom?: number;
  onPatch: PatchFn;
  onUploadImage?: (blockId: string, file: File) => Promise<void>;
  actions: CanvasActions;
  className?: string;
  /** Render only the first N pages (thumbnails). The footer total stays real. */
  limit?: number;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [fontsReady, setFontsReady] = useState(false);
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts) {
      setFontsReady(true);
      return;
    }
    fonts.ready.then(() => {
      if (alive) setFontsReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useLayoutEffect(() => {
    const host = measureRef.current;
    if (!host) return;

    // The measuring page hugs its content so a late webfont swap or a resize
    // re-runs the split instead of being measured against a stale height.
    const contentHeight = ((doc.theme.preset === 'noir' ? 239 : 253) * 96) / 25.4;

    const compute = () => {

      const slots = Array.from(host.querySelectorAll<HTMLElement>('[data-mid]'));
      const metrics = new Map<string, BlockMetrics>();

      for (const slot of slots) {
        const id = slot.dataset.mid ?? '';
        const pad = parseFloat(getComputedStyle(slot).paddingBottom) || 0;
        // The slot's own padding is the rhythm between blocks, so the full
        // offsetHeight already is the space this block owns on a page.
        const entry: BlockMetrics = { height: slot.offsetHeight };
        metrics.set(id, entry);

        // Tables are the one block that may outgrow a page, so we also measure
        // every row to split them instead of clipping them.
        const table = slot.querySelector<HTMLTableElement>('table.doc-table');
        if (!table) continue;
        const header = table.querySelector<HTMLElement>('thead tr');
        const bodyRows = Array.from(table.querySelectorAll<HTMLElement>('tbody tr'));
        const caption = slot.querySelector<HTMLElement>('.doc-table__caption');
        const captionStyle = caption ? getComputedStyle(caption) : null;
        entry.table = {
          header: header?.getBoundingClientRect().height ?? 0,
          rows: bodyRows.map((row) => row.getBoundingClientRect().height),
          caption: caption
            ? caption.getBoundingClientRect().height +
              (parseFloat(captionStyle?.marginTop ?? '0') || 0)
            : 0,
          pad,
        };
      }

      setPages(planPages(doc.blocks, metrics, contentHeight));
    };

    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(host);
    const id = window.setTimeout(compute, 120);
    return () => {
      observer.disconnect();
      window.clearTimeout(id);
    };
  }, [doc.blocks, doc.theme, fontsReady]);

  const total = Math.max(pages.length, 1);
  // Chrome comes from the document itself: the mark is whatever the cover
  // carries, and the studio URL is the theme's. A noir document that supplies
  // neither prints neither.
  const noirLogo = useMemo(() => {
    const cover = doc.blocks.find((block) => block.type === 'cover');
    return cover && cover.type === 'cover' ? cover.logo : undefined;
  }, [doc.blocks]);
  const studioUrl = doc.theme.siteUrl?.trim();
  const pageStyle = useMemo(
    () => ({ ['--doc-accent' as string]: doc.theme.accent }),
    [doc.theme.accent],
  );

  return (
    <div className={clsx('relative', className)}>
      {/* Hidden measuring copy at true A4 size (never transformed). */}
      <div
        ref={measureRef}
        aria-hidden
        data-preset={doc.theme.preset}
        className="doc-page"
        style={{
          position: 'fixed',
          left: '-20000px',
          top: 0,
          visibility: 'hidden',
          width: 'calc(210mm - 40mm)',
          // Hugs its content so the ResizeObserver below sees font swaps and
          // edit reflows. The page height itself comes from contentHeight.
          height: 'auto',
          padding: 0,
          boxShadow: 'none',
          ...pageStyle,
        }}
      >
        {doc.blocks.map((block) => (
          <div key={block.id} data-mid={block.id} className="doc-slot">
            <BlockView block={block} editing={false} onPatch={() => {}} />
          </div>
        ))}
      </div>

      <div
        className={clsx('flex flex-col items-center gap-8', editing && 'doc-editing')}
        // `zoom` (rather than transform) keeps the layout box in step with the
        // scale, so a fitted page never overflows its container sideways.
        style={{ zoom }}
      >
        {(limit ? pages.slice(0, limit) : pages).map(({ items: pageItems, tone, fit }, pageIndex) => (
          <div
            key={pageIndex}
            data-doc-page=""
            className="doc-page shadow-[0_1px_2px_rgba(23,24,27,0.05),0_18px_44px_-24px_rgba(23,24,27,0.42)]"
            data-preset={doc.theme.preset}
            data-tone={tone}
            data-date={doc.theme.footerLabel}
            style={pageStyle}
          >
            {doc.theme.preset === 'noir' && tone !== 'cover' ? (
              <div className="doc-chrome" aria-hidden>
                {noirLogo ? <img className="doc-chrome__logo" src={noirLogo} alt="" /> : null}
                <span className="doc-chrome__dots" />
                <div className="doc-chrome__bleed">
                  <span className="a" />
                  <span className="b" />
                </div>
                {tone === 'dark-flat' && studioUrl ? (
                  <span className="doc-chrome__site">{studioUrl}</span>
                ) : null}
              </div>
            ) : null}
            {/* An oversized single block is scaled to fit rather than clipped. */}
            <div className="doc-flow" style={fit && fit < 1 ? { zoom: fit } : undefined}>
              {pageItems.length === 0 ? (
                <div
                  data-print-hide
                  className="flex h-full flex-col items-center justify-center rounded-[3pt] border border-dashed border-[#dcd5c9] text-center"
                >
                  <p className="text-[13px] font-medium text-[#8a8275]">This page is empty</p>
                  <p className="mt-1 text-[12px] text-[#a89f92]">Use the button below to add your first block.</p>
                </div>
              ) : (
                pageItems.map((item) => {
                  const block = item.block;
                  const index = doc.blocks.findIndex((b) => b.id === block.id);
                  const isContinuation = (item.slice?.part ?? 0) > 0;
                  return (
                    <div key={item.key} className="doc-slot group/slot">
                      {isContinuation || !editing ? null : (
                        <div
                          data-print-hide
                          className="absolute right-0 top-0 z-10 flex translate-y-[-6mm] items-center gap-0.5 rounded-[4pt] border border-[#e2dbcf] bg-[#fffdf8] px-1 py-0.5 opacity-0 shadow-sm transition-opacity duration-150 focus-within:opacity-100 group-hover/slot:opacity-100"
                        >
                          <SlotButton
                            label="Move up"
                            onClick={() => actions.onMove(block.id, -1)}
                            disabled={index <= 0}
                          >
                            <ArrowUp className="size-3" />
                          </SlotButton>
                          <SlotButton
                            label="Move down"
                            onClick={() => actions.onMove(block.id, 1)}
                            disabled={index >= doc.blocks.length - 1}
                          >
                            <ArrowDown className="size-3" />
                          </SlotButton>
                          <SlotButton
                            label="Insert block below"
                            onClick={() => setOpenMenuFor(openMenuFor === block.id ? null : block.id)}
                          >
                            <Plus className="size-3" />
                          </SlotButton>
                          <SlotButton label="Duplicate" onClick={() => actions.onDuplicate(block.id)}>
                            <Copy className="size-3" />
                          </SlotButton>
                          <SlotButton label="Delete" onClick={() => actions.onDelete(block.id)} danger>
                            <Trash2 className="size-3" />
                          </SlotButton>

                          {openMenuFor === block.id ? (
                            <div className="absolute right-0 top-[calc(100%+4px)] z-20 w-[168px] overflow-hidden rounded-[5pt] border border-[#e2dbcf] bg-[#fffdf8] p-1 shadow-lg">
                              {INSERTABLE.map((type) => (
                                <button
                                  key={type}
                                  onClick={() => {
                                    actions.onInsertAfter(block.id, type);
                                    setOpenMenuFor(null);
                                  }}
                                  className="flex w-full items-center rounded-[3pt] px-2 py-1 text-left text-[11.5px] text-[#3a3631] hover:bg-[#f2ece3]"
                                >
                                  {blockLabel(type)}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      )}

                      <BlockView
                        block={block}
                        editing={editing}
                        onPatch={onPatch}
                        onUploadImage={onUploadImage}
                        variant={doc.theme.preset === 'noir' ? 'noir' : undefined}
                        slice={item.slice}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {doc.theme.pageNumbers ? (
              <footer className="doc-footer">
                <span>{doc.theme.footerLabel}</span>
                <span>
                  {pageIndex + 1} / {total}
                </span>
              </footer>
            ) : null}
          </div>
        ))}
      </div>

      {editing ? (
        <div className="mt-4 flex justify-center" data-print-hide>
          <button
            onClick={() => actions.onInsertAfter(null, 'paragraph')}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12px] font-medium text-ink-soft shadow-sm transition hover:border-mute/50 hover:text-ink"
          >
            <Plus className="size-3.5" />
            Add block at the end
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SlotButton({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'rounded-[3pt] p-1 transition-colors disabled:opacity-30',
        danger ? 'text-[#a8432f] hover:bg-[#f7e7e2]' : 'text-[#6b645a] hover:bg-[#f2ece3]',
      )}
    >
      {children}
    </button>
  );
}
