'use client';

import {
  ArrowDownToLine,
  ArrowUpToLine,
  AlignCenter,
  AlignLeft,
  AlignRight,
  RotateCcw,
  X,
} from 'lucide-react';
import type { Block, BlockFrame } from '@/lib/document/schema';
import { defaultFrame } from '@/lib/document/frame';
import type { PatchFn } from './block-view';

/**
 * Properties for the selected block, kept off the toolbar so the toolbar can
 * stay about type. Everything writes through the same patch path, so undo and
 * autosave behave exactly as they do on the page.
 */
export function Inspector({
  block,
  onPatch,
  onStack,
  onClose,
}: {
  block: Block;
  onPatch: PatchFn;
  /** Re-layers against the whole document, so layers never collide. */
  onStack?: (id: string, mode: 'front' | 'back') => void;
  onClose: () => void;
}) {
  const frame = block.frame;
  const style = block.style ?? {};

  const patchFrame = (fields: Partial<BlockFrame>) => {
    const base: BlockFrame = frame ?? defaultFrame();
    onPatch(block.id, { frame: { ...base, ...fields } });
  };

  const patchStyle = (fields: Partial<NonNullable<Block['style']>>) =>
    onPatch(block.id, { style: { ...style, ...fields } });

  return (
    <aside
      data-print-hide
      className="w-[228px] shrink-0 self-start rounded-[10px] border border-line bg-paper p-2.5"
      aria-label="Block inspector"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Position &amp; size</p>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="grid size-6 place-items-center rounded-[4px] text-mute hover:bg-ink/5 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {frame ? (
        <div className="grid grid-cols-2 gap-1.5">
          <Num label="X" value={frame.x} onChange={(x) => patchFrame({ x })} suffix="mm" />
          <Num label="Y" value={frame.y} onChange={(y) => patchFrame({ y })} suffix="mm" />
          <Num label="W" value={frame.w} min={10} onChange={(w) => patchFrame({ w })} suffix="mm" />
          <Num
            label="H"
            value={frame.h ?? 30}
            min={6}
            onChange={(h) => patchFrame({ h })}
            suffix="mm"
          />
          <Num
            label="Rotate"
            value={frame.rot ?? 0}
            min={-180}
            max={180}
            onChange={(rot) => patchFrame({ rot })}
            suffix="°"
          />
          <Num
            label="Layer"
            value={frame.z ?? 1}
            min={0}
            max={999}
            step={1}
            onChange={(z) => patchFrame({ z: Math.round(z) })}
          />
          <div className="col-span-2 flex gap-1">
            <SmallButton
              label="Bring to front"
              onClick={() =>
                onStack ? onStack(block.id, 'front') : patchFrame({ z: (frame.z ?? 0) + 1 })
              }
            >
              <ArrowUpToLine className="size-3" />
            </SmallButton>
            <SmallButton
              label="Send to back"
              onClick={() =>
                onStack ? onStack(block.id, 'back') : patchFrame({ z: Math.max(0, (frame.z ?? 0) - 1) })
              }
            >
              <ArrowDownToLine className="size-3" />
            </SmallButton>
            <SmallButton label="Reset rotation" onClick={() => patchFrame({ rot: 0 })}>
              <RotateCcw className="size-3" />
            </SmallButton>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <Num
            label="Width"
            value={style.width ?? 100}
            min={10}
            max={100}
            onChange={(width) => patchStyle({ width: Math.round(width) })}
            suffix="%"
          />
          <Num
            label="Opacity"
            value={Math.round((style.opacity ?? 1) * 100)}
            min={5}
            max={100}
            onChange={(opacity) => patchStyle({ opacity: Math.round(opacity) / 100 })}
            suffix="%"
          />
          <Num
            label="Nudge X"
            value={style.offsetX ?? 0}
            onChange={(offsetX) => patchStyle({ offsetX })}
            suffix="mm"
          />
          <Num
            label="Nudge Y"
            value={style.offsetY ?? 0}
            onChange={(offsetY) => patchStyle({ offsetY })}
            suffix="mm"
          />
        </div>
      )}

      <p className="mb-1.5 mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Alignment</p>
      <div className="flex gap-1">
        {(
          [
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
          ] as const
        ).map(([value, Icon]) => (
          <SmallButton
            key={value}
            label={`Align ${value}`}
            active={(style.align ?? 'left') === value}
            onClick={() => patchStyle({ align: value })}
          >
            <Icon className="size-3" />
          </SmallButton>
        ))}
      </div>

      {frame ? (
        <>
          <p className="mb-1.5 mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
            Inside the frame
          </p>
          <div className="flex gap-1">
            {(
              [
                ['top', 'Vertical top'],
                ['middle', 'Vertical middle'],
                ['bottom', 'Vertical bottom'],
              ] as const
            ).map(([value, label]) => (
              <SmallButton
                key={value}
                label={label}
                active={(style.valign ?? 'top') === value}
                onClick={() => patchStyle({ valign: value })}
              >
                <span className="text-[9px] font-medium capitalize">{value === 'middle' ? 'mid' : value}</span>
              </SmallButton>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-soft">
            <input
              type="checkbox"
              checked={Boolean(style.fitFrame)}
              aria-label="Fit text to frame"
              onChange={(event) => patchStyle({ fitFrame: event.target.checked })}
              className="size-3 accent-accent"
            />
            Fit text to frame
          </label>
          <p className="mt-1 text-[12px] leading-snug text-mute">
            Copy that outgrows the frame is scaled down instead of clipped.
          </p>
        </>
      ) : null}

      <p className="mb-1.5 mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
        Line spacing
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        <Num
          label="Line"
          value={style.lineHeight ?? 1.62}
          min={0.8}
          max={3}
          step={0.02}
          onChange={(lineHeight) => patchStyle({ lineHeight })}
        />
        <Num
          label="Tracking"
          value={style.letterSpacing ?? 0}
          min={-0.2}
          max={0.8}
          step={0.01}
          onChange={(letterSpacing) => patchStyle({ letterSpacing })}
        />
      </div>

      <div className="mb-1.5 mt-3 flex items-center justify-between">
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
          Space around block
        </p>
        <button
          type="button"
          onClick={() => patchStyle({ spacing: undefined })}
          title="Remove the custom space and keep the document rhythm"
          className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium text-mute transition hover:bg-ink/5 hover:text-ink"
        >
          Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Num
          label="Top"
          value={style.spacing?.top ?? 0}
          min={0}
          max={60}
          step={0.5}
          suffix="mm"
          onChange={(top) => patchStyle({ spacing: { ...style.spacing, top } })}
        />
        <Num
          label="Bottom"
          value={style.spacing?.bottom ?? 0}
          min={0}
          max={60}
          step={0.5}
          suffix="mm"
          onChange={(bottom) => patchStyle({ spacing: { ...style.spacing, bottom } })}
        />
        <Num
          label="Left"
          value={style.spacing?.left ?? 0}
          min={0}
          max={60}
          step={0.5}
          suffix="mm"
          onChange={(left) => patchStyle({ spacing: { ...style.spacing, left } })}
        />
        <Num
          label="Right"
          value={style.spacing?.right ?? 0}
          min={0}
          max={60}
          step={0.5}
          suffix="mm"
          onChange={(right) => patchStyle({ spacing: { ...style.spacing, right } })}
        />
      </div>
      <p className="mt-1 text-[12px] leading-snug text-mute">
        Space between this block and the ones above, below and to the sides. 0 keeps the
        document rhythm.
      </p>

      {block.type === 'shape' ? (
        <>
          <p className="mb-1.5 mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Shape</p>
          <select
            value={block.kind}
            aria-label="Shape kind"
            onChange={(event) => onPatch(block.id, { kind: event.target.value })}
            className="h-7 w-full rounded-[5px] border border-line bg-white px-1.5 text-[12px] text-ink"
          >
            <option value="rect">Rectangle</option>
            <option value="ellipse">Ellipse</option>
            <option value="triangle">Triangle</option>
            <option value="line">Line</option>
            <option value="arrow">Arrow</option>
          </select>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <ColorRow
              label="Fill"
              value={block.fill ?? '#f2ece3'}
              onChange={(fill) => onPatch(block.id, { fill })}
            />
            <ColorRow
              label="Stroke"
              value={block.stroke ?? '#b4432e'}
              onChange={(stroke) => onPatch(block.id, { stroke })}
            />
            <Num
              label="Stroke"
              value={block.strokeWidth ?? 0.8}
              min={0}
              max={8}
              step={0.1}
              onChange={(strokeWidth) => onPatch(block.id, { strokeWidth })}
              suffix="mm"
            />
            <Num
              label="Corner"
              value={block.radius ?? 0}
              min={0}
              max={50}
              onChange={(radius) => onPatch(block.id, { radius })}
            />
          </div>
        </>
      ) : null}

      <p className="mb-1.5 mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Opacity</p>
      <input
        type="range"
        min={5}
        max={100}
        step={5}
        value={Math.round((style.opacity ?? 1) * 100)}
        aria-label="Block opacity"
        onChange={(event) => patchStyle({ opacity: Number(event.target.value) / 100 })}
        className="h-1 w-full cursor-pointer accent-accent"
      />
    </aside>
  );
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-[10px] text-mute">{label}</span>
      <span className="mt-0.5 flex h-6 items-center gap-1 rounded-[5px] border border-line bg-white px-1">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="size-4 cursor-pointer rounded-[3px] border-0 bg-transparent p-0"
        />
        <span className="truncate text-[9.5px] uppercase text-mute">{value.replace('#', '')}</span>
      </span>
    </label>
  );
}

function Num({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] text-mute">{label}</span>
      <span className="mt-0.5 flex items-center rounded-[5px] border border-line bg-white px-1.5">
        <input
          type="number"
          value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          className="h-6 w-full min-w-0 bg-transparent text-[12px] text-ink outline-none"
        />
        {suffix ? <span className="text-[9.5px] text-mute">{suffix}</span> : null}
      </span>
    </label>
  );
}

function SmallButton({
  children,
  label,
  onClick,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={
        active
          ? 'grid h-6 flex-1 place-items-center rounded-[4px] bg-ink text-paper'
          : 'grid h-6 flex-1 place-items-center rounded-[4px] border border-line text-ink-soft hover:border-mute/50'
      }
    >
      {children}
    </button>
  );
}
