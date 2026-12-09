'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DocPages, type CanvasActions } from './doc-pages';
import type { PatchFn } from './block-view';
import type { PageRecord } from '@/lib/document/paginate';
import type { Doc } from '@/lib/document/schema';

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

const MAX_THUMBS = 12;
const WINDOW_LEAD = 5;

/**
 * A rail of real miniature pages, not placeholder cards. Clicking one scrolls
 * the canvas to it; the rail follows the canvas as you scroll.
 *
 * The thumbnails reuse the canvas's plan (`pagesPlan`) instead of measuring the
 * document again, so typing costs one pagination pass rather than one per
 * thumbnail. Only the pages around the active one are mounted for long docs.
 */
export function PageRail({
  doc,
  pagesPlan,
  activePage,
  onSelect,
  collapsed,
  onToggle,
}: {
  doc: Doc;
  pagesPlan: PageRecord[];
  activePage: number;
  onSelect: (index: number) => void;
  collapsed: boolean;
  onToggle: () => void;
}) {
  if (collapsed) {
    return (
      <div className="hidden shrink-0 border-r border-line bg-paper/70 px-1 py-2 md:block">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Show page thumbnails"
          title="Show page thumbnails"
          className="grid size-6 place-items-center rounded-[5px] text-mute hover:bg-ink/5 hover:text-ink"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </div>
    );
  }

  const total = pagesPlan.length;
  const start =
    total > MAX_THUMBS
      ? Math.max(0, Math.min(activePage - WINDOW_LEAD, total - MAX_THUMBS))
      : 0;
  const visible = pagesPlan.slice(start, start + MAX_THUMBS);

  return (
    <aside
      data-print-hide
      className="hidden w-[124px] shrink-0 flex-col border-r border-line bg-paper/70 md:flex"
      aria-label="Page thumbnails"
    >
      <div className="flex items-center justify-between px-2 pb-1 pt-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-mute">
          Pages · {total || 1}
        </p>
        <button
          type="button"
          onClick={onToggle}
          aria-label="Hide page thumbnails"
          title="Hide page thumbnails"
          className="grid size-5 place-items-center rounded-[4px] text-mute hover:bg-ink/5 hover:text-ink"
        >
          <ChevronLeft className="size-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-3">
        {start > 0 ? (
          <p className="px-1 text-center text-[10px] text-mute">+{start} earlier</p>
        ) : null}

        {total === 0 ? (
          <div className="aspect-[210/297] w-full animate-pulse rounded-[3px] bg-white ring-1 ring-line" />
        ) : null}

        {visible.map((_page, offset) => {
          const index = start + offset;
          const active = index === activePage;
          return (
            <button
              key={index}
              type="button"
              onClick={() => onSelect(index)}
              aria-label={`Go to page ${index + 1}`}
              aria-current={active ? 'page' : undefined}
              className={
                active
                  ? 'block w-full rounded-[5px] p-0.5 ring-2 ring-accent'
                  : 'block w-full rounded-[5px] p-0.5 ring-1 ring-line transition hover:ring-mute/50'
              }
            >
              <span className="pointer-events-none block overflow-hidden rounded-[3px] bg-white">
                <DocPages
                  doc={doc}
                  pagesPlan={pagesPlan}
                  onlyPage={index}
                  editing={false}
                  fontFaces={false}
                  exportable={false}
                  zoom={0.14}
                  onPatch={NO_PATCH}
                  actions={NO_ACTIONS}
                />
              </span>
              <span className="mt-1 block text-center text-[10px] tabular-nums text-mute">
                {index + 1}
              </span>
            </button>
          );
        })}
        {total > start + visible.length ? (
          <p className="px-1 text-center text-[10px] text-mute">
            +{total - start - visible.length} more pages
          </p>
        ) : null}
      </div>
    </aside>
  );
}
