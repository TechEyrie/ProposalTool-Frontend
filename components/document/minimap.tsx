'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PageRecord } from '@/lib/document/paginate';

/**
 * A strip of miniature pages with a viewport box. Dragging the box scrolls the
 * canvas; scrolling the canvas moves the box. Long proposals are impossible to
 * navigate from the scrollbar alone.
 */

const WIDTH = 40;
const PAGE_H = 56;

export function Minimap({ pages }: { pages: PageRecord[] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 0.2, total: 0 });

  const measure = useCallback(() => {
    const container = document.querySelector<HTMLElement>('[data-canvas-scroll]');
    const host = hostRef.current;
    if (!container || !host) return;
    const contentHeight = host.getBoundingClientRect().height;
    const ratio = contentHeight > 0 ? container.clientHeight / contentHeight : 0.2;
    const progress =
      container.scrollHeight > container.clientHeight
        ? container.scrollTop / (container.scrollHeight - container.clientHeight)
        : 0;
    setView({
      top: Math.min(1 - Math.min(0.9, ratio), Math.max(0, progress)) * Math.min(0.9, ratio),
      height: Math.min(0.9, Math.max(0.06, ratio)),
      total: container.scrollHeight - container.clientHeight,
    });
  }, []);

  useEffect(() => {
    const container = document.querySelector<HTMLElement>('[data-canvas-scroll]');
    if (!container) return;
    measure();
    container.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      container.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [measure, pages.length]);

  const scrollToRatio = (ratio: number) => {
    const container = document.querySelector<HTMLElement>('[data-canvas-scroll]');
    if (!container) return;
    container.scrollTop = Math.max(
      0,
      Math.min(
        container.scrollHeight - container.clientHeight,
        ratio * (container.scrollHeight - container.clientHeight),
      ),
    );
  };

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();

    const move = (ev: PointerEvent) => {
      const ratio = (ev.clientY - rect.top) / rect.height;
      scrollToRatio(ratio - view.height / 2);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div
      data-print-hide
      data-testid="minimap"
      className="sticky top-3 z-20 hidden w-[64px] shrink-0 self-start rounded-[10px] border border-line bg-paper/90 p-1.5 backdrop-blur xl:block"
      aria-label="Document map"
    >
      <div
        ref={hostRef}
        className="relative cursor-pointer space-y-1.5"
        onPointerDown={(event) => {
          // A click outside the box jumps the canvas there.
          const box = (event.target as HTMLElement).closest('[data-minimap-viewport]');
          if (box) return;
          const host = hostRef.current;
          if (!host) return;
          const rect = host.getBoundingClientRect();
          scrollToRatio((event.clientY - rect.top) / rect.height - view.height / 2);
        }}
      >
        {pages.map((page, index) => (
          <div
            key={index}
            className="relative overflow-hidden rounded-[2px] border border-line bg-white"
            style={{ width: WIDTH, height: PAGE_H }}
          >
            {page.items.slice(0, 14).map((item) => {
              const frame = item.block.frame;
              if (frame) {
                return (
                  <span
                    key={item.key}
                    className="absolute rounded-[1px] bg-ink/25"
                    style={{
                      left: `${Math.max(0, (frame.x / 210) * 100)}%`,
                      top: `${Math.max(0, (frame.y / 297) * 100)}%`,
                      width: `${Math.min(100, (frame.w / 210) * 100)}%`,
                      height: `${Math.min(100, ((frame.h ?? 20) / 297) * 100)}%`,
                    }}
                  />
                );
              }
              const top = 6 + index * 0;
              return (
                <span
                  key={item.key}
                  className="absolute left-[8%] bg-ink/20"
                  style={{ top: `${top}%`, width: '84%', height: 2 }}
                />
              );
            })}
          </div>
        ))}

        <div
          data-minimap-viewport=""
          onPointerDown={startDrag}
          className="pointer-events-auto absolute left-0 right-0 rounded-[3px] border border-accent bg-accent/10"
          style={{
            top: `${view.top * 100}%`,
            height: `${view.height * 100}%`,
          }}
        />
      </div>
      <p className="mt-1 text-center text-[9px] text-mute">{pages.length}p</p>
    </div>
  );
}
