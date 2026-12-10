'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Sparkles, Wand2 } from 'lucide-react';
import { Button, HelpTip, Modal, inputClass, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from './doc-pages';
import { IntakeForm, LogoField } from './intake-form';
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
import { fillIntakeAi } from '@/lib/document/intake-ai';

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
  const [brief, setBrief] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [replaceAnswers, setReplaceAnswers] = useState(false);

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

  /** Turns one paragraph into the whole form, then shows the real document. */
  const fillFromBrief = async () => {
    if (!active?.id || !brief.trim()) return;
    setAiBusy(true);
    setAiError('');
    try {
      const filled = await fillIntakeAi({
        workspaceId: active.id,
        brief,
        answers,
        templateId,
      });
      // Keep what the AI does not handle: the logo, the brand colour and the
      // terms toggle stay exactly as the studio set them.
      setAnswers((current) => ({ ...emptyAnswers(), ...current, ...filled }));
      setStep(2);
      toast.push('The form is filled. Check it, then create the proposal.', 'success');
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : 'The AI could not fill the form. Try again.');
    } finally {
      setAiBusy(false);
    }
  };

  /** Writes the copy the studio has not typed yet. */
  const writeCopy = async () => {
    if (!active?.id) return;
    setAiBusy(true);
    setAiError('');
    try {
      const filled = await fillIntakeAi({
        workspaceId: active.id,
        answers,
        replace: replaceAnswers,
        templateId,
      });
      setAnswers((current) => ({ ...emptyAnswers(), ...current, ...filled }));
      toast.push('The copy is written. Check it in the preview.', 'success');
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : 'The AI could not write the copy. Try again.');
    } finally {
      setAiBusy(false);
    }
  };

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
          <div className="rounded-[10px] border border-accent/25 bg-accent/[0.04] p-3">
            <div className="flex flex-wrap items-center gap-1">
              <Sparkles className="size-3.5 text-accent" />
              <p className="text-[12.5px] font-medium text-ink">
                Tell us the whole project in one paragraph
              </p>
              <HelpTip label="About the one-paragraph start">
                Write what the client needs, the main work and the dates. The AI fills client, title,
                summary, scope, deliverables, timeline and pricing. You check every field before the
                document is made.
              </HelpTip>
            </div>
            <textarea
              rows={3}
              value={brief}
              onChange={(event) => setBrief(event.target.value)}
              placeholder="V2 3D Printing needs a catalogue website for about 20 products. WooCommerce, no checkout, a Request a Quote button per product that opens WhatsApp. Design and build in 3 weeks, £2,400."
              className={`${inputClass} mt-2`}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                loading={aiBusy}
                disabled={!brief.trim() || !active?.id}
                onClick={() => void fillFromBrief()}
                icon={<Wand2 className="size-3.5" />}
              >
                Fill the form with AI
              </Button>
              <span className="text-[11.5px] text-mute">
                Or keep going and fill the form yourself.
              </span>
            </div>
            {active?.id ? (
              <div className="mt-3">
                <p className="mb-1 flex items-center gap-1 text-[12px] font-medium text-ink">
                  Logo
                  <HelpTip label="About the logo">
                    Upload your studio mark. It goes on the cover, and in the header of every page
                    when the box is ticked.
                  </HelpTip>
                </p>
                <LogoField
                  answers={answers}
                  onChange={(patch) => setAnswers((current) => ({ ...current, ...patch }))}
                  workspaceId={active.id}
                  canUpload
                />
              </div>
            ) : null}
            {aiError ? (
              <p className="mt-2 rounded-[6px] border border-[#e3bdb4] bg-[#fbeeea] px-2 py-1.5 text-[12px] text-[#8f3220]">
                {aiError}
              </p>
            ) : null}
          </div>

          <div>
            <p className="flex items-center gap-1 text-[12px] font-medium text-ink">
              What is this for?
              <HelpTip label="About the purpose">
                This only changes the template suggestion and the wording. It never limits what you
                can edit later.
              </HelpTip>
            </p>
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
            <div className="mb-3 rounded-[10px] border border-line bg-white/60 p-2.5">
              <div className="flex flex-wrap items-center gap-1">
                <p className="text-[12.5px] font-medium text-ink">Let AI write the copy</p>
                <HelpTip label="About AI copy">
                  The AI reads the fields you already filled and writes the missing copy. It never
                  overwrites your words unless you tick the box.
                </HelpTip>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={aiBusy}
                  disabled={!active?.id}
                  onClick={() => void writeCopy()}
                  icon={<Wand2 className="size-3.5" />}
                >
                  Write copy for me
                </Button>
                <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={replaceAnswers}
                    onChange={(event) => setReplaceAnswers(event.target.checked)}
                    className="size-3.5 accent-[#B4432E]"
                  />
                  Replace my answers
                </label>
              </div>
              {aiError ? (
                <p className="mt-2 rounded-[6px] border border-[#e3bdb4] bg-[#fbeeea] px-2 py-1.5 text-[12px] text-[#8f3220]">
                  {aiError}
                </p>
              ) : null}
            </div>

            <IntakeForm
              answers={answers}
              onChange={(patch) => setAnswers((current) => ({ ...current, ...patch }))}
              compact
              workspaceId={active?.id}
              canUpload={Boolean(active?.id)}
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
