import type { Block, BlockFrame } from './schema';

/**
 * Frames are stored in sheet millimetres: 0,0 is the top-left corner of the
 * A4 page, the same space the rulers, the guides and the print page use. The
 * helpers here are pure so the snapping rules can be tested without a browser.
 */

export const SHEET = { w: 210, h: 297 } as const;

/** The text column a block lands in when it is dropped onto a free page. */
export const CONTENT = { x: 20, y: 22, w: 170, h: 253 } as const;

/** How much of a frame must stay on the sheet so it can always be grabbed. */
const KEEP_VISIBLE = 14;

export function snapMm(value: number): number {
  return Math.round(value * 2) / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A sensible landing spot inside the margin, cascading down the page. */
export function defaultFrame(index = 0, width = CONTENT.w): BlockFrame {
  const height = 30;
  const step = height + 6;
  const y = CONTENT.y + index * step;
  return {
    x: CONTENT.x,
    y: snapMm(clamp(y, CONTENT.y, SHEET.h - height - 4)),
    w: Math.min(width, CONTENT.w),
  };
}

/**
 * Keeps a block reachable: it may hang off an edge, but not disappear past it.
 * Sizes are untouched, so a resize cannot be silently shrunk by a clamp.
 */
export function clampFrame(frame: BlockFrame): BlockFrame {
  const w = Math.max(4, frame.w);
  const h = Math.max(6, frame.h ?? 30);
  return {
    ...frame,
    x: snapMm(clamp(frame.x, KEEP_VISIBLE - w, SHEET.w - KEEP_VISIBLE)),
    y: snapMm(clamp(frame.y, KEEP_VISIBLE - h, SHEET.h - KEEP_VISIBLE)),
  };
}

/** Applies one delta to a whole selection; `axis` locks the other direction. */
export function moveFrames(
  entries: { id: string; frame?: BlockFrame }[],
  dx: number,
  dy: number,
  axis?: 'x' | 'y' | null,
): { id: string; frame: BlockFrame }[] {
  const stepX = axis === 'y' ? 0 : dx;
  const stepY = axis === 'x' ? 0 : dy;
  return entries.map((entry) => {
    const base = entry.frame ?? defaultFrame();
    return {
      id: entry.id,
      frame: clampFrame({ ...base, x: base.x + stepX, y: base.y + stepY }),
    };
  });
}

/**
 * Re-layers one frame to the front or the back by renumbering every frame.
 * The backing model rejects negative layers and two frames may share one, so a
 * plain ±1 would collide; renumbering keeps the paint order unambiguous.
 */
export function stackFrames(
  entries: { id: string; frame?: BlockFrame }[],
  id: string,
  mode: 'front' | 'back',
): { id: string; frame: BlockFrame }[] | null {
  const target = entries.find((entry) => entry.id === id);
  if (!target) return null;

  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (a.entry.frame?.z ?? 0) - (b.entry.frame?.z ?? 0) || a.index - b.index)
    .map((item) => item.entry);

  const rest = ordered.filter((entry) => entry.id !== id);
  const next = mode === 'front' ? [...rest, target] : [target, ...rest];

  return next.map((entry, index) => ({
    id: entry.id,
    frame: { ...(entry.frame ?? defaultFrame()), z: index },
  }));
}

/**
 * A page break switched to Canvas gives its section real frames instead of
 * letting every block stack at the origin. Existing frames are preserved, so
 * toggling Flow and back restores the layout.
 */
export function seedCanvasFrames(blocks: Block[], breakId: string): Block[] {
  const start = blocks.findIndex((block) => block.id === breakId);
  if (start < 0) return blocks;

  const next = [...blocks];
  let placed = 0;
  for (let index = start + 1; index < next.length; index += 1) {
    const block = next[index];
    if (block.type === 'pagebreak') break;
    if (block.frame) {
      placed += 1;
      continue;
    }
    next[index] = { ...block, frame: defaultFrame(placed) };
    placed += 1;
  }
  return next;
}

export type FrameEntry = { id: string; frame?: BlockFrame };

export function frameHeight(frame: BlockFrame): number {
  return frame.h ?? 30;
}

/**
 * Edges of the other blocks on the same sheet: left, centre, right and the
 * top, middle and bottom. Excluding the moving frames is what keeps a block
 * from snapping to itself.
 */
export function frameSnapTargets(
  entries: FrameEntry[],
  exclude: string[],
): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const entry of entries) {
    if (exclude.includes(entry.id)) continue;
    const frame = entry.frame;
    if (!frame) continue;
    const height = frameHeight(frame);
    xs.push(frame.x, frame.x + frame.w / 2, frame.x + frame.w);
    ys.push(frame.y, frame.y + height / 2, frame.y + height);
  }
  return { xs, ys };
}

/**
 * Positions that would give the moving frame the same gap its neighbours
 * already have. The canvas adds these to the snap targets, so dragging a block
 * beside two evenly spaced ones lands on the rhythm instead of near it.
 */
export function equalGapTargets(
  entries: FrameEntry[],
  moving: BlockFrame,
  axis: 'x' | 'y',
  exclude: string[] = [],
): number[] {
  const size = (frame: BlockFrame) => (axis === 'x' ? frame.w : frameHeight(frame));
  const start = (frame: BlockFrame) => (axis === 'x' ? frame.x : frame.y);
  const end = (frame: BlockFrame) => start(frame) + size(frame);

  const others = entries
    .filter((entry) => entry.frame && !exclude.includes(entry.id))
    .map((entry) => entry.frame as BlockFrame)
    .sort((a, b) => start(a) - start(b));

  const movingSize = size(moving);
  const targets: number[] = [];

  for (let index = 0; index < others.length - 1; index += 1) {
    const a = others[index];
    const b = others[index + 1];
    const gap = start(b) - end(a);
    if (gap <= 0) continue;
    // Before the pair, and after it, at the same rhythm.
    targets.push(start(a) - gap - movingSize, end(b) + gap);
  }

  if (others.length >= 2) {
    // Between two frames: the gap that leaves both sides equal.
    for (let index = 0; index < others.length - 1; index += 1) {
      const a = others[index];
      const b = others[index + 1];
      const room = start(b) - end(a) - movingSize;
      if (room > 0) targets.push(end(a) + room / 2);
    }
  }

  return targets
    .filter((value) => value >= 0 && value + movingSize <= (axis === 'x' ? SHEET.w : SHEET.h))
    .slice(0, 8);
}

/**
 * Corner resize. With an aspect ratio the width leads and the height follows,
 * which is what keeps photos and shapes from stretching.
 */
export function resizeFrame(
  frame: BlockFrame,
  dx: number,
  dy: number,
  aspect?: number,
): BlockFrame {
  if (aspect && aspect > 0) {
    const width = Math.max(10, Math.min(SHEET.w - frame.x, frame.w + dx));
    return clampFrame({ ...frame, w: snapMm(width), h: Math.max(6, snapMm(width / aspect)) });
  }
  return clampFrame({
    ...frame,
    w: Math.max(10, Math.min(SHEET.w - frame.x, frame.w + dx)),
    h: Math.max(6, Math.min(SHEET.h - frame.y, frameHeight(frame) + dy)),
  });
}

/** A pointer position on the sheet as page millimetres (used by double-click). */
export function pointToSheet(xFraction: number, yFraction: number): { x: number; y: number } {
  return {
    x: snapMm(clamp(xFraction, 0, 1) * SHEET.w),
    y: snapMm(clamp(yFraction, 0, 1) * SHEET.h),
  };
}
