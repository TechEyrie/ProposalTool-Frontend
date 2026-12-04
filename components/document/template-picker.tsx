'use client';

import { useMemo } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import {
  TEMPLATES,
  buildTemplate,
  templatePageCount,
  type TemplateCategory,
  type TemplateId,
} from '@/lib/document/templates';
import type { Doc, PageTone } from '@/lib/document/schema';

/** The paper colour of one page, taken from the document's own page breaks. */
function pageSurfaces(doc: Doc): string[] {
  const noir = doc.theme.preset === 'noir';
  const surfaces: string[] = [];

  // A cover always owns the first page.
  surfaces.push(noir ? '#000000' : '#ffffff');

  for (const block of doc.blocks) {
    if (block.type !== 'pagebreak') continue;
    if (!noir) {
      surfaces.push('#ffffff');
      continue;
    }
    surfaces.push(surfaceFor(block.tone ?? 'dark'));
  }

  return surfaces;
}

function surfaceFor(tone: PageTone): string {
  switch (tone) {
    case 'band':
      return 'linear-gradient(#162d24 0 42%, #ffffff 42% 100%)';
    case 'light':
      return '#ffffff';
    case 'split':
      return 'linear-gradient(#ffffff 0 74%, #d9cbbc 74% 82%, #000000 82% 100%)';
    default:
      return '#000000';
  }
}

function MiniPages({ surfaces, accent }: { surfaces: string[]; accent: string }) {
  const shown = surfaces.slice(0, 8);
  return (
    <div className="flex items-end gap-[3px]" aria-hidden>
      {shown.map((surface, index) => (
        <span
          key={index}
          className="block h-[26px] w-[18px] rounded-[1.5px] border border-ink/10 shadow-[0_1px_1px_rgba(23,24,27,0.08)]"
          style={{ background: surface }}
        >
          <span
            className="mt-[3px] mx-auto block h-[2px] w-[8px] rounded-full opacity-60"
            style={{ background: surface === '#ffffff' ? accent : '#ffffff' }}
          />
        </span>
      ))}
      {surfaces.length > shown.length ? (
        <span className="ml-0.5 self-end pb-[1px] text-[10px] font-medium text-mute">
          +{surfaces.length - shown.length}
        </span>
      ) : null}
    </div>
  );
}

export function TemplatePicker({
  value,
  onChange,
  title,
  client,
}: {
  value: TemplateId;
  onChange: (id: TemplateId) => void;
  title: string;
  client: string;
}) {
  // Built once: the same document the proposal will actually start from.
  const built = useMemo(
    () =>
      TEMPLATES.map((definition) => {
        const doc = buildTemplate(definition.id, { title: 'Sample proposal', client: 'Sample client' });
        return {
          definition,
          pages: templatePageCount(doc),
          surfaces: pageSurfaces(doc),
          accent: doc.theme.accent,
        };
      }),
    [],
  );

  const groups = useMemo(() => {
    const order: TemplateCategory[] = [
      'Start here',
      'Website & product',
      'Brand & design',
      'Marketing & growth',
      'Commercial',
    ];
    return order
      .map((category) => ({ category, items: built.filter((entry) => entry.definition.category === category) }))
      .filter((group) => group.items.length > 0);
  }, [built]);

  return (
    <div className="max-h-[46vh] overflow-y-auto pr-1">
      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.category}>
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">{group.category}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {group.items.map(({ definition, pages, surfaces, accent }) => {
                const selected = definition.id === value;
                return (
                  <button
                    key={definition.id}
                    type="button"
                    onClick={() => onChange(definition.id)}
                    aria-pressed={selected}
                    className={clsx(
                      'relative rounded-[10px] border px-3 py-2.5 text-left transition',
                      selected
                        ? 'border-accent bg-accent/[0.06] ring-1 ring-accent'
                        : 'border-line bg-white/60 hover:border-mute/50 hover:bg-white',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <MiniPages surfaces={surfaces} accent={accent} />
                      {selected ? (
                        <span className="flex size-4 items-center justify-center rounded-full bg-accent text-paper">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium uppercase tracking-wide text-mute">
                          {pages} pg
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[12.5px] font-medium leading-snug text-ink">{definition.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-mute">
                      {definition.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[11.5px] leading-relaxed text-mute">
        Every template is a real A4 document — nothing is a picture. {templateByIdSummary(value, title, client)}
      </p>
    </div>
  );
}

function templateByIdSummary(id: TemplateId, title: string, client: string): string {
  const def = TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[0];
  const doc = buildTemplate(id, { title: title.trim() || def.name, client: client.trim() || 'your client' });
  return `${def.name} starts with ${doc.blocks.length} editable blocks across ${templatePageCount(doc)} ${
    templatePageCount(doc) === 1 ? 'page' : 'pages'
  }.`;
}
