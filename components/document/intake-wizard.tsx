'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Wand2 } from 'lucide-react';
import { Button, Modal, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from './doc-pages';
import { IntakeForm } from './intake-form';
import type { PatchFn } from './block-view';
import { TemplatePicker } from './template-picker';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import {
  buildProposalDoc,
  emptyAnswers,
  PURPOSE_LABEL,
  type Intake,
  type IntakeAnswers,
  type IntakePurpose,
} from '@/lib/document/intake';
import { templateById, type TemplateId } from '@/lib/document/templates';
import { applyWorkspaceDefaults } from '@/lib/document/defaults';

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

const DRAFT_KEY = 'proposal-intake-draft-v1';

const PURPOSES = Object.keys(PURPOSE_LABEL) as IntakePurpose[];

/**
 * The guided path: choose a template and a purpose, answer the questions, watch
 * the real A4 pages build themselves, then create the proposal with its answers
 * attached so it can be regenerated later.
 */
export function IntakeWizard({
  open,
  onClose,
  initialTemplateId = 'service',
  initialAnswers,
  initialPurpose,
}: {
  open: boolean;
  onClose: () => void;
  initialTemplateId?: TemplateId;
  /** Answers from a client's intake link, which take precedence over a draft. */
  initialAnswers?: IntakeAnswers | null;
  initialPurpose?: IntakePurpose | null;
}) {
  const { active } = useActiveWorkspace();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [step, setStep] = useState<1 | 2>(1);
  const [templateId, setTemplateId] = useState<TemplateId>(initialTemplateId);
  const [purpose, setPurpose] = useState<IntakePurpose>('new-client');
  const [answers, setAnswers] = useState<IntakeAnswers>(() => emptyAnswers());

  // Reopening picks up the last draft: the form is long enough to lose.
  useEffect(() => {
    if (!open) return;
    setStep(initialAnswers ? 2 : 1);
    setTemplateId(initialTemplateId);
    if (initialPurpose) setPurpose(initialPurpose);

    // A client's answers always win over a local draft.
    if (initialAnswers) {
      setAnswers({ ...emptyAnswers(), ...initialAnswers });
      return;
    }

    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        templateId?: TemplateId;
        purpose?: IntakePurpose;
        answers?: IntakeAnswers;
      };
      if (parsed.templateId) setTemplateId(parsed.templateId);
      if (parsed.purpose) setPurpose(parsed.purpose);
      if (parsed.answers) setAnswers({ ...emptyAnswers(), ...parsed.answers });
    } catch {
      // A corrupt draft is not worth a broken dialog.
    }
  }, [initialAnswers, initialPurpose, initialTemplateId, open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ templateId, purpose, answers }));
      } catch {
        // Private mode: drafts simply do not persist.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [answers, open, purpose, templateId]);

  const preview = useMemo(
    () =>
      applyWorkspaceDefaults(
        buildProposalDoc(templateId, answers, {
          title: answers.projectTitle,
          client: answers.clientName,
        }),
        active?.defaults,
      ),
    [active?.defaults, answers, templateId],
  );

  const template = templateById(templateId);
  const ready = Boolean((answers.clientName ?? '').trim() && (answers.projectTitle ?? '').trim());

  const create = useMutation({
    mutationFn: () => {
      const intake: Intake = {
        templateId,
        purpose,
        answers,
        generatedAt: new Date().toISOString(),
      };
      return api<{ proposal: { id: string } }>(`/workspaces/${active!.id}/proposals`, {
        method: 'POST',
        body: {
          title: (answers.projectTitle ?? '').trim() || template.name,
          client: (answers.clientName ?? '').trim(),
          doc: preview,
          intake,
        },
      });
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push('Proposal built from the form.', 'success');
      onClose();
      router.push(`/dashboard/proposals/${data.proposal.id}`);
    },
    onError: (err) => toast.push((err as ApiError).message ?? 'That proposal could not be created.', 'error'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={step === 1 ? 'New proposal from a form' : template.name}
      description={
        step === 1
          ? 'Pick what you are writing and why. The client answers the questions, you hand over the finished document.'
          : 'Answers fill the template. The preview is the real document, not a mock-up.'
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {step === 1 ? (
            <Button size="sm" icon={<ArrowRight className="size-3.5" />} onClick={() => setStep(2)}>
              Continue
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<ArrowLeft className="size-3.5" />}
                onClick={() => setStep(1)}
              >
                Back
              </Button>
              <Button
                size="sm"
                loading={create.isPending}
                disabled={!ready}
                icon={<Check className="size-3.5" />}
                onClick={() => create.mutate()}
              >
                Create proposal
              </Button>
            </>
          )}
        </>
      }
    >
      {step === 1 ? (
        <div className="space-y-4">
          <div>
            <p className="text-[12px] font-medium text-ink">What is this for?</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {PURPOSES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPurpose(option)}
                  aria-pressed={purpose === option}
                  className={
                    purpose === option
                      ? 'rounded-[8px] border border-accent bg-accent/10 px-2 py-1.5 text-[12px] font-medium text-ink'
                      : 'rounded-[8px] border border-line px-2 py-1.5 text-[12px] text-mute transition hover:border-mute/50'
                  }
                >
                  {PURPOSE_LABEL[option]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="text-[12px] font-medium text-ink">Template</p>
              <p className="text-[12px] text-mute">{template.highlights.join(' · ')}</p>
            </div>
            <TemplatePicker
              value={templateId}
              onChange={setTemplateId}
              title={answers.projectTitle ?? ''}
              client={answers.clientName ?? ''}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <IntakeForm
              answers={answers}
              onChange={(patch) => setAnswers((current) => ({ ...current, ...patch }))}
              compact
            />
            <p className="mt-3 text-[12px] text-mute">
              Missing answers print as “TBC” — nothing is invented. You can change any of this later with
              “Update from form” in the editor.
            </p>
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-0">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Live preview</p>
                <span className="rounded-full bg-desk px-2 py-0.5 text-[12px] text-mute">
                  {preview.blocks.length} blocks
                </span>
              </div>
              <div className="max-h-[54vh] overflow-y-auto rounded-[8px] bg-desk/40 p-2">
                <DocPages doc={preview} editing={false} zoom={0.42} onPatch={NO_PATCH} actions={NO_ACTIONS} />
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/**
 * Re-runs the form against the document. Rebuild is deliberate: it replaces
 * hand edits with the answers, which is why the dialog says so before it runs.
 */
export function IntakeUpdateModal({
  open,
  onClose,
  intake,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  intake: Intake | null;
  onApply: (doc: ReturnType<typeof buildProposalDoc>, intake: Intake) => void;
}) {
  const [answers, setAnswers] = useState<IntakeAnswers>(() => intake?.answers ?? emptyAnswers());

  useEffect(() => {
    if (open && intake) setAnswers({ ...emptyAnswers(), ...intake.answers });
  }, [intake, open]);

  if (!intake) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Update from the form"
      description="The document is rebuilt from these answers. Hand edits to the text are replaced — keep a version checkpoint first if you need them."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            icon={<Wand2 className="size-3.5" />}
            onClick={() => {
              const doc = buildProposalDoc(intake.templateId, answers);
              const next: Intake = { ...intake, answers, generatedAt: new Date().toISOString() };
              onApply(doc, next);
              onClose();
            }}
          >
            Rebuild document
          </Button>
        </>
      }
    >
      <div className="max-h-[64vh] overflow-y-auto pr-1">
        <IntakeForm
          answers={answers}
          onChange={(patch) => setAnswers((current) => ({ ...current, ...patch }))}
          compact
        />
      </div>
    </Modal>
  );
}
