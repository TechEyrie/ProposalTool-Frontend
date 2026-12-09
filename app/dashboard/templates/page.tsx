'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Trash2, Wand2 } from 'lucide-react';
import { Button, Field, Input, Modal, useToast } from '@/components/ui';
import { TemplateCard, TemplatePreviewModal } from '@/components/document/template-library';
import { IntakeWizard } from '@/components/document/intake-wizard';
import { IntakeLinksPanel } from '@/components/document/intake-links';
import type { IntakeAnswers } from '@/lib/document/intake';
import { applyWorkspaceDefaults } from '@/lib/document/defaults';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { TEMPLATES, buildTemplate, templateById, type TemplateCategory, type TemplateId } from '@/lib/document/templates';
import type { Doc } from '@/lib/document/schema';

type SavedTemplate = {
  id: string;
  name: string;
  category: string;
  blockCount: number;
  createdAt: string;
  doc?: Doc;
};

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
  const [guided, setGuided] = useState<{ templateId: TemplateId; answers?: IntakeAnswers } | null>(null);
  const [saved, setSaved] = useState<SavedTemplate | null>(null);
  const [savedTitle, setSavedTitle] = useState('');
  const [savedClient, setSavedClient] = useState('');

  const chosen = using ? templateById(using) : null;

  const create = useMutation({
    mutationFn: async () => {
      if (!using) throw new Error('Pick a template first.');
      const doc = applyWorkspaceDefaults(
        buildTemplate(using, { title: title.trim(), client: client.trim() }),
        active?.defaults,
      );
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

  const savedTemplates = useQuery<{ docTemplates: SavedTemplate[] }, ApiError>({
    queryKey: ['doc-templates', active?.id],
    queryFn: () => api(`/workspaces/${active!.id}/doc-templates`),
    enabled: Boolean(active?.id),
  });

  const createSaved = useMutation({
    mutationFn: (template: SavedTemplate) =>
      api<{ proposal: { id: string } }>(`/workspaces/${active!.id}/proposals`, {
        method: 'POST',
        body: {
          title: savedTitle.trim() || template.name,
          client: savedClient.trim(),
          doc: applyWorkspaceDefaults(template.doc as Doc, active?.defaults),
        },
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      setSaved(null);
      router.push(`/dashboard/proposals/${data.proposal.id}`);
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const loadSaved = useMutation({
    mutationFn: (id: string) =>
      api<{ docTemplate: SavedTemplate }>(`/workspaces/${active!.id}/doc-templates/${id}`),
    onSuccess: (data) => {
      setSaved(data.docTemplate);
      setSavedTitle('');
      setSavedClient('');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const removeSaved = useMutation({
    mutationFn: (id: string) =>
      api(`/workspaces/${active!.id}/doc-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['doc-templates', active?.id] }),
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
        <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-mute">Library</p>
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
                <h2 className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">{category}</h2>
                <span className="text-[12px] text-mute">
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
                    onGuided={() => setGuided({ templateId: definition.id })}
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

      <IntakeWizard
        open={Boolean(guided)}
        initialTemplateId={guided?.templateId ?? 'service'}
        initialAnswers={guided?.answers ?? null}
        onClose={() => setGuided(null)}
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
        {chosen ? <p className="mt-3 text-[12px] text-mute">{chosen.highlights.join(' · ')}</p> : null}
        {chosen ? (
          <button
            type="button"
            onClick={() => {
              const id = chosen.id;
              setUsing(null);
              setGuided({ templateId: id });
            }}
            className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:underline"
          >
            <Wand2 className="size-3.5" /> Fill a form instead of typing it
          </button>
        ) : null}
      </Modal>

      {savedTemplates.data && savedTemplates.data.docTemplates.length > 0 ? (
        <section className="mt-10">
          <div className="mb-2.5 flex items-baseline justify-between">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.16em] text-mute">Your templates</h2>
            <span className="text-[12px] text-mute">
              Saved from your own documents
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedTemplates.data.docTemplates.map((template) => (
              <div
                key={template.id}
                className="flex flex-col rounded-[12px] border border-line bg-paper p-3"
              >
                <span className="grid size-7 place-items-center rounded-[6px] bg-desk text-mute">
                  <FileText className="size-3.5" />
                </span>
                <p className="mt-2 text-[13.5px] font-medium text-ink">{template.name}</p>
                <p className="mt-0.5 text-[12px] text-mute">
                  {template.category} · {template.blockCount} blocks
                </p>
                <div className="mt-3 flex items-center gap-1.5">
                  <Button
                    size="sm"
                    loading={loadSaved.isPending && loadSaved.variables === template.id}
                    onClick={() => loadSaved.mutate(template.id)}
                  >
                    Use template
                  </Button>
                  <button
                    type="button"
                    aria-label={`Delete ${template.name}`}
                    title="Delete template"
                    onClick={() => removeSaved.mutate(template.id)}
                    className="ml-auto grid size-7 place-items-center rounded-[5px] text-mute hover:bg-ink/5 hover:text-[#a8432f]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <Modal
        open={Boolean(saved)}
        onClose={() => setSaved(null)}
        title={saved ? `Start from ${saved.name}` : 'Start from your template'}
        description="A copy of the saved document. Editing the proposal never changes the template."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setSaved(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={createSaved.isPending}
              disabled={(savedTitle.trim() || saved?.name || '').trim().length < 2}
              onClick={() => saved && createSaved.mutate(saved)}
            >
              Create
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="saved-title">
            <Input
              id="saved-title"
              autoFocus
              placeholder={saved?.name}
              value={savedTitle}
              onChange={(event) => setSavedTitle(event.target.value)}
            />
          </Field>
          <Field label="Client" htmlFor="saved-client" hint="Optional">
            <Input
              id="saved-client"
              placeholder="Nordwell"
              value={savedClient}
              onChange={(event) => setSavedClient(event.target.value)}
            />
          </Field>
        </div>
      </Modal>

      <IntakeLinksPanel
        onBuild={(templateId, answers) => setGuided({ templateId, answers })}
      />
    </div>
  );
}
