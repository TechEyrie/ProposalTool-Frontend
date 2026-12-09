'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { TEMPLATES, templateById, type TemplateId } from '@/lib/document/templates';
import type { IntakeAnswers } from '@/lib/document/intake';

type IntakeLinkItem = {
  id: string;
  templateId: string;
  purpose: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  answers: IntakeAnswers | null;
  viewCount: number;
};

/**
 * The studio's side of a public intake form: send a link, watch for answers,
 * then build the proposal from them in one click.
 */
export function IntakeLinksPanel({
  onBuild,
}: {
  onBuild: (templateId: TemplateId, answers: IntakeAnswers) => void;
}) {
  const { active } = useActiveWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [templateId, setTemplateId] = useState<TemplateId>('service');
  const [fresh, setFresh] = useState<string | null>(null);

  const links = useQuery<{ intakeLinks: IntakeLinkItem[] }, ApiError>({
    queryKey: ['intake-links', active?.id],
    queryFn: () => api(`/workspaces/${active!.id}/intakes`),
    enabled: Boolean(active?.id),
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ intakeLink: { token: string; path: string } }>(`/workspaces/${active!.id}/intakes`, {
        method: 'POST',
        body: { templateId, label: templateById(templateId).name },
      }),
    onSuccess: async (data) => {
      const url = `${window.location.origin}${data.intakeLink.path}`;
      setFresh(url);
      await copy(url);
      await queryClient.invalidateQueries({ queryKey: ['intake-links', active?.id] });
      toast.push('Client form link copied.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const revoke = useMutation({
    mutationFn: (id: string) =>
      api(`/workspaces/${active!.id}/intakes/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['intake-links', active?.id] }),
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  if (!active) return null;

  const items = links.data?.intakeLinks ?? [];

  return (
    <section className="mt-10 rounded-[14px] border border-line bg-paper p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Client intake</p>
          <h2 className="mt-1 text-[17px] font-medium text-ink">Send a form, get the answers</h2>
          <p className="mt-1 max-w-[520px] text-[12.5px] text-ink-soft">
            The client opens a link, answers the questions and never touches the editor. You turn the
            answers into a finished proposal here.
          </p>
        </div>
        <div className="flex items-end gap-1.5">
          <label className="text-[12px] text-mute">
            <span className="sr-only">Template for the form</span>
            <select
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value as TemplateId)}
              className="h-8 max-w-[220px] rounded-[7px] border border-line bg-white px-2 text-[12px] text-ink"
            >
              {TEMPLATES.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" icon={<Link2 className="size-3.5" />} loading={create.isPending} onClick={() => create.mutate()}>
            New link
          </Button>
        </div>
      </div>

      {fresh ? (
        <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-line bg-desk/40 px-2 py-1.5">
          <Check className="size-3.5 text-sage" />
          <input
            readOnly
            value={fresh}
            aria-label="Client form link"
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 bg-transparent text-[12px] text-ink-soft outline-none"
          />
          <Button size="sm" variant="ghost" icon={<Copy className="size-3.5" />} onClick={() => copy(fresh)}>
            Copy
          </Button>
        </div>
      ) : null}

      <div className="mt-3 space-y-1.5">
        {links.isPending ? (
          <p className="flex items-center gap-1.5 text-[12px] text-mute">
            <Loader2 className="size-3.5 animate-spin" /> Loading links…
          </p>
        ) : null}

        {!links.isPending && items.length === 0 ? (
          <p className="rounded-[8px] border border-dashed border-line px-3 py-3 text-[12px] text-mute">
            No client forms yet. Create one and send the link.
          </p>
        ) : null}

        {items.map((item) => {
          const submitted = Boolean(item.submittedAt);
          const expired = item.expiresAt ? new Date(item.expiresAt).getTime() < Date.now() : false;
          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-2 rounded-[8px] border border-line bg-white/60 px-2.5 py-2"
            >
              <span className="text-[12px] font-medium text-ink">
                {templateById(item.templateId as TemplateId).name}
              </span>
              <span
                className={
                  submitted
                    ? 'rounded-full bg-sage/10 px-2 py-0.5 text-[12px] font-medium text-sage'
                    : expired
                      ? 'rounded-full bg-ink/[0.06] px-2 py-0.5 text-[12px] text-mute'
                      : 'rounded-full bg-amber/10 px-2 py-0.5 text-[12px] font-medium text-amber'
                }
              >
                {submitted ? 'Answers in' : expired ? 'Expired' : 'Waiting'}
              </span>
              <span className="text-[12px] text-mute">
                {item.answers?.clientName ? `For ${item.answers.clientName}` : `${item.viewCount} views`}
              </span>

              {submitted ? (
                <Button
                  size="sm"
                  className="ml-auto"
                  icon={<Sparkles className="size-3.5" />}
                  onClick={() => onBuild(item.templateId as TemplateId, item.answers ?? {})}
                >
                  Build proposal
                </Button>
              ) : null}

              <button
                type="button"
                aria-label="Revoke this link"
                title="Revoke"
                onClick={() => revoke.mutate(item.id)}
                className="grid size-7 place-items-center rounded-[5px] text-mute transition hover:bg-ink/5 hover:text-[#a8432f]"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

async function copy(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Clipboard permissions can be denied; the field stays selectable.
  }
}
