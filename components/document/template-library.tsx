'use client';

import { useMemo } from 'react';
import { ArrowRight, Eye, Wand2 } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { DocPages, type CanvasActions } from './doc-pages';
import type { PatchFn } from './block-view';
import {
  TEMPLATES,
  buildTemplate,
  templatePageCount,
  type TemplateDefinition,
  type TemplateId,
} from '@/lib/document/templates';

/** Read-only rendering needs handlers it will never call. */
const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

export function templateDoc(id: TemplateId, name: string): ReturnType<typeof buildTemplate> {
  return buildTemplate(id, { title: name, client: 'Your client' });
}

/** A live A4 cover, scaled down — the real renderer, not a screenshot. */
export function TemplateThumb({ id, name }: { id: TemplateId; name: string }) {
  const doc = useMemo(() => templateDoc(id, name), [id, name]);
  return (
    <div className="pointer-events-none h-[188px] overflow-hidden rounded-[8px] border border-line bg-desk/40">
      <div className="flex justify-center pt-3">
        <DocPages
          doc={doc}
          editing={false}
          limit={1}
          zoom={0.19}
          onPatch={NO_PATCH}
          actions={NO_ACTIONS}
        />
      </div>
    </div>
  );
}

export function TemplateCard({
  definition,
  onUse,
  onPreview,
  onGuided,
}: {
  definition: TemplateDefinition;
  onUse: () => void;
  onPreview: () => void;
  onGuided?: () => void;
}) {
  const doc = useMemo(() => templateDoc(definition.id, definition.name), [definition]);
  const pages = templatePageCount(doc);

  return (
    <div className="flex flex-col rounded-[12px] border border-line bg-paper p-3 transition hover:border-mute/40">
      <TemplateThumb id={definition.id} name={definition.name} />
      <div className="mt-3 flex items-start justify-between gap-2">
        <p className="text-[13.5px] font-medium leading-snug text-ink">{definition.name}</p>
        <span className="shrink-0 rounded-full bg-desk px-2 py-0.5 text-[12px] font-medium uppercase tracking-wide text-mute">
          {pages} {pages === 1 ? 'page' : 'pages'}
        </span>
      </div>
      <p className="mt-1 line-clamp-2 flex-1 text-[12px] leading-relaxed text-mute">{definition.description}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {definition.highlights.map((highlight) => (
          <span key={highlight} className="rounded-full border border-line px-1.5 py-0.5 text-[12px] text-ink-soft">
            {highlight}
          </span>
        ))}
        <span
          className="ml-auto size-2.5 rounded-full"
          style={{ background: doc.theme.accent }}
          title={`Accent ${doc.theme.accent}`}
          aria-label={`Accent ${doc.theme.accent}`}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" icon={<Eye className="size-3.5" />} onClick={onPreview}>
          Preview
        </Button>
        {onGuided ? (
          <Button size="sm" variant="secondary" icon={<Wand2 className="size-3.5" />} onClick={onGuided}>
            Fill a form
          </Button>
        ) : null}
        <Button size="sm" icon={<ArrowRight className="size-3.5" />} onClick={onUse}>
          Use template
        </Button>
      </div>
    </div>
  );
}

export function TemplatePreviewModal({
  templateId,
  open,
  onClose,
  onUse,
}: {
  templateId: TemplateId | null;
  open: boolean;
  onClose: () => void;
  onUse: (id: TemplateId) => void;
}) {
  const definition = TEMPLATES.find((entry) => entry.id === templateId) ?? null;
  const doc = useMemo(
    () => (definition ? templateDoc(definition.id, definition.name) : null),
    [definition],
  );

  return (
    <Modal
      open={open && Boolean(definition && doc)}
      onClose={onClose}
      size="lg"
      title={definition ? definition.name : 'Template'}
      description={
        definition
          ? `${templatePageCount(doc!)} pages · ${doc!.blocks.length} editable blocks · ${definition.category}`
          : undefined
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          {definition ? (
            <Button size="sm" onClick={() => onUse(definition.id)}>
              Use this template
            </Button>
          ) : null}
        </>
      }
    >
      {doc ? (
        <div className="max-h-[62vh] overflow-y-auto rounded-[8px] bg-desk/40 p-3">
          <DocPages doc={doc} editing={false} zoom={0.62} onPatch={NO_PATCH} actions={NO_ACTIONS} />
        </div>
      ) : null}
    </Modal>
  );
}
