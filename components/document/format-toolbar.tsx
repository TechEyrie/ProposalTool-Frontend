'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  Baseline,
  Bold,
  CaseUpper,
  Eraser,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Underline,
} from 'lucide-react';
import type { Block, BlockStyle, FontKey } from '@/lib/document/schema';
import {
  FONT_KEYS,
  FONT_LABEL,
  fontStack,
  HIGHLIGHTS,
  TEXT_COLORS,
} from '@/lib/document/style';
import {
  commitActiveEditable,
  exec,
  hasTextSelection,
  readSelectionFormat,
  rememberSelection,
  stepRunSize,
  unwrapSelectionFormatting,
  wrapSelectionStyle,
} from '@/lib/document/rich';
import { useRecentColors } from '@/lib/document/colors';

/**
 * The formatting strip.
 *
 * With text selected it styles the runs; with only a caret it styles the block.
 * The selection is remembered on every change, so clicking a size box or a font
 * select keeps the target — the old version lost it and silently restyled the
 * whole block instead.
 */
export function FormatToolbar({
  block,
  onStyle,
  onBlockPatch,
  fonts = [],
  disabled,
}: {
  block: Block | null | undefined;
  onStyle: (patch: BlockStyle) => void;
  /** Structural changes: switching a paragraph into a list, list ordering. */
  onBlockPatch?: (patch: Record<string, unknown>) => void;
  /** Workspace-uploaded fonts, offered beside the curated families. */
  fonts?: { key: string; name: string }[];
  disabled?: boolean;
}) {
  const [panel, setPanel] = useState<'color' | 'highlight' | 'spacing' | null>(null);
  const [tick, setTick] = useState(0);
  const [sizeDraft, setSizeDraft] = useState('');
  const sizeFocused = useRef(false);
  const style = block?.style ?? {};
  const { recent, remember } = useRecentColors();

  const bump = useCallback(() => setTick((value) => value + 1), []);

  // Track the live selection so the controls can report the selected run.
  useEffect(() => {
    const onChange = () => {
      rememberSelection();
      setTick((value) => value + 1);
    };
    document.addEventListener('selectionchange', onChange);
    return () => document.removeEventListener('selectionchange', onChange);
  }, []);

  const selection = useMemo(() => readSelectionFormat(), [tick, block?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasSelection = Boolean(selection);
  const mixed = new Set(selection?.mixed ?? []);

  const active = {
    bold: hasSelection ? Boolean(selection?.bold) : Boolean(style.bold),
    italic: hasSelection ? Boolean(selection?.italic) : Boolean(style.italic),
    underline: hasSelection ? Boolean(selection?.underline) : Boolean(style.underline),
    strike: hasSelection ? Boolean(selection?.strike) : Boolean(style.strike),
    color: (hasSelection ? selection?.color : style.color) ?? '#17181b',
    background: (hasSelection ? selection?.background : style.background) ?? '',
    size: hasSelection ? selection?.size : style.fontSize,
    fontFamily: (hasSelection ? selection?.fontFamily : style.fontFamily) ?? '',
  };

  useEffect(() => {
    // The box the user is typing in is never overwritten by a re-render.
    if (!sizeFocused.current) setSizeDraft(active.size ? String(active.size) : '');
  }, [active.size]);

  const wrap = (styles: Record<string, string>) => {
    if (!hasTextSelection()) return false;
    if (!wrapSelectionStyle(styles)) return false;
    commitActiveEditable();
    rememberSelection();
    bump();
    return true;
  };

  const toggleMark = (command: 'bold' | 'italic' | 'underline' | 'strikeThrough') => {
    if (hasTextSelection()) {
      exec(command);
      commitActiveEditable();
      rememberSelection();
      bump();
      return;
    }
    const key = command === 'strikeThrough' ? 'strike' : command;
    onStyle({ [key]: !style[key as keyof BlockStyle] } as BlockStyle);
  };

  const applyColor = (color: string) => {
    remember(color);
    if (!wrap({ color })) onStyle({ color });
    setPanel(null);
  };

  const applyHighlight = (color: string) => {
    remember(color);
    if (!wrap({ 'background-color': color })) onStyle({ background: color });
    setPanel(null);
  };

  /**
   * Lists are a block type, not a style: a paragraph becomes a list of its own
   * lines, and an existing list just switches its marker.
   */
  const toggleList = (ordered: boolean) => {
    if (!block || !onBlockPatch) return;
    if (block.type === 'list') {
      onBlockPatch({ ordered });
      return;
    }
    if (block.type === 'paragraph') {
      const items = block.text
        .split('\n')
        .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
        .filter(Boolean);
      if (items.length === 0) return;
      onBlockPatch({ type: 'list', items, ordered, text: undefined, rich: undefined });
    }
  };

  const applyFont = (key: FontKey) => {
    if (!wrap({ 'font-family': fontStack(key) })) onStyle({ fontFamily: key });
  };

  const applySize = (size: number) => {
    const next = Math.min(140, Math.max(5, Math.round(size * 10) / 10));
    if (!wrap({ 'font-size': `${next}pt` })) onStyle({ fontSize: next });
    setSizeDraft(String(next));
  };

  const clear = () => {
    if (hasTextSelection()) {
      unwrapSelectionFormatting();
      commitActiveEditable();
      rememberSelection();
      bump();
      return;
    }
    onStyle({
      fontFamily: undefined,
      fontSize: undefined,
      color: undefined,
      bold: undefined,
      italic: undefined,
      underline: undefined,
      strike: undefined,
      lineHeight: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      background: undefined,
      align: undefined,
      spacing: undefined,
    });
  };

  return (
    <div
      className={clsx(
        'relative flex flex-wrap items-center gap-1 border-b border-line bg-[#fbf9f5]/95 px-3 py-1.5 backdrop-blur',
        disabled && 'pointer-events-none opacity-50',
      )}
      onMouseDown={(event) => {
        // Buttons must not steal the caret; inputs and selects need focus so
        // the size box can actually be typed into.
        if ((event.target as HTMLElement).closest('button')) event.preventDefault();
      }}
      onKeyDown={(event) => {
        // A keystroke meant for a field must never reach the page.
        if ((event.target as HTMLElement).closest('input, select')) event.stopPropagation();
      }}
      data-print-hide
      role="toolbar"
      aria-label="Text formatting"
    >
      <select
        aria-label="Font"
        value={active.fontFamily}
        onChange={(event) => {
          const key = event.target.value as FontKey | '';
          if (key) applyFont(key);
          else onStyle({ fontFamily: undefined });
        }}
        className={clsx(
          'h-7 rounded-[5px] border border-line bg-white px-1 text-[12px] text-ink',
          mixed.has('fontFamily') && 'italic text-mute',
        )}
        title={mixed.has('fontFamily') ? 'Mixed fonts in this selection' : 'Font'}
      >
        <option value="">{mixed.has('fontFamily') ? 'Mixed' : 'Preset font'}</option>
        {FONT_KEYS.map((key) => (
          <option key={key} value={key}>
            {FONT_LABEL[key]}
          </option>
        ))}
        {fonts.length > 0 ? (
          <optgroup label="Workspace fonts">
            {fonts.map((font) => (
              <option key={font.key} value={font.key}>
                {font.name}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>

      <div className="flex h-7 items-center rounded-[5px] border border-line bg-white">
        <button
          type="button"
          aria-label="Smaller text"
          title="Smaller text (⌘⇧,)"
          onClick={() => applySize(stepRunSize(active.size, -1))}
          className="px-1.5 text-[13px] leading-none text-ink-soft hover:text-ink"
        >
          −
        </button>
        <input
          aria-label="Font size in points"
          type="number"
          min={5}
          max={140}
          step={0.5}
          value={sizeDraft}
          placeholder={mixed.has('size') ? 'Mixed' : '10.5'}
          onFocus={() => {
            sizeFocused.current = true;
          }}
          onChange={(event) => {
            const raw = event.target.value;
            setSizeDraft(raw);
            const next = Number(raw);
            if (Number.isFinite(next) && next >= 5) applySize(next);
          }}
          onBlur={() => {
            sizeFocused.current = false;
            const next = Number(sizeDraft);
            if (Number.isFinite(next) && next >= 5) applySize(next);
            else setSizeDraft(active.size ? String(active.size) : '');
          }}
          className="w-11 border-x border-line bg-transparent px-1 py-0.5 text-center text-[12px] tabular-nums outline-none"
        />
        <button
          type="button"
          aria-label="Larger text"
          title="Larger text (⌘⇧.)"
          onClick={() => applySize(stepRunSize(active.size, 1))}
          className="px-1.5 text-[13px] leading-none text-ink-soft hover:text-ink"
        >
          +
        </button>
      </div>

      <Divider />

      <ToolButton label="Bold" title="Bold (⌘B)" active={active.bold} onClick={() => toggleMark('bold')}>
        <Bold className="size-3.5" />
      </ToolButton>
      <ToolButton label="Italic" title="Italic (⌘I)" active={active.italic} onClick={() => toggleMark('italic')}>
        <Italic className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Underline"
        title="Underline (⌘U)"
        active={active.underline}
        onClick={() => toggleMark('underline')}
      >
        <Underline className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Strikethrough"
        title="Strikethrough"
        active={active.strike}
        onClick={() => toggleMark('strikeThrough')}
      >
        <Strikethrough className="size-3.5" />
      </ToolButton>

      <Divider />

      <ToolButton
        label="Bulleted list"
        title="Bulleted list"
        active={block?.type === 'list' && !block.ordered}
        onClick={() => toggleList(false)}
      >
        <List className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        title="Numbered list"
        active={block?.type === 'list' && Boolean(block.ordered)}
        onClick={() => toggleList(true)}
      >
        <ListOrdered className="size-3.5" />
      </ToolButton>

      <div className="relative">
        <ToolButton
          label="Text colour"
          title="Text colour"
          active={panel === 'color'}
          onClick={() => setPanel(panel === 'color' ? null : 'color')}
        >
          <span className="flex items-center gap-1">
            <Baseline className="size-3.5" />
            <span
              className="size-2.5 rounded-full border border-black/15"
              style={{ background: active.color }}
            />
          </span>
        </ToolButton>
        {panel === 'color' ? (
          <Swatches onPick={applyColor} current={active.color} recent={recent} columns={5} />
        ) : null}
      </div>

      <div className="relative">
        <ToolButton
          label="Highlight"
          title="Highlight text"
          active={panel === 'highlight'}
          onClick={() => setPanel(panel === 'highlight' ? null : 'highlight')}
        >
          <Highlighter className="size-3.5" />
        </ToolButton>
        {panel === 'highlight' ? (
          <Swatches
            onPick={applyHighlight}
            current={active.background}
            palette={HIGHLIGHTS}
            columns={6}
          />
        ) : null}
      </div>

      <Divider />

      <ToolButton
        label="Align left"
        title="Align left"
        active={(style.align ?? 'left') === 'left'}
        onClick={() => onStyle({ align: 'left' })}
      >
        <AlignLeft className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Centre"
        title="Centre"
        active={style.align === 'center'}
        onClick={() => onStyle({ align: 'center' })}
      >
        <AlignCenter className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Align right"
        title="Align right"
        active={style.align === 'right'}
        onClick={() => onStyle({ align: 'right' })}
      >
        <AlignRight className="size-3.5" />
      </ToolButton>
      <ToolButton
        label="Justify"
        title="Justify"
        active={style.align === 'justify'}
        onClick={() => onStyle({ align: 'justify' })}
      >
        <AlignJustify className="size-3.5" />
      </ToolButton>

      <Divider />

      <label className="flex items-center gap-1 text-[12px] text-mute">
        Line
        <select
          aria-label="Line height"
          value={style.lineHeight ?? ''}
          onChange={(event) =>
            onStyle({ lineHeight: event.target.value ? Number(event.target.value) : undefined })
          }
          className="h-7 rounded-[5px] border border-line bg-white px-1 text-[12px] text-ink"
        >
          <option value="">Auto</option>
          {[1, 1.2, 1.35, 1.5, 1.62, 1.8, 2, 2.2].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1 text-[12px] text-mute">
        Tracking
        <select
          aria-label="Letter spacing"
          value={style.letterSpacing ?? ''}
          onChange={(event) =>
            onStyle({ letterSpacing: event.target.value ? Number(event.target.value) : undefined })
          }
          className="h-7 rounded-[5px] border border-line bg-white px-1 text-[12px] text-ink"
        >
          <option value="">Normal</option>
          {[-0.02, 0, 0.02, 0.04, 0.08, 0.14, 0.22].map((value) => (
            <option key={value} value={value}>
              {value === 0 ? '0' : `${value}em`}
            </option>
          ))}
        </select>
      </label>

      <div className="relative">
        <ToolButton
          label="Space around block"
          title="Space above, below and beside this block"
          active={panel === 'spacing'}
          onClick={() => setPanel(panel === 'spacing' ? null : 'spacing')}
        >
          <ArrowUpDown className="size-3.5" />
        </ToolButton>
        {panel === 'spacing' ? (
          <div className="absolute left-0 top-[calc(100%+4px)] z-40 w-[212px] rounded-[8px] border border-line bg-paper p-2 shadow-lift">
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.14em] text-mute">
              Space around block
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <label key={side} className="block">
                  <span className="text-[10px] capitalize text-mute">{side}</span>
                  <span className="mt-0.5 flex items-center rounded-[5px] border border-line bg-white px-1.5">
                    <input
                      type="number"
                      min={0}
                      max={60}
                      step={0.5}
                      aria-label={`Space ${side}`}
                      value={style.spacing?.[side] ?? 0}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          onStyle({ spacing: { ...style.spacing, [side]: next } });
                        }
                      }}
                      className="h-6 w-full min-w-0 bg-transparent text-[12px] text-ink outline-none"
                    />
                    <span className="text-[9.5px] text-mute">mm</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1">
              {(
                [
                  ['Tight', { top: 1, bottom: 1 }],
                  ['Normal', { top: 2, bottom: 3 }],
                  ['Roomy', { top: 4, bottom: 6 }],
                ] as const
              ).map(([label, preset]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onStyle({ spacing: { ...style.spacing, ...preset } })}
                  className="flex-1 rounded-[5px] border border-line px-1 py-1 text-[10.5px] text-ink-soft transition hover:border-mute/50 hover:text-ink"
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onStyle({ spacing: undefined })}
              className="mt-1 w-full rounded-[5px] px-1 py-1 text-[10.5px] text-mute transition hover:bg-ink/5 hover:text-ink"
            >
              Reset to document rhythm
            </button>
          </div>
        ) : null}
      </div>

      <ToolButton
        label="Uppercase"
        title="Uppercase"
        active={style.textTransform === 'uppercase'}
        onClick={() =>
          onStyle({ textTransform: style.textTransform === 'uppercase' ? undefined : 'uppercase' })
        }
      >
        <CaseUpper className="size-3.5" />
      </ToolButton>

      <ToolButton label="Clear formatting" title="Clear formatting" onClick={clear}>
        <Eraser className="size-3.5" />
      </ToolButton>

      {hasSelection ? (
        <span className="ml-auto rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
          Selection
        </span>
      ) : null}
    </div>
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />;
}

function ToolButton({
  children,
  label,
  title,
  active,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  title?: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={title ?? label}
      onClick={onClick}
      className={clsx(
        'grid size-7 place-items-center rounded-[5px] border transition',
        active
          ? 'border-[#17181b] bg-[#17181b] text-white'
          : 'border-transparent text-ink-soft hover:border-line hover:bg-white hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function Swatches({
  onPick,
  current,
  palette = TEXT_COLORS,
  recent = [],
  columns = 5,
}: {
  onPick: (color: string) => void;
  current?: string;
  palette?: readonly string[];
  recent?: string[];
  columns?: number;
}) {
  const swatches = [...recent, ...palette.filter((color) => !recent.includes(color))];
  return (
    <div
      className="absolute left-0 top-[calc(100%+4px)] z-40 rounded-[8px] border border-line bg-paper p-1.5 shadow-lift"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1.15rem)`, gap: 4 }}
    >
      {swatches.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Colour ${color}`}
          onClick={() => onPick(color)}
          className={clsx(
            'size-[1.15rem] rounded-full border transition hover:scale-110',
            current?.toLowerCase() === color.toLowerCase()
              ? 'border-[#17181b] ring-2 ring-[#17181b]/25'
              : 'border-black/10',
          )}
          style={{ background: color }}
        />
      ))}
      <label
        className="col-span-full mt-0.5 flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-1 py-0.5 text-[10px] text-mute hover:bg-ink/5"
        title="Pick any colour"
      >
        Custom
        <input
          type="color"
          value={current ?? '#17181b'}
          onChange={(event) => onPick(event.target.value)}
          className="h-5 w-8 cursor-pointer border-0 bg-transparent p-0"
        />
      </label>
    </div>
  );
}
