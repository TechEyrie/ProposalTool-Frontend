'use client';

import clsx from 'clsx';
import { ArrowDownToLine, ArrowUpToLine, Eye, EyeOff, Lock, Unlock, Trash2 } from 'lucide-react';
import type { Block, Doc } from '@/lib/document/schema';
import { blockLabel } from '@/lib/document/schema';
import type { PageRecord } from '@/lib/document/paginate';
import type { PatchFn } from './block-view';

/**
 * Every frame on every page, in paint order. Long documents get busy, and a
 * block hidden behind another one is unreachable from the sheet alone.
 */
export function LayersPanel({
  doc,
  pages,
  activeBlockId,
  onSelect,
  onPatch,
  onStack,
  onDelete,
}: {
  doc: Doc;
  pages: PageRecord[];
  activeBlockId: string | null;
  onSelect: (id: string) => void;
  onPatch: PatchFn;
  onStack?: (id: string, mode: 'front' | 'back') => void;
  onDelete: (id: string) => void;
}) {
  const frameIds = new Set(
    doc.blocks.filter((block) => block.frame && !block.frame.hidden).map((block) => block.id),
  );

  return (
    <div className="space-y-3" data-testid="layers-panel">
      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Layers</p>
      {pages.map((page, pageIndex) => {
        const blocks = Array.from(
          new Map(
            page.items
              .map((item) => item.block)
              .filter((block) => frameIds.has(block.id))
              .map((block) => [block.id, block]),
          ).values(),
        ).sort((a, b) => (b.frame?.z ?? 0) - (a.frame?.z ?? 0));

        // Hidden frames are still part of the page; list them from the document.
        const hidden = doc.blocks.filter(
          (block) => block.frame?.hidden && block.frame && inPage(block.id, page, doc),
        );

        if (blocks.length === 0 && hidden.length === 0) return null;

        return (
          <div key={pageIndex}>
            <p className="mb-1 text-[12px] font-medium text-ink-soft">Page {pageIndex + 1}</p>
            <ul className="space-y-0.5">
              {blocks.map((block) => (
                <LayerRow
                  key={block.id}
                  block={block}
                  active={activeBlockId === block.id}
                  onSelect={onSelect}
                  onPatch={onPatch}
                  onStack={onStack}
                  onDelete={onDelete}
                />
              ))}
              {hidden.map((block) => (
                <LayerRow
                  key={block.id}
                  block={block}
                  active={activeBlockId === block.id}
                  onSelect={onSelect}
                  onPatch={onPatch}
                  onStack={onStack}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function inPage(blockId: string, page: PageRecord, doc: Doc): boolean {
  if (page.items.some((item) => item.block.id === blockId)) return true;
  // Canvas pages hold every block of their section; flow pages only what fit.
  if (page.render !== 'free') return false;
  const blocks = doc.blocks;
  const start = blocks.findIndex((block) => block.id === page.breakId);
  if (start < 0) return false;
  for (let index = start + 1; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.type === 'pagebreak') break;
    if (block.id === blockId) return true;
  }
  return false;
}

function LayerRow({
  block,
  active,
  onSelect,
  onPatch,
  onStack,
  onDelete,
}: {
  block: Block;
  active: boolean;
  onSelect: (id: string) => void;
  onPatch: PatchFn;
  onStack?: (id: string, mode: 'front' | 'back') => void;
  onDelete: (id: string) => void;
}) {
  const frame = block.frame;
  const locked = Boolean(frame?.locked);
  const hidden = Boolean(frame?.hidden);

  const patchFrame = (fields: Record<string, unknown>) => {
    if (!frame) return;
    onPatch(block.id, { frame: { ...frame, ...fields } });
  };

  return (
    <li
      className={clsx(
        'rounded-[6px] border px-1.5 py-1',
        active ? 'border-accent/60 bg-accent/5' : 'border-transparent hover:border-line',
      )}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onSelect(block.id)}
          className={clsx(
            'min-w-0 flex-1 truncate text-left text-[12px]',
            hidden ? 'text-mute line-through' : 'text-ink',
          )}
          title={snippet(block)}
        >
          {blockLabel(block.type)}
          <span className="ml-1 text-[10px] text-mute">{snippet(block)}</span>
        </button>
        <IconBtn
          label={hidden ? 'Show layer' : 'Hide layer'}
          active={hidden}
          onClick={() => patchFrame({ hidden: !hidden })}
        >
          {hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
        </IconBtn>
        <IconBtn
          label={locked ? 'Unlock layer' : 'Lock layer'}
          active={locked}
          onClick={() => patchFrame({ locked: !locked })}
        >
          {locked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
        </IconBtn>
        <IconBtn label="Bring to front" onClick={() => onStack?.(block.id, 'front')}>
          <ArrowUpToLine className="size-3" />
        </IconBtn>
        <IconBtn label="Send to back" onClick={() => onStack?.(block.id, 'back')}>
          <ArrowDownToLine className="size-3" />
        </IconBtn>
        <IconBtn label="Delete layer" onClick={() => onDelete(block.id)}>
          <Trash2 className="size-3" />
        </IconBtn>
      </div>
      {active && frame ? (
        <label className="mt-1 flex items-center gap-1.5 text-[12px] text-mute">
          Opacity
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round((block.style?.opacity ?? 1) * 100)}
            aria-label="Layer opacity"
            onChange={(event) =>
              onPatch(block.id, {
                style: { ...(block.style ?? {}), opacity: Number(event.target.value) / 100 },
              })
            }
            className="h-1 flex-1 cursor-pointer accent-accent"
          />
          <span className="w-7 text-right tabular-nums">
            {Math.round((block.style?.opacity ?? 1) * 100)}
          </span>
        </label>
      ) : null}
    </li>
  );
}

function IconBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'grid size-5 shrink-0 place-items-center rounded-[3px] transition',
        active ? 'bg-ink text-paper' : 'text-mute hover:bg-ink/5 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function snippet(block: Block): string {
  if ('text' in block && typeof block.text === 'string') return block.text.slice(0, 24);
  if (block.type === 'cover') return block.title.slice(0, 24);
  if (block.type === 'list') return block.items[0]?.slice(0, 24) ?? '';
  if (block.type === 'table') return block.columns.join(' · ').slice(0, 24);
  if (block.type === 'image') return block.caption ?? block.alt ?? 'Image';
  return '';
}
