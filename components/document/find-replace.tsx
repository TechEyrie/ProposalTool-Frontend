'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal } from '@/components/ui';
import { blockLabel, type Doc } from '@/lib/document/schema';
import {
  blockFields,
  countMatches,
  matchingBlocks,
  replaceAll,
  replaceFirst,
} from '@/lib/document/find';

/**
 * Find and replace over the document's real text fields: cover copy, headings,
 * list items, table cells, captions and labels. Rich runs are matched per run
 * so formatting survives a replacement.
 */
export function FindReplace({
  open,
  doc,
  onClose,
  onApply,
  onGoTo,
}: {
  open: boolean;
  doc: Doc;
  onClose: () => void;
  onApply: (next: Doc, count: number) => void;
  onGoTo: (blockId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setReplacement('');
  }, [open]);

  const count = useMemo(
    () => countMatches(doc, query, caseSensitive),
    [caseSensitive, doc, query],
  );
  const ids = useMemo(
    () => matchingBlocks(doc, query, caseSensitive),
    [caseSensitive, doc, query],
  );

  const rows = useMemo(() => {
    if (!query) return [];
    const rx = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? '' : 'i');
    return ids.slice(0, 30).map((id) => {
      const block = doc.blocks.find((entry) => entry.id === id);
      const field = block
        ? blockFields(block).find((entry) => rx.test(entry.value))
        : undefined;
      let snippet = field?.value ?? '';
      if (snippet.length > 90) {
        const index = snippet.toLowerCase().indexOf(query.toLowerCase());
        const start = Math.max(0, index - 30);
        snippet = `${start > 0 ? '…' : ''}${snippet.slice(start, start + 90)}…`;
      }
      return {
        id,
        label: block ? blockLabel(block.type) : 'Block',
        snippet,
      };
    });
  }, [caseSensitive, doc, ids, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Find and replace"
      description="Searches the text of every block. Formatting is kept."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={count === 0}
            onClick={() => {
              const result = replaceFirst(doc, query, replacement, caseSensitive);
              if (result.count > 0) onApply(result.doc, result.count);
            }}
          >
            Replace
          </Button>
          <Button
            size="sm"
            disabled={count === 0}
            onClick={() => {
              const result = replaceAll(doc, query, replacement, caseSensitive);
              if (result.count > 0) onApply(result.doc, result.count);
            }}
          >
            Replace all
          </Button>
        </>
      }
    >
      <div className="space-y-2.5">
        <Input
          autoFocus
          placeholder="Find"
          aria-label="Find"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Input
          placeholder="Replace with"
          aria-label="Replace with"
          value={replacement}
          onChange={(event) => setReplacement(event.target.value)}
        />

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(event) => setCaseSensitive(event.target.checked)}
              className="accent-accent"
            />
            Match case
          </label>
          <span className="text-[12px] text-mute">
            {query
              ? `${count} ${count === 1 ? 'match' : 'matches'} in ${ids.length} ${
                  ids.length === 1 ? 'block' : 'blocks'
                }`
              : 'Type to search'}
          </span>
        </div>

        {query && rows.length > 0 ? (
          <div className="max-h-[240px] space-y-1 overflow-y-auto rounded-[8px] border border-line bg-white/60 p-1.5">
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => onGoTo(row.id)}
                className="flex w-full items-start gap-2 rounded-[5px] px-2 py-1.5 text-left hover:bg-desk/60"
              >
                <span className="mt-0.5 shrink-0 rounded-[3px] bg-desk px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-mute">
                  {row.label}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-ink-soft">{row.snippet}</span>
              </button>
            ))}
          </div>
        ) : null}

        {query && count === 0 ? (
          <p className="rounded-[8px] border border-dashed border-line px-3 py-2.5 text-[12px] text-mute">
            Nothing matches “{query}”. Try a shorter phrase or turn off Match case.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
