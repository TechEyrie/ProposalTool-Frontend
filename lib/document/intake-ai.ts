import { api } from '@/lib/api';
import type { IntakeAnswers } from './intake';

/**
 * AI help for the intake form. The server answers with form values, not with a
 * document, so every word can be checked before it prints.
 */
export async function fillIntakeAi(input: {
  workspaceId: string;
  brief?: string;
  answers?: IntakeAnswers;
  replace?: boolean;
  templateId?: string;
}): Promise<IntakeAnswers> {
  const data = await api<{ answers: IntakeAnswers; model: string }>(
    `/workspaces/${input.workspaceId}/ai/intake`,
    {
      method: 'POST',
      // A free model can take a minute to answer. The default 25s is too short.
      timeoutMs: 120_000,
      body: {
        brief: input.brief?.trim() || undefined,
        answers: input.answers ?? undefined,
        replace: input.replace ?? false,
        templateId: input.templateId,
      },
    },
  );
  return data.answers;
}
