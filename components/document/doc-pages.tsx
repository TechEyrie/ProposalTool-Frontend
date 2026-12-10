'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  Copy,
  GripVertical,
  Plus,
  RotateCcw,
  RotateCw,
  SendToBack,
  Trash2,
} from 'lucide-react';
import { BlockView, type PatchFn } from './block-view';
import {
  blockLabel,
  type Block,
  type BlockFrame,
  type BlockType,
  type Doc,
  type GuideLines,
} from '@/lib/document/schema';
import { HorizontalRuler, VerticalRuler } from './rulers';
import { FontFaces } from './font-faces';
import { frameToCss, spacingToCss, themeVars } from '@/lib/document/style';
import {
  SHEET,
  clampFrame,
  defaultFrame,
  equalGapTargets,
  frameHeight,
  frameSnapTargets,
  moveFrames,
  pointToSheet,
  resizeFrame,
  stackFrames,
} from '@/lib/document/frame';
import {
  backgroundCss,
  backgroundFor,
  contentHeightMm,
  pageInsets,
  pageMargins,
  pagePaddingCss,
} from '@/lib/document/page';
import {
  bandIsVisible,
  footerBand,
  headerBand,
  pageNumberLabel,
  pageNumberSlot,
  pageNumberStyle,
  replaceTokens,
  type TokenContext,
} from '@/lib/document/furniture';
import { copyBlocks, duplicateBlocks, pasteBlocks } from '@/lib/document/clipboard';
import type {
  CommentThread,
  FurnitureBand,
  PageNumberStyle,
} from '@/lib/document/schema';
import { CommentPin } from './comment-pins';
import { planPages, type BlockMetrics, type PageRecord } from '@/lib/document/paginate';

export type CanvasActions = {
  onInsertAfter: (id: string | null, type: BlockType) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  /** Drag a block to another position. `beforeId` null means the end. */
  onReorder?: (id: string, beforeId: string | null) => void;
  /** One history step for a whole selection (align, distribute, nudge). */
  onPatchFrames?: (updates: { id: string; frame: BlockFrame }[]) => void;
  /** Places a new block on a canvas page at an explicit page frame. */
  onInsertAt?: (afterId: string | null, type: BlockType, frame: BlockFrame) => void;
  /** Removes a whole selection in one history step. */
  onDeleteMany?: (ids: string[]) => void;
  /** Appends a page break and a first block, so the new page exists. */
  onAddPage?: () => void;
  /** Uploads a dropped/pasted image and places its block in one undo step. */
  onInsertImageAt?: (input: {
    breakId: string | null;
    frame: BlockFrame;
    file: File;
    afterId?: string | null;
    free: boolean;
  }) => void;
  /** Inserts ready-made blocks (paste, Alt-drag duplicates) in one step. */
  onInsertBlocks?: (breakId: string | null, blocks: Block[]) => void;
  /** Drops a new review comment on a page. */
  onAddCommentAt?: (pageIndex: number, point: { x: number; y: number }, blockId?: string) => void;
  /** Clones a whole page after the document. */
  onDuplicatePage?: (pageIndex: number) => void;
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
  'shape',
  'pagebreak',
];

const PX_PER_MM = 96 / 25.4;

type DragState = { id: string; dy: number; beforeId: string | null };
type FrameEdits = Record<string, BlockFrame>;
type SnapDraft = { page: number; x: number | null; y: number | null; label?: string | null };

