'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Input, Modal, useToast } from '@/components/ui';
import { TemplateCard, TemplatePreviewModal } from '@/components/document/template-library';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { TEMPLATES, buildTemplate, templateById, type TemplateCategory, type TemplateId } from '@/lib/document/templates';

const CATEGORIES: TemplateCategory[] = [
  'Start here',
  'Website & product',
  'Brand & design',
  'Marketing & growth',
  'Commercial',
];

export default function TemplatesPage() {
  const { active } = useActiveWorkspace();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [preview, setPreview] = useState<TemplateId | null>(null);
  const [using, setUsing] = useState<TemplateId | null>(null);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');

  const chosen = using ? templateById(using) : null;

  const create = useMutation({
    mutationFn: async () => {
      if (!using) throw new Error('Pick a template first.');
      const doc = buildTemplate(using, { title: title.trim(), client: client.trim() });
      return api<{ proposal: { id: string } }>(`/workspaces/${active!.id}/proposals`, {
        method: 'POST',
        body: { title: title.trim(), client: client.trim(), doc },
      });
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      setUsing(null);
      setTitle('');
      setClient('');
      router.push(`/dashboard/proposals/${data.proposal.id}`);
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  function startUsing(id: TemplateId) {
    setPreview(null);
    setUsing(id);
    setTitle('');
    setClient('');
  }

  if (!active) {
    return <p className="py-20 text-center text-[13px] text-mute">Select a workspace first.</p>;
  }

  return (
    <div className="mx-auto max-w-[1120px]">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-mute">Library</p>
        <h1 className="mt-1.5 font-display text-[30px] leading-tight text-ink">Templates</h1>
        <p className="mt-1 max-w-[560px] text-[13.5px] text-ink-soft">
          {TEMPLATES.length} finished documents, each with its own colours, logo and page count. Preview the real A4
          pages, then start from one and edit everything.
        </p>
      </div>

      <div className="mt-7 space-y-8">
        {CATEGORIES.map((category) => {
          const items = TEMPLATES.filter((template) => template.category === category);
          if (items.length === 0) return null;
          return (
            <section key={category}>
              <div className="mb-2.5 flex items-baseline justify-between">
                <h2 className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-mute">{category}</h2>
                <span className="text-[11px] text-mute">
                  {items.length} {items.length === 1 ? 'template' : 'templates'}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((definition) => (
                  <TemplateCard
                    key={definition.id}
                    definition={definition}
                    onPreview={() => setPreview(definition.id)}
                    onUse={() => startUsing(definition.id)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <TemplatePreviewModal
        templateId={preview}
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        onUse={startUsing}
      />

      <Modal
        open={Boolean(using)}
        onClose={() => setUsing(null)}
        title={chosen ? `Start from ${chosen.name}` : 'Start from a template'}
        description="Give it a name and a client. Every block stays editable, and the assistant can rewrite it from there."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setUsing(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={create.isPending}
              disabled={title.trim().length < 2}
              onClick={() => create.mutate()}
            >
              Create
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="tpl-title">
            <Input
              id="tpl-title"
              autoFocus
              placeholder={chosen?.name}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field label="Client" htmlFor="tpl-client" hint="Optional">
            <Input
              id="tpl-client"
              placeholder="Nordwell"
              value={client}
              onChange={(event) => setClient(event.target.value)}
            />
          </Field>
        </div>
        {chosen ? <p className="mt-3 text-[11.5px] text-mute">{chosen.highlights.join(' · ')}</p> : null}
      </Modal>
    </div>
  );
}
