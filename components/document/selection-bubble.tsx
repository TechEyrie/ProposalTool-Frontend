'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bold, Eraser, Highlighter, Italic, Strikethrough, Underline } from 'lucide-react';
import clsx from 'clsx';
import {
  commitActiveEditable,
  exec,
  hasTextSelection,
  readSelectionFormat,
  rememberSelection,
  unwrapSelectionFormatting,
  wrapSelectionStyle,
} from '@/lib/document/rich';
import { HIGHLIGHTS, TEXT_COLORS } from '@/lib/document/style';

/**
 * The bubble that follows a text selection. The top strip is far away when the
 * caret is in the middle of a page, so the same run formatting is offered right
 * next to the words. It never steals the selection: every control cancels
 * mousedown, and the remembered range is restored before acting.
 */
export function SelectionBubble({ enabled = true }: { enabled?: boolean }) {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [format, setFormat] = useState<ReturnType<typeof readSelectionFormat>>(null);
  const [palette, setPalette] = useState<'color' | 'highlight' | null>(null);
  const frame = useRef<number | null>(null);

  const measure = useCallback(() => {
    if (!enabled || !hasTextSelection()) {
      setPosition(null);
      setFormat(null);
      setPalette(null);
      return;
    }
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      setPosition(null);
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setPosition(null);
      return;
    }
    setFormat(readSelectionFormat());
    const width = 250;
    const left = Math.min(
      window.innerWidth - width - 8,
      Math.max(8, rect.left + rect.width / 2 - width / 2),
    );
    const top = rect.top > 56 ? rect.top - 44 : rect.bottom + 10;
    setPosition({ left, top: Math.max(8, top) });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const schedule = () => {
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
      frame.current = window.requestAnimationFrame(measure);
    };
    const onChange = () => {
      rememberSelection();
      schedule();
    };
    document.addEventListener('selectionchange', onChange);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => {
      document.removeEventListener('selectionchange', onChange);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    };
  }, [enabled, measure]);

  if (!position || !format) return null;

  const inline = (styles: Record<string, string>) => {
    if (!wrapSelectionStyle(styles)) return;
    commitActiveEditable();
    rememberSelection();
    setFormat(readSelectionFormat());
  };

  const mark = (command: 'bold' | 'italic' | 'underline' | 'strikeThrough') => {
    exec(command);
    commitActiveEditable();
    rememberSelection();
    setFormat(readSelectionFormat());
  };

  return (
    <div
      data-print-hide
      role="toolbar"
      aria-label="Selection formatting"
      className="fixed z-[70] flex items-center gap-0.5 rounded-full border border-line bg-paper px-1.5 py-1 shadow-lift"
      style={{ left: position.left, top: position.top }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <BubbleButton label="Bold" active={Boolean(format.bold)} onClick={() => mark('bold')}>
        <Bold className="size-3.5" />
      </BubbleButton>
      <BubbleButton label="Italic" active={Boolean(format.italic)} onClick={() => mark('italic')}>
        <Italic className="size-3.5" />
      </BubbleButton>
      <BubbleButton
        label="Underline"
        active={Boolean(format.underline)}
        onClick={() => mark('underline')}
      >
        <Underline className="size-3.5" />
      </BubbleButton>
      <BubbleButton
        label="Strikethrough"
        active={Boolean(format.strike)}
        onClick={() => mark('strikeThrough')}
      >
        <Strikethrough className="size-3.5" />
      </BubbleButton>

      <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />

      <BubbleButton
        label="Text colour"
        active={palette === 'color'}
        onClick={() => setPalette(palette === 'color' ? null : 'color')}
      >
        <span style={{ color: format.color ?? '#17181b' }} className="text-[12px] font-semibold">
          A
        </span>
      </BubbleButton>
      <BubbleButton
        label="Highlight"
        active={palette === 'highlight'}
        onClick={() => setPalette(palette === 'highlight' ? null : 'highlight')}
      >
        <Highlighter className="size-3.5" />
      </BubbleButton>
      <BubbleButton
        label="Clear formatting"
        onClick={() => {
          unwrapSelectionFormatting();
          commitActiveEditable();
          rememberSelection();
          setFormat(readSelectionFormat());
        }}
      >
        <Eraser className="size-3.5" />
      </BubbleButton>

      {palette ? (
        <div
          className="absolute top-[calc(100%+6px)] left-0 grid gap-1 rounded-[8px] border border-line bg-paper p-1.5 shadow-lift"
          style={{ gridTemplateColumns: 'repeat(6, 1.05rem)' }}
        >
          {(palette === 'highlight' ? HIGHLIGHTS : TEXT_COLORS).map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`${palette === 'highlight' ? 'Highlight' : 'Colour'} ${color}`}
              onClick={() => {
                inline(
                  palette === 'highlight'
                    ? { 'background-color': color }
                    : { color },
                );
                setPalette(null);
              }}
              className="size-[1.05rem] rounded-full border border-black/10"
              style={{ background: color }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BubbleButton({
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
        'grid size-6 place-items-center rounded-full transition',
        active ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