export function DocPages({
  doc,
  editing = true,
  zoom = 1,
  onPatch,
  onUploadImage,
  actions,
  className,
  limit,
  onGuidesChange,
  onPatchFrames,
  onPagesPlanned,
  onPagesChange,
  onOpenImageLibrary,
  onlyPage,
  pagesPlan,
  fontFaces = true,
  exportable = true,
  comments = [],
  onSelectThread,
  onEditFurniture,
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
  onGuidesChange?: (guides: GuideLines) => void;
  onPatchFrames?: (updates: { id: string; frame: BlockFrame }[]) => void;
  /** Reports the planned page count (thumbnails, page rail). */
  onPagesPlanned?: (count: number) => void;
  /** Reports the full plan so a rail can render thumbnails without re-measuring. */
  onPagesChange?: (pages: PageRecord[]) => void;
  /**
   * A plan computed elsewhere (the canvas). Thumbnails pass this so they skip
   * the hidden measuring document and the resize observer entirely: drawing
   * a dozen miniatures must not re-measure a dozen full documents on keypress.
   */
  pagesPlan?: PageRecord[];
  /** The canvas emits the faces; thumbnails inherit them from the page. */
  fontFaces?: boolean;
  /** Exclude these pages from PDF export (thumbnails are not document pages). */
  exportable?: boolean;
  onOpenImageLibrary?: (blockId: string) => void;
  /** Render just this page index (thumbnail rail). */
  onlyPage?: number;
  /** Review comments, drawn as pins on their pages. */
  comments?: CommentThread[];
  onSelectThread?: (id: string) => void;
  /** Opens the design panel on a band. Only the editor passes this. */
  onEditFurniture?: (kind: 'header' | 'footer') => void;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [ownPages, setOwnPages] = useState<PageRecord[]>([]);
  const pages = pagesPlan ?? ownPages;
  const [fontsReady, setFontsReady] = useState(false);
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);
  const [dragging, setDragging] = useState<DragState | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [frameEdits, setFrameEdits] = useState<FrameEdits>({});
  const [snapDraft, setSnapDraft] = useState<SnapDraft | null>(null);

  const dragRef = useRef<{ id: string; startY: number; dy: number; beforeId: string | null } | null>(
    null,
  );
  const frameRef = useRef<{
    id: string;
    entries: { id: string; frame: BlockFrame }[];
    frame: BlockFrame;
    startX: number;
    startY: number;
    pxPerMm: number;
    mode: 'move' | 'resize';
    page: number;
    preserveAspect?: boolean;
  } | null>(null);

  const guides: GuideLines = doc.guides ?? { x: [], y: [] };

  // The noir mark is drawn from the cover logo, so the body only gives up
  // space for it when the mark will actually print.
  const hasChrome = useMemo(() => {
    if (doc.theme.preset !== 'noir') return false;
    const cover = doc.blocks.find((block) => block.type === 'cover');
    return Boolean(cover && cover.type === 'cover' && cover.logo);
  }, [doc.blocks, doc.theme.preset]);

  const insets = useMemo(() => pageInsets(doc.theme, { chrome: hasChrome }), [doc.theme, hasChrome]);

  // Every edge worth snapping to: margins, page centre, the document's guides
  // and the other blocks on the sheet.
  const snapTargets = useMemo(() => {
    const blocks = frameSnapTargets(doc.blocks, []);
    return {
      xs: [0, 20, SHEET.w / 2, SHEET.w - 20, SHEET.w, ...guides.x, ...blocks.xs],
      ys: [0, 22, SHEET.h / 2, 275, SHEET.h, ...guides.y, ...blocks.ys],
    };
  }, [doc.blocks, guides.x, guides.y]);

  const selectedBlocks = useMemo(
    () => doc.blocks.filter((block) => selected.includes(block.id)),
    [doc.blocks, selected],
  );

  const applyFrames = useCallback(
    (updates: { id: string; frame: BlockFrame }[]) => {
      if (onPatchFrames) {
        onPatchFrames(updates);
        return;
      }
      updates.forEach((update) => onPatch(update.id, { frame: update.frame }));
    },
    [onPatch, onPatchFrames],
  );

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
    if (!host || pagesPlan) return;

    // The measuring page hugs its content so a late webfont swap or a resize
    // re-runs the split instead of being measured against a stale height.
    // Bands and the noir mark take space from the body, so the plan must not
    // give a block room that the printed page does not have.
    const contentHeight =
      ((contentHeightMm(pageMargins(doc.theme)) - insets.top - insets.bottom) * 96) / 25.4;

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

      setOwnPages(planPages(doc.blocks, metrics, contentHeight));
    };

    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(host);
    const id = window.setTimeout(compute, 120);
    return () => {
      observer.disconnect();
      window.clearTimeout(id);
    };
  }, [doc.blocks, doc.theme, fontsReady, insets.bottom, insets.top, pagesPlan]);

  const total = Math.max(pages.length, 1);

  useEffect(() => {
    if (pagesPlan) return;
    onPagesPlanned?.(pages.length);
  }, [onPagesPlanned, pages.length, pagesPlan]);

  useEffect(() => {
    if (pagesPlan) return;
    onPagesChange?.(pages);
  }, [onPagesChange, pages, pagesPlan]);

  // Chrome comes from the document itself: the mark is whatever the cover
  // carries, and the studio URL is the theme's. A noir document that supplies
  // neither prints neither.
  const noirLogo = useMemo(() => {
    const cover = doc.blocks.find((block) => block.type === 'cover');
    return cover && cover.type === 'cover' ? cover.logo : undefined;
  }, [doc.blocks]);

  const studioUrl = doc.theme.siteUrl?.trim();
  const margins = useMemo(() => pageMargins(doc.theme), [doc.theme]);
  const padding = useMemo(() => pagePaddingCss(margins), [margins]);
  const pageStyle = useMemo(
    () =>
      ({
        ['--doc-accent' as string]: doc.theme.accent,
        // Furniture and the page background align with the printed margins.
        ['--doc-margin-top' as string]: `${margins.top}mm`,
        ['--doc-margin-right' as string]: `${margins.right}mm`,
        ['--doc-margin-bottom' as string]: `${margins.bottom}mm`,
        ['--doc-margin-left' as string]: `${margins.left}mm`,
        // The bands read these so they can hug the body on every page.
        ['--doc-pad-top' as string]: `${margins.top}mm`,
        ['--doc-pad-bottom' as string]: `${margins.bottom}mm`,
        ...padding,
        ...themeVars(doc.theme),
      }) as React.CSSProperties,
    [margins, doc.theme, padding],
  );

  const documentTitle = useMemo(() => {
    const cover = doc.blocks.find((block) => block.type === 'cover');
    return cover && cover.type === 'cover' ? cover.title : '';
  }, [doc.blocks]);
  const numberStyle = pageNumberStyle(doc.theme);
  const header = headerBand(doc.theme);
  const footer = footerBand(doc.theme);

  // Copy that outgrew its frame is scaled down instead of clipped.
  useLayoutEffect(() => {
    if (!editing) return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-fit-frame]'));
    for (const node of nodes) {
      const inner = node.firstElementChild as HTMLElement | null;
      if (!inner) continue;
      inner.style.zoom = '1';
      const available = node.clientHeight;
      const needed = inner.scrollHeight;
      inner.style.zoom = needed > available && available > 0 ? String(Math.max(0.4, available / needed)) : '1';
    }
  }, [doc.blocks, editing, pages]);

  const findDropTarget = useCallback((clientY: number, dragId: string): string | null => {
    const slots = Array.from(document.querySelectorAll<HTMLElement>('[data-page-index] [data-mid]'));
    for (const slot of slots) {
      const id = slot.dataset.mid ?? '';
      if (!id || id === dragId) continue;
      const rect = slot.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return id;
    }
    return null;
  }, []);

  const autoScroll = useCallback((clientY: number) => {
    const container = document.querySelector<HTMLElement>('[data-canvas-scroll]');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (clientY < rect.top + 80) container.scrollTop -= 18;
    else if (clientY > rect.bottom - 80) container.scrollTop += 18;
  }, []);

  const beginReorder = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, blockId: string) => {
      if (!editing || !actions.onReorder) return;
      event.preventDefault();
      event.stopPropagation();

      dragRef.current = { id: blockId, startY: event.clientY, dy: 0, beforeId: blockId };

      const move = (ev: PointerEvent) => {
        const state = dragRef.current;
        if (!state) return;
        state.dy = ev.clientY - state.startY;
        state.beforeId = findDropTarget(ev.clientY, state.id);
        setDragging({ id: state.id, dy: state.dy, beforeId: state.beforeId });
        autoScroll(ev.clientY);
      };

      const finish = (commit: boolean) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('keydown', escape);
        const state = dragRef.current;
        dragRef.current = null;
        setDragging(null);
        if (commit && state && state.beforeId !== state.id) {
          actions.onReorder?.(state.id, state.beforeId);
        }
      };

      const up = () => finish(true);
      const cancel = () => finish(false);
      const escape = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') finish(false);
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', escape);
    },
    [actions, autoScroll, editing, findDropTarget],
  );

  const beginFrameDrag = useCallback(
    (
      event: React.PointerEvent<HTMLElement>,
      block: Block,
      mode: 'move' | 'resize',
      pageIndex = 0,
    ) => {
      if (!editing) return;
      const target = event.target as HTMLElement;
      // The object bar is chrome, but its grip is the one control that moves
      // the block, so a block covered by its own text is still draggable.
      // A locked frame stays put: text is still editable, but nothing moves.
      if (block.frame?.locked) return;
      const grip = target.closest('[data-drag-handle]');
      if (
        !grip &&
        (target.closest('[contenteditable="true"]') ||
          target.closest('button') ||
          target.closest('input') ||
          target.closest('select') ||
          target.closest('[data-no-drag]'))
      ) {
        return;
      }
      event.preventDefault();

      // Shift extends the selection; a plain drag selects what it grabs.
      const already = selected.includes(block.id);
      if (event.shiftKey && !grip) {
        setSelected(already ? selected.filter((id) => id !== block.id) : [...selected, block.id]);
        if (already) return;
      } else if (!already) {
        setSelected([block.id]);
      }

      const frame: BlockFrame = block.frame ?? defaultFrame();
      // Dragging any block of a selection moves the whole selection.
      const chosen = already && !event.shiftKey ? selectedBlocks : [block];
      let entries = (chosen.length > 0 ? chosen : [block]).map((entry) => ({
        id: entry.id,
        // The grabbed block starts from exactly the frame on screen, even when
        // the stored document has no frame for it yet.
        frame: entry.id === block.id ? frame : entry.frame ?? defaultFrame(),
      }));

      // Alt-drag leaves the originals behind and moves fresh copies.
      if (event.altKey && mode === 'move' && actions.onInsertBlocks) {
        const breakId = pages[pageIndex]?.breakId ?? null;
        const clones = duplicateBlocks(chosen);
        if (clones.length > 0) {
          actions.onInsertBlocks(breakId, clones);
          entries = clones.map((clone, index) => ({
            id: clone.id,
            frame: clone.frame ?? entries[index]?.frame ?? defaultFrame(),
          }));
          setSelected(clones.map((clone) => clone.id));
        }
      }

      frameRef.current = {
        id: entries[0]?.id ?? block.id,
        entries,
        frame: { ...(entries[0]?.frame ?? frame) },
        startX: event.clientX,
        startY: event.clientY,
        pxPerMm: PX_PER_MM * zoom,
        mode,
        page: pageIndex,
        preserveAspect: block.type === 'image',
      };

      // The preview lives in a closure so the patch on pointerup writes
      // exactly the frames that were last painted, with no render lag.
      let latest: { id: string; frame: BlockFrame }[] | null = null;

      const move = (ev: PointerEvent) => {
        const state = frameRef.current;
        if (!state) return;
        let dx = (ev.clientX - state.startX) / state.pxPerMm;
        let dy = (ev.clientY - state.startY) / state.pxPerMm;
        if (!latest && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;

        if (state.mode === 'resize') {
          const noSnap = ev.altKey;
          const aspect =
            ev.shiftKey && state.preserveAspect
              ? state.frame.w / Math.max(1, frameHeight(state.frame))
              : undefined;
          const raw = resizeFrame(state.frame, dx, dy, aspect);
          const right = noSnap ? raw.x + raw.w : pull(snapTargets.xs, raw.x + raw.w);
          const bottom = noSnap
            ? raw.y + frameHeight(raw)
            : pull(snapTargets.ys, raw.y + frameHeight(raw));
          const next = clampFrame({
            ...raw,
            w: Math.max(10, Math.min(SHEET.w - raw.x, snap(right - raw.x))),
            h: Math.max(6, Math.min(SHEET.h - raw.y, snap(bottom - raw.y))),
          });
          latest = [{ id: state.id, frame: next }];
          setFrameEdits({ [state.id]: next });
          setSnapDraft(null);
          return;
        }

        // Shift after the drag has started locks the dominant axis.
        if (ev.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
          else dx = 0;
        }

        const noSnap = ev.altKey;
        let stepX = dx;
        let stepY = dy;
        if (noSnap) {
          setSnapDraft(null);
        } else {
          const rawX = state.frame.x + dx;
          const rawY = state.frame.y + dy;
          const height = state.frame.h ?? 30;
          // Equal-spacing targets join the sheet's edges and guides, so a block
          // dragged beside two others lands on their rhythm.
          const movingIds = state.entries.map((entry) => entry.id);
          const objectEntries = doc.blocks
            .filter((entry) => entry.frame)
            .map((entry) => ({ id: entry.id, frame: entry.frame }));
          const xs = [
            ...snapTargets.xs,
            ...equalGapTargets(objectEntries, state.frame, 'x', movingIds),
          ];
          const ys = [
            ...snapTargets.ys,
            ...equalGapTargets(objectEntries, state.frame, 'y', movingIds),
          ];
          // Only an edge that really landed on a guide may win; comparing a
          // snapped edge with a merely rounded one used to defeat the guide.
          const xOptions: { value: number; line: number; distance: number }[] = [];
          const yOptions: { value: number; line: number; distance: number }[] = [];
          const left = snapEdge(xs, rawX);
          const right = snapEdge(xs, rawX + state.frame.w);
          const top = snapEdge(ys, rawY);
          const bottom = snapEdge(ys, rawY + height);
          if (left !== null) {
            xOptions.push({ value: left, line: left, distance: Math.abs(left - rawX) });
          }
          if (right !== null) {
            xOptions.push({
              value: right - state.frame.w,
              line: right,
              distance: Math.abs(right - (rawX + state.frame.w)),
            });
          }
          if (top !== null) {
            yOptions.push({ value: top, line: top, distance: Math.abs(top - rawY) });
          }
          if (bottom !== null) {
            yOptions.push({
              value: bottom - height,
              line: bottom,
              distance: Math.abs(bottom - (rawY + height)),
            });
          }

          const nearestX = xOptions.length
            ? xOptions.reduce((best, option) => (option.distance < best.distance ? option : best))
            : null;
          const nearestY = yOptions.length
            ? yOptions.reduce((best, option) => (option.distance < best.distance ? option : best))
            : null;

          stepX = (nearestX?.value ?? snap(rawX)) - state.frame.x;
          stepY = (nearestY?.value ?? snap(rawY)) - state.frame.y;
          setSnapDraft({
            page: state.page,
            x: nearestX?.line ?? null,
            y: nearestY?.line ?? null,
            label: nearestX
              ? `${Math.round((nearestX.value - state.frame.x) * 10) / 10}mm`
              : nearestY
                ? `${Math.round((nearestY.value - state.frame.y) * 10) / 10}mm`
                : null,
          });
        }

        const updates = moveFrames(state.entries, stepX, stepY);
        latest = updates;
        setFrameEdits(Object.fromEntries(updates.map((entry) => [entry.id, entry.frame])));

        autoScroll(ev.clientY);
      };

      const finish = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        frameRef.current = null;
        setFrameEdits({});
        setSnapDraft(null);
        // Only write when the pointer actually moved, so a click stays a click.
        if (latest) applyFrames(latest);
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [
      actions,
      applyFrames,
      autoScroll,
      doc.blocks,
      editing,
      pages,
      selected,
      selectedBlocks,
      snapTargets,
      zoom,
    ],
  );

  const alignSelection = useCallback(
    (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
      const frames = selectedBlocks.map((block) => ({
        id: block.id,
        frame: { ...(block.frame ?? { x: 0, y: 0, w: 150 }) } as BlockFrame,
      }));
      if (frames.length === 0) return;

      // One block aligns to the sheet's content box; several align to each other.
      const single = frames.length === 1;
      const minX = single ? 20 : Math.min(...frames.map((entry) => entry.frame.x));
      const maxX = single ? 190 : Math.max(...frames.map((entry) => entry.frame.x + entry.frame.w));
      const minY = single ? 22 : Math.min(...frames.map((entry) => entry.frame.y));
      const maxY = single
        ? 275
        : Math.max(...frames.map((entry) => entry.frame.y + (entry.frame.h ?? 30)));

      applyFrames(
        frames.map(({ id, frame }) => {
          let { x, y } = frame;
          const height = frame.h ?? 30;
          if (mode === 'left') x = minX;
          if (mode === 'center') x = snap(minX + (maxX - minX - frame.w) / 2);
          if (mode === 'right') x = snap(maxX - frame.w);
          if (mode === 'top') y = minY;
          if (mode === 'middle') y = snap(minY + (maxY - minY - height) / 2);
          if (mode === 'bottom') y = snap(maxY - height);
          return { id, frame: { ...frame, x, y } };
        }),
      );
    },
    [applyFrames, selectedBlocks],
  );

  const distribute = useCallback(
    (axis: 'x' | 'y') => {
      if (selectedBlocks.length < 3) return;
      const frames = selectedBlocks.map((block) => ({
        id: block.id,
        frame: { ...(block.frame ?? { x: 0, y: 0, w: 150 }) } as BlockFrame,
      }));
      const size = (frame: BlockFrame) => (axis === 'x' ? frame.w : (frame.h ?? 30));
      const sorted = [...frames].sort((a, b) =>
        axis === 'x' ? a.frame.x - b.frame.x : a.frame.y - b.frame.y,
      );
      const start = axis === 'x' ? sorted[0].frame.x : sorted[0].frame.y;
      const end =
        axis === 'x'
          ? Math.max(...sorted.map((entry) => entry.frame.x + entry.frame.w))
          : Math.max(...sorted.map((entry) => entry.frame.y + size(entry.frame)));
      const used = sorted.reduce((total, entry) => total + size(entry.frame), 0);
      const gap = (end - start - used) / (sorted.length - 1);
      let cursor = start;
      applyFrames(
        sorted.map((entry) => {
          const next = {
            ...entry.frame,
            ...(axis === 'x' ? { x: snap(cursor) } : { y: snap(cursor) }),
          };
          cursor += size(entry.frame) + gap;
          return { id: entry.id, frame: next };
        }),
      );
    },
    [applyFrames, selectedBlocks],
  );

  const matchSize = useCallback(
    (axis: 'w' | 'h') => {
      if (selectedBlocks.length < 2) return;
      const frames = selectedBlocks.map((block) => ({
        id: block.id,
        frame: { ...(block.frame ?? { x: 0, y: 0, w: 150 }) } as BlockFrame,
      }));
      const target = Math.max(...frames.map((entry) => (axis === 'w' ? entry.frame.w : (entry.frame.h ?? 30))));
      applyFrames(
        frames.map((entry) => ({ id: entry.id, frame: { ...entry.frame, [axis]: snap(target) } })),
      );
    },
    [applyFrames, selectedBlocks],
  );

  const nudge = useCallback(
    (dx: number, dy: number) => {
      applyFrames(moveFrames(selectedBlocks, dx, dy));
    },
    [applyFrames, selectedBlocks],
  );

  const restack = useCallback(
    (blockId: string, mode: 'front' | 'back') => {
      const entries = doc.blocks
        .filter((entry) => entry.frame)
        .map((entry) => ({ id: entry.id, frame: entry.frame }));
      const updates = stackFrames(entries, blockId, mode);
      if (updates) applyFrames(updates);
    },
    [applyFrames, doc.blocks],
  );

  /** Keyboard on the sheet: nudge, delete and dismiss a selection. */
  useEffect(() => {
    if (!editing || selected.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
      if (typing) return;

      if (event.key === 'Escape') {
        setSelected([]);
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        const ids = [...selected];
        setSelected([]);
        if (actions.onDeleteMany) actions.onDeleteMany(ids);
        else ids.forEach((id) => actions.onDelete(id));
        return;
      }
      if (!event.key.startsWith('Arrow')) return;
      const step = event.shiftKey ? 10 : 1;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      if (dx === 0 && dy === 0) return;
      event.preventDefault();
      applyFrames(moveFrames(selectedBlocks.filter((block) => block.frame), dx, dy));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, applyFrames, editing, selected, selectedBlocks]);

  /** Drops image files onto a page, at the pointer where that is meaningful. */
  const insertImageFiles = useCallback(
    (files: File[], pageIndex: number, point: { x: number; y: number }, afterId?: string | null) => {
      if (!actions.onInsertImageAt) return;
      const page = pages[pageIndex];
      const free = page?.render === 'free';
      for (const file of files) {
        if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) continue;
        actions.onInsertImageAt({
          breakId: page?.breakId ?? null,
          frame: free
            ? clampFrame({ x: point.x, y: point.y, w: 70, h: 50 })
            : defaultFrame(),
          file,
          afterId: afterId ?? null,
          free,
        });
      }
    },
    [actions, pages],
  );

  const pointOnPage = (
    event: { clientX: number; clientY: number; currentTarget: HTMLElement },
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return pointToSheet(
      (event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height,
    );
  };

  // Canvas clipboard: copy, cut and paste whole blocks. A ref, so a paste
  // never leaks into another document opened in the same tab.
  const blockClipboard = useRef<Block[]>([]);
  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (selected.length === 0) return;
      const key = event.key.toLowerCase();
      if (key === 'c' || key === 'x') {
        blockClipboard.current = copyBlocks(selectedBlocks);
        if (key === 'x') {
          const ids = [...selected];
          setSelected([]);
          if (actions.onDeleteMany) actions.onDeleteMany(ids);
        }
        return;
      }
      if (key !== 'v' || blockClipboard.current.length === 0) return;
      if (!actions.onInsertBlocks) return;
      event.preventDefault();
      const anchorId = selectedBlocks[0]?.id;
      const pageIndex = pages.findIndex((page) =>
        page.items.some((item) => item.block.id === anchorId),
      );
      actions.onInsertBlocks(pages[pageIndex]?.breakId ?? null, pasteBlocks(blockClipboard.current));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, editing, pages, selected, selectedBlocks]);

  return (
    <div className={clsx('relative', className)}>
      {fontFaces ? <FontFaces doc={doc} /> : null}
      {/* Hidden measuring copy at true A4 size (never transformed). */}
      {pagesPlan ? null : (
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
          <div
            key={block.id}
            data-mid={block.id}
            data-block-type={block.type}
            data-level={block.type === 'heading' ? block.level : undefined}
            className="doc-slot"
            style={spacingToCss(block.style)}
          >
            <BlockView block={block} editing={false} onPatch={() => {}} />
          </div>
        ))}
      </div>
      )}

      <div
        className={clsx('flex flex-col items-center', editing && 'doc-editing')}
        // `zoom` (rather than transform) keeps the layout box in step with the
        // scale, so a fitted page never overflows its container sideways.
        style={{ zoom }}
      >
        {editing && !limit ? (
          <div className="sticky top-0 z-20 flex items-end gap-1.5 self-stretch pl-[6mm]">
            <HorizontalRuler
              guides={guides}
              onChange={(next) => onGuidesChange?.(next)}
            />
          </div>
        ) : null}

        <div className="flex items-start gap-1.5">
          {editing && !limit ? (
            <VerticalRuler guides={guides} onChange={(next) => onGuidesChange?.(next)} />
          ) : null}

          <div className={clsx('flex flex-col items-center gap-8', editing && 'doc-editing')}>
        {(typeof onlyPage === 'number'
          ? pages.slice(onlyPage, onlyPage + 1)
          : limit
            ? pages.slice(0, limit)
            : pages
        ).map((page) => {
          const pageIndex = pages.indexOf(page);
          const breakBlock = page.breakId
            ? doc.blocks.find((block) => block.id === page.breakId)
            : undefined;

          // A cover is full-bleed and prints no bands, so it keeps the plain
          // margins. Every other page makes room for its header and footer.
          const isCoverPage = page.tone === 'cover';
          const padTop = margins.top + (isCoverPage ? 0 : insets.top);
          const padBottom = margins.bottom + (isCoverPage ? 0 : insets.bottom);
          const pageStyleHere = {
            ...pageStyle,
            paddingTop: `${padTop}mm`,
            paddingBottom: `${padBottom}mm`,
            ['--doc-pad-top' as string]: `${padTop}mm`,
            ['--doc-pad-bottom' as string]: `${padBottom}mm`,
          } as React.CSSProperties;

          return (
            <div key={pageIndex} className="flex w-full flex-col items-center gap-2">
              {breakBlock && !limit && typeof onlyPage !== 'number' ? (
                <BreakBar block={breakBlock} editing={editing} onPatch={onPatch} />
              ) : null}

              <div
                data-doc-page=""
                data-export-skip={exportable ? undefined : ''}
                data-page-index={pageIndex}
                className="doc-page shadow-[0_1px_2px_rgba(23,24,27,0.05),0_18px_44px_-24px_rgba(23,24,27,0.42)]"
                data-preset={doc.theme.preset}
                data-tone={page.tone}
                data-layout={page.render}
                data-date={doc.theme.footerLabel}
                style={pageStyleHere}
                onDragOver={(event) => {
                  if (!editing) return;
                  if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
                }}
                onDrop={(event) => {
                  if (!editing) return;
                  // File types are checked once, in insertImageFiles.
                  const files = Array.from(event.dataTransfer.files);
                  if (files.length === 0) return;
                  event.preventDefault();
                  const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-mid]');
                  insertImageFiles(files, pageIndex, pointOnPage(event), hit?.dataset.mid ?? null);
                }}
                onPaste={(event) => {
                  if (!editing) return;
                  const files = Array.from(event.clipboardData.files);
                  if (files.length === 0) return;
                  event.preventDefault();
                  insertImageFiles(files, pageIndex, { x: 70, y: 90 });
                }}
                onDoubleClick={(event) => {
                  if (!editing || !event.altKey || !actions.onAddCommentAt) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-mid]');
                  actions.onAddCommentAt(pageIndex, pointOnPage(event), hit?.dataset.mid);
                }}
              >
                {backgroundFor(doc.theme, page.background) ? (
                  <div
                    className="doc-page-bg"
                    aria-hidden
                    style={backgroundCss(backgroundFor(doc.theme, page.background)) ?? undefined}
                  />
                ) : null}

                {editing && (guides.x.length > 0 || guides.y.length > 0) ? (
                  <div data-print-hide className="doc-guides" aria-hidden>
                    {guides.x.map((value, index) => (
                      <span
                        key={`gx-${index}`}
                        className="doc-guide doc-guide--x"
                        style={{ left: `${value}mm` }}
                      />
                    ))}
                    {guides.y.map((value, index) => (
                      <span
                        key={`gy-${index}`}
                        className="doc-guide doc-guide--y"
                        style={{ top: `${value}mm` }}
                      />
                    ))}
                  </div>
                ) : null}

                {doc.theme.preset === 'noir' && page.tone !== 'cover' ? (
                  <div className="doc-chrome" aria-hidden>
                    {noirLogo ? <img className="doc-chrome__logo" src={noirLogo} alt="" /> : null}
                    <span className="doc-chrome__dots" />
                    <div className="doc-chrome__bleed">
                      <span className="a" />
                      <span className="b" />
                    </div>
                    {page.tone === 'dark-flat' && studioUrl ? (
                      <span className="doc-chrome__site">{studioUrl}</span>
                    ) : null}
                  </div>
                ) : null}

                {page.render === 'free' ? (
                  <div
                    className={clsx('doc-flow doc-canvas', editing && 'doc-canvas--editing')}
                    onDoubleClick={(event) => {
                      if (!editing || !actions.onInsertAt) return;
                      if (event.target !== event.currentTarget) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      const point = pointToSheet(
                        (event.clientX - rect.left) / rect.width,
                        (event.clientY - rect.top) / rect.height,
                      );
                      actions.onInsertAt(
                        page.breakId ?? null,
                        'paragraph',
                        clampFrame({ x: point.x - 4, y: point.y - 4, w: 110 }),
                      );
                    }}
                  >
                    {snapDraft && snapDraft.page === pageIndex ? (
                      <div className="doc-snap-lines" data-print-hide aria-hidden>
                        {snapDraft.x !== null ? (
                          <span className="doc-snap-line--x" style={{ left: `${snapDraft.x}mm` }} />
                        ) : null}
                        {snapDraft.y !== null ? (
                          <span className="doc-snap-line--y" style={{ top: `${snapDraft.y}mm` }} />
                        ) : null}
                        {snapDraft.label ? (
                          <span
                            className="doc-snap-label"
                            style={{
                              left: `${snapDraft.x ?? 0}mm`,
                              top: `${snapDraft.y ?? 0}mm`,
                            }}
                          >
                            {snapDraft.label}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {page.items.length === 0 ? (
                      <CanvasHint
                        // Thumbnails are buttons already, so only the editable
                        // sheet offers the insert controls.
                        onCreate={
                          editing && actions.onInsertAt
                            ? (type) =>
                                actions.onInsertAt?.(
                                  page.breakId ?? null,
                                  type,
                                  defaultFrame(page.items.length),
                                )
                            : undefined
                        }
                      />
                    ) : (
                      page.items.map((item, itemIndex) => {
                        const block = item.block;
                        const base = block.frame ?? defaultFrame(itemIndex);
                        const live = frameEdits[block.id] ?? base;
                        if (live.hidden) return null;
                        const isSelected = selected.includes(block.id);
                        const valign = block.style?.valign;
                        return (
                          <div
                            key={item.key}
                            data-mid={block.id}
                            data-locked={live.locked ? 'true' : undefined}
                            className={clsx(
                              'doc-canvas__item',
                              editing && !live.locked && 'doc-canvas__item--editing',
                              live.locked && 'doc-canvas__item--locked',
                              isSelected && 'doc-canvas__item--selected',
                            )}
                            style={{
                              ...frameToCss(live),
                              ...(live.h
                                ? {
                                    display: 'flex',
                                    flexDirection: 'column' as const,
                                    justifyContent:
                                      valign === 'middle'
                                        ? 'center'
                                        : valign === 'bottom'
                                          ? 'flex-end'
                                          : 'flex-start',
                                  }
                                : {}),
                            }}
                            onPointerDown={(event) =>
                              beginFrameDrag(event, { ...block, frame: base }, 'move', pageIndex)
                            }
                          >
                            {editing ? (
                              <div
                                data-print-hide
                                data-no-drag
                                className="doc-frame-bar"
                                contentEditable={false}
                                style={live.x > SHEET.w / 2 ? { left: 'auto', right: 0 } : undefined}
                              >
                                <button
                                  type="button"
                                  data-drag-handle
                                  aria-label="Drag block"
                                  title="Drag block (hold Shift to lock the axis)"
                                  className="cursor-grab"
                                  onPointerDown={(event) => {
                                    event.stopPropagation();
                                    beginFrameDrag(event, { ...block, frame: live }, 'move', pageIndex);
                                  }}
                                >
                                  <GripVertical className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Bring to front"
                                  title="Bring to front"
                                  onClick={() => restack(block.id, 'front')}
                                >
                                  <BringToFront className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Send to back"
                                  title="Send to back"
                                  onClick={() => restack(block.id, 'back')}
                                >
                                  <SendToBack className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Rotate 5 degrees"
                                  title="Rotate 5°"
                                  onClick={() =>
                                    onPatch(block.id, {
                                      frame: {
                                        ...live,
                                        rot: ((((live.rot ?? 0) + 5) % 360) + 360) % 360,
                                      },
                                    })
                                  }
                                >
                                  <RotateCw className="size-3" />
                                </button>
                                {live.rot ? (
                                  <button
                                    type="button"
                                    aria-label="Reset rotation"
                                    title="Reset rotation"
                                    onClick={() => onPatch(block.id, { frame: { ...live, rot: 0 } })}
                                  >
                                    <RotateCcw className="size-3" />
                                  </button>
                                ) : null}
                                <span className="mx-0.5 h-3 w-px bg-[#e2dbcf]" />
                                <button
                                  type="button"
                                  aria-label="Insert block after"
                                  title="Insert block after"
                                  onClick={() =>
                                    setOpenMenuFor(openMenuFor === block.id ? null : block.id)
                                  }
                                >
                                  <Plus className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Duplicate block"
                                  title="Duplicate"
                                  onClick={() => actions.onDuplicate(block.id)}
                                >
                                  <Copy className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete block"
                                  title="Delete"
                                  className="text-[#a8432f]"
                                  onClick={() => actions.onDelete(block.id)}
                                >
                                  <Trash2 className="size-3" />
                                </button>
                                <span className="tabular-nums">
                                  {Math.round(live.x)}·{Math.round(live.y)} · {Math.round(live.w)}mm
                                </span>

                                {openMenuFor === block.id ? (
                                  <div className="absolute left-0 top-[calc(100%+4px)] z-20 w-[168px] overflow-hidden rounded-[5pt] border border-[#e2dbcf] bg-[#fffdf8] p-1 shadow-lg">
                                    {INSERTABLE.map((type) => (
                                      <button
                                        key={type}
                                        onClick={() => {
                                          // A block added to the sheet gets a stored
                                          // frame, so its first drag starts where
                                          // it was drawn.
                                          if (actions.onInsertAt) {
                                            actions.onInsertAt(
                                              block.id,
                                              type,
                                              clampFrame({
                                                x: live.x + 6,
                                                y: live.y + 6,
                                                w: Math.min(110, Math.max(40, 190 - live.x)),
                                              }),
                                            );
                                          } else {
                                            actions.onInsertAfter(block.id, type);
                                          }
                                          setOpenMenuFor(null);
                                        }}
                                        className="flex w-full items-center rounded-[3pt] px-2 py-1 text-left text-[12px] text-[#3a3631] hover:bg-[#f2ece3]"
                                      >
                                        {blockLabel(type)}
                                      </button>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            ) : null}

                            {block.style?.fitFrame && live.h ? (
                              <div data-fit-frame className="min-h-0 flex-1 overflow-hidden">
                                <div>
                                  <BlockView
                                    block={block}
                                    editing={editing}
                                    onPatch={onPatch}
                                    onUploadImage={onUploadImage}
                                    onOpenImageLibrary={() => onOpenImageLibrary?.(block.id)}
                                    variant={doc.theme.preset === 'noir' ? 'noir' : undefined}
                                    fillHeight={Boolean(live.h)}
                                  />
                                </div>
                              </div>
                            ) : (
                              <BlockView
                                block={block}
                                editing={editing}
                                onPatch={onPatch}
                                onUploadImage={onUploadImage}
                                onOpenImageLibrary={() => onOpenImageLibrary?.(block.id)}
                                variant={doc.theme.preset === 'noir' ? 'noir' : undefined}
                                fillHeight={Boolean(live.h)}
                              />
                            )}

                            {editing && selected.length <= 1 && !live.locked ? (
                              <span
                                data-resize-handle=""
                                data-print-hide
                                aria-hidden
                                onPointerDown={(event) => {
                                  event.stopPropagation();
                                  beginFrameDrag(event, { ...block, frame: live }, 'resize', pageIndex);
                                }}
                              />
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  /* An oversized single block is scaled to fit rather than clipped. */
                  <div className="doc-flow" style={page.fit && page.fit < 1 ? { zoom: page.fit } : undefined}>
                    {page.items.length === 0 ? (
                      <div
                        data-print-hide
                        className="flex h-full flex-col items-center justify-center rounded-[3pt] border border-dashed border-[#dcd5c9] text-center"
                      >
                        <p className="text-[13px] font-medium text-[#8a8275]">This page is empty</p>
                        <p className="mt-1 text-[12px] text-[#a89f92]">
                          Use the button below to add your first block.
                        </p>
                      </div>
                    ) : (
                      page.items.map((item) => {
                        const block = item.block;
                        const index = doc.blocks.findIndex((b) => b.id === block.id);
                        if (block.frame?.hidden) return null;
                        const isContinuation = (item.slice?.part ?? 0) > 0;
                        const isDragged = dragging?.id === block.id;
                        const showDropLine = dragging?.beforeId === block.id && !isDragged;
                        return (
                          <div key={item.key}>
                            {showDropLine ? <div data-print-hide className="doc-drop-line" /> : null}
                            <div
                              data-mid={block.id}
                              data-block-type={block.type}
                              data-level={block.type === 'heading' ? block.level : undefined}
                              className={clsx(
                                'doc-slot group/slot',
                                isDragged && 'doc-slot--dragging',
                              )}
                              style={{
                                ...spacingToCss(block.style),
                                ...(isDragged && dragging
                                  ? { transform: `translateY(${dragging.dy}px)` }
                                  : {}),
                              }}
                            >
                              {isContinuation || !editing ? null : (
                                <div
                                  data-print-hide
                                  className="absolute right-0 top-0 z-10 flex translate-y-[-6mm] items-center gap-0.5 rounded-[4pt] border border-[#e2dbcf] bg-[#fffdf8] px-1 py-0.5 opacity-0 shadow-sm transition-opacity duration-150 focus-within:opacity-100 group-hover/slot:opacity-100"
                                >
                                  {actions.onReorder ? (
                                    <SlotButton
                                      label="Drag to move"
                                      onPointerDown={(event) => beginReorder(event, block.id)}
                                    >
                                      <GripVertical className="size-3 cursor-grab" />
                                    </SlotButton>
                                  ) : null}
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
                                    onClick={() =>
                                      setOpenMenuFor(openMenuFor === block.id ? null : block.id)
                                    }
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
                                          className="flex w-full items-center rounded-[3pt] px-2 py-1 text-left text-[12px] text-[#3a3631] hover:bg-[#f2ece3]"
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
                                onOpenImageLibrary={() => onOpenImageLibrary?.(block.id)}
                                variant={doc.theme.preset === 'noir' ? 'noir' : undefined}
                                slice={item.slice}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                    {dragging && dragging.beforeId === null ? (
                      <div data-print-hide className="doc-drop-line" />
                    ) : null}
                  </div>
                )}

                {comments
                  .filter((thread) => thread.page === pageIndex)
                  .map((thread, pinIndex) => (
                    <CommentPin
                      key={thread.id}
                      thread={thread}
                      index={pinIndex}
                      onClick={onSelectThread}
                    />
                  ))}

                {editing && !isCoverPage && onEditFurniture ? (
                  <>
                    <button
                      type="button"
                      data-print-hide
                      data-band-hit="header"
                      className="doc-band-hit doc-band-hit--header"
                      onClick={(event) => {
                        event.stopPropagation();
                        onEditFurniture('header');
                      }}
                      title="Edit the header"
                    >
                      Header · edit
                    </button>
                    <button
                      type="button"
                      data-print-hide
                      data-band-hit="footer"
                      className="doc-band-hit doc-band-hit--footer"
                      onClick={(event) => {
                        event.stopPropagation();
                        onEditFurniture('footer');
                      }}
                      title="Edit the footer"
                    >
                      Footer · edit
                    </button>
                  </>
                ) : null}

                <PageFurniture
                  pageIndex={pageIndex}
                  numberLabel={pageNumberLabel(numberStyle, pageIndex + 1, total)}
                  numberStyle={numberStyle}
                  header={header}
                  footer={footer}
                  hideOnFirst={Boolean(doc.theme.furniture?.hideOnFirst)}
                  tokens={{
                    page: pageIndex + 1,
                    pages: total,
                    title: documentTitle,
                    date: doc.theme.footerLabel,
                    studio: studioUrl,
                  }}
                />
              </div>
            </div>
          );
        })}
          </div>
        </div>
      </div>

      {editing && !limit && selectedBlocks.length > 0 ? (
        <div
          data-print-hide
          className="sticky bottom-3 z-30 mx-auto mt-3 flex w-fit flex-wrap items-center justify-center gap-1 rounded-full border border-line bg-paper/95 px-2 py-1 shadow-lift backdrop-blur"
        >
          <span className="px-1 text-[12px] font-medium text-ink">{selectedBlocks.length} selected</span>
          <BarButton label="Align left" onClick={() => alignSelection('left')}>
            Left
          </BarButton>
          <BarButton label="Align centre" onClick={() => alignSelection('center')}>
            Centre
          </BarButton>
          <BarButton label="Align right" onClick={() => alignSelection('right')}>
            Right
          </BarButton>
          <BarButton label="Align top" onClick={() => alignSelection('top')}>
            Top
          </BarButton>
          <BarButton label="Align middle" onClick={() => alignSelection('middle')}>
            Middle
          </BarButton>
          <BarButton label="Align bottom" onClick={() => alignSelection('bottom')}>
            Bottom
          </BarButton>
          <span className="mx-0.5 h-3 w-px bg-line" />
          <BarButton label="Distribute horizontally" onClick={() => distribute('x')} disabled={selectedBlocks.length < 3}>
            Dist H
          </BarButton>
          <BarButton label="Distribute vertically" onClick={() => distribute('y')} disabled={selectedBlocks.length < 3}>
            Dist V
          </BarButton>
          <BarButton label="Same width" onClick={() => matchSize('w')} disabled={selectedBlocks.length < 2}>
            Same W
          </BarButton>
          <BarButton label="Same height" onClick={() => matchSize('h')} disabled={selectedBlocks.length < 2}>
            Same H
          </BarButton>
          <span className="mx-0.5 h-3 w-px bg-line" />
          <BarButton label="Nudge left" onClick={() => nudge(-1, 0)}>
            ←
          </BarButton>
          <BarButton label="Nudge up" onClick={() => nudge(0, -1)}>
            ↑
          </BarButton>
          <BarButton label="Nudge down" onClick={() => nudge(0, 1)}>
            ↓
          </BarButton>
          <BarButton label="Nudge right" onClick={() => nudge(1, 0)}>
            →
          </BarButton>
          <button
            type="button"
            onClick={() => setSelected([])}
            className="ml-1 rounded-full px-2 py-0.5 text-[12px] text-mute hover:text-ink"
          >
            Done
          </button>
        </div>
      ) : null}

      {editing ? (
        <div className="mt-4 flex justify-center gap-2" data-print-hide>
          <button
            onClick={() => actions.onInsertAfter(null, 'paragraph')}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12px] font-medium text-ink-soft shadow-sm transition hover:border-mute/50 hover:text-ink"
          >
            <Plus className="size-3.5" />
            Add block at the end
          </button>
          <button
            onClick={() =>
              actions.onAddPage ? actions.onAddPage() : actions.onInsertAfter(null, 'pagebreak')
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12px] font-medium text-ink-soft shadow-sm transition hover:border-mute/50 hover:text-ink"
          >
            <Plus className="size-3.5" />
            Add page
          </button>
        </div>
      ) : null}
    </div>
  );
}

type FurnitureVisibility = { hideOnFirst: boolean; pageNumberStyle: PageNumberStyle };

/** Header and footer for one page, with tokens and the page number resolved. */
function PageFurniture({
  pageIndex,
  numberLabel,
  numberStyle,
  header,
  footer,
  hideOnFirst,
  tokens,
}: {
  pageIndex: number;
  numberLabel: string;
  numberStyle: PageNumberStyle;
  header?: FurnitureBand;
  footer?: FurnitureBand;
  hideOnFirst: boolean;
  tokens: TokenContext;
}) {
  const visibility: FurnitureVisibility = { hideOnFirst, pageNumberStyle: numberStyle };
  return (
    <>
      {bandIsVisible(header, visibility, pageIndex, '') ? (
        <FurnitureBandView
          band={header}
          kind="header"
          tokens={tokens}
          numberLabel=""
          numberStyle="none"
        />
      ) : null}
      {bandIsVisible(footer, visibility, pageIndex, numberLabel) ? (
        <FurnitureBandView
          band={footer}
          kind="footer"
          tokens={tokens}
          numberLabel={numberLabel}
          numberStyle={numberStyle}
        />
      ) : null}
    </>
  );
}

function FurnitureBandView({
  band,
  kind,
  tokens,
  numberLabel,
  numberStyle,
}: {
  band?: FurnitureBand;
  kind: 'header' | 'footer';
  tokens: TokenContext;
  numberLabel: string;
  numberStyle: PageNumberStyle;
}) {
  const slots = {
    left: replaceTokens(band?.left, tokens),
    center: replaceTokens(band?.center, tokens),
    right: replaceTokens(band?.right, tokens),
  };

  // The number lands in a free slot unless the copy already prints a token.
  const slot = pageNumberSlot(band, numberStyle);
  if (slot && numberLabel) {
    slots[slot] = slots[slot] ? `${slots[slot]} · ${numberLabel}` : numberLabel;
  }

  return (
    <div
      className={`doc-furniture doc-furniture--${kind}`}
      data-rule={(band?.rule ?? true) ? 'true' : undefined}
      style={{
        color: band?.color,
        fontSize: band?.size ? `${band.size}pt` : undefined,
        fontWeight: band?.bold ? 600 : undefined,
      }}
    >
      {band?.logo ? <img className="doc-furniture__logo" src={band.logo} alt="" /> : null}
      <span className="doc-furniture__slot doc-furniture__slot--left">{slots.left}</span>
      <span className="doc-furniture__slot doc-furniture__slot--center">{slots.center}</span>
      <span className="doc-furniture__slot doc-furniture__slot--right">{slots.right}</span>
    </div>
  );
}

function BarButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-full px-1.5 py-0.5 text-[12px] text-ink-soft transition hover:bg-ink/5 hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function snap(value: number): number {
  return Math.round(value * 2) / 2;
}

/** The guide an edge landed on, if any, so a spec line can be drawn. */
function snapEdge(candidates: number[], value: number, threshold = 2): number | null {
  let best: number | null = null;
  let distance = threshold;
  for (const candidate of candidates) {
    const gap = Math.abs(candidate - value);
    if (gap <= distance) {
      distance = gap;
      best = candidate;
    }
  }
  return best === null ? null : snap(best);
}

/** Pulls a coordinate onto the nearest guide, margin or neighbouring edge. */
function pull(candidates: number[], value: number, threshold = 2): number {
  let best = value;
  let distance = threshold;
  for (const candidate of candidates) {
    const gap = Math.abs(candidate - value);
    if (gap < distance) {
      distance = gap;
      best = candidate;
    }
  }
  return snap(best);
}

function CanvasHint({ onCreate }: { onCreate?: (type: BlockType) => void }) {
  const choices: BlockType[] = ['paragraph', 'heading', 'image', 'shape'];
  return (
    <div
      data-print-hide
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
    >
      <p className="text-[13px] font-medium text-[#8a8275]">Empty canvas page</p>
      <p className="mt-1 max-w-[80mm] text-[12px] text-[#a89f92]">
        Double-click anywhere on the sheet, or start with a block.
      </p>
      {onCreate ? (
        <div
          contentEditable={false}
          className="pointer-events-auto mt-3 flex flex-wrap justify-center gap-1.5"
        >
          {choices.map((type) => (
            <button
              key={type}
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => onCreate(type)}
              className="rounded-full border border-[#dcd5c9] bg-[#fffdf8] px-2.5 py-1 text-[12px] font-medium text-[#4b453d] shadow-sm transition hover:border-[var(--doc-accent)]/60 hover:text-[#17181b]"
            >
              {blockLabel(type)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The handle for a page break: invisible in print, editable on screen. */
function BreakBar({
  block,
  editing,
  onPatch,
}: {
  block: Block;
  editing: boolean;
  onPatch: PatchFn;
}) {
  if (!editing || block.type !== 'pagebreak') return null;
  const free = block.layout === 'free';
  return (
    <div
      data-print-hide
      contentEditable={false}
      className="flex w-full max-w-[210mm] flex-wrap items-center gap-1.5 rounded-[6px] border border-dashed border-[#cfc5b6] bg-[#faf6ee]/85 px-2 py-1 text-[12px] text-[#8a8275]"
    >
      <span className="font-medium uppercase tracking-[0.14em]">Page break</span>
      <button
        type="button"
        onClick={() => onPatch(block.id, { layout: 'flow' })}
        className={clsx(
          'rounded-[4px] px-1.5 py-0.5 transition',
          !free ? 'bg-[#17181b] text-white' : 'hover:bg-[#ece5d9]',
        )}
      >
        Flow
      </button>
      <button
        type="button"
        onClick={() => onPatch(block.id, { layout: 'free' })}
        className={clsx(
          'rounded-[4px] px-1.5 py-0.5 transition',
          free ? 'bg-[#17181b] text-white' : 'hover:bg-[#ece5d9]',
        )}
      >
        Canvas
      </button>
      <select
        value={block.tone ?? 'band'}
        onChange={(event) => onPatch(block.id, { tone: event.target.value })}
        aria-label="Page surface"
        className="ml-auto rounded-[4px] border border-[#e2dbcf] bg-white/80 px-1 py-0.5 text-[12px]"
      >
        <option value="dark">Black</option>
        <option value="dark-flat">Black, no URL</option>
        <option value="band">Green band</option>
        <option value="light">White</option>
        <option value="split">Split</option>
      </select>
    </div>
  );
}

function SlotButton({
  children,
  label,
  onClick,
  onPointerDown,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick?: () => void;
  onPointerDown?: (event: React.PointerEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onPointerDown}
      className={clsx(
        'rounded-[3pt] p-1 transition-colors disabled:opacity-30',
        danger ? 'text-[#a8432f] hover:bg-[#f7e7e2]' : 'text-[#6b645a] hover:bg-[#f2ece3]',
      )}
    >
      {children}
    </button>
  );
}
