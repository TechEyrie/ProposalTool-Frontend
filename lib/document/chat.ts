import { ApiError, getCsrfToken } from '@/lib/api';
import type { Doc } from './schema';

const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type ChangeNote = {
  kind: string;
  label: string;
  blockId?: string;
  blockType?: string;
};

export type Quota = {
  allowed: boolean;
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
};

export type TurnMeta = { turnId: string; model: string; quota: Quota };

export type TurnDone = {
  turnId: string;
  changed: boolean;
  changeSetId?: string;
  doc: Doc;
  revision: number;
  summary: string;
  changes: ChangeNote[];
  model: string;
  text: string;
  quota?: Quota;
};

export type ChatHistoryEntry = { role: 'user' | 'assistant'; content: string };

/** The text the author had selected, as character offsets in its block. */
export type EditorSelection = {
  blockId: string;
  start: number;
  end: number;
  text: string;
};

export type StreamHandlers = {
  onMeta?: (meta: TurnMeta) => void;
  onStatus?: (message: string) => void;
  onDelta?: (text: string) => void;
  onTool?: (tool: { name: string; label: string; ok: boolean; error?: string }) => void;
  onPreview?: (doc: Doc, changes: ChangeNote[]) => void;
  onDone?: (done: TurnDone) => void;
};

/**
 * Opens the SSE turn. Uses fetch rather than EventSource because the request
 * needs a POST body and the CSRF header, both of which EventSource cannot send.
 */
export async function streamTurn(input: {
  workspaceId: string;
  proposalId: string;
  message: string;
  revision: number;
  history: ChatHistoryEntry[];
  /** Lets "make this bold" mean the selection, not the whole block. */
  selection?: EditorSelection | null;
  signal: AbortSignal;
  handlers: StreamHandlers;
}): Promise<void> {
  const token = await getCsrfToken();
  const res = await fetch(
    `${BASE}/api/workspaces/${input.workspaceId}/proposals/${input.proposalId}/ai/chat`,
    {
      method: 'POST',
      credentials: 'include',
      signal: input.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { 'X-CSRF-Token': token } : {}),
      },
      body: JSON.stringify({
        message: input.message,
        revision: input.revision,
        history: input.history.slice(-10),
        ...(input.selection ? { selection: input.selection } : {}),
      }),
    },
  );

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const error = (payload as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null)
      ?.error;
    throw new ApiError(
      res.status,
      error?.code ?? 'INTERNAL',
      error?.message ?? 'The assistant is unavailable right now.',
      error?.fields ?? {},
    );
  }

  if (!res.body) throw new ApiError(0, 'NETWORK', 'The connection closed before the assistant answered.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const applyEvent = (event: string, data: unknown) => {
    switch (event) {
      case 'ping':
        return;
      case 'meta':
        input.handlers.onMeta?.(data as TurnMeta);
        return;
      case 'status':
        input.handlers.onStatus?.((data as { message?: string }).message ?? '');
        return;
      case 'delta':
        input.handlers.onDelta?.((data as { text?: string }).text ?? '');
        return;
      case 'tool': {
        const tool = data as { name: string; label: string; ok: boolean; error?: string };
        input.handlers.onTool?.(tool);
        return;
      }
      case 'preview': {
        const preview = data as { doc: Doc; changes: ChangeNote[] };
        input.handlers.onPreview?.(preview.doc, preview.changes ?? []);
        return;
      }
      case 'done':
        input.handlers.onDone?.(data as TurnDone);
        return;
      case 'error': {
        const error = data as { message?: string };
        throw new ApiError(500, 'INTERNAL', error.message ?? 'The assistant failed.');
      }
      default:
        return;
    }
  };

  const dispatch = (raw: string) => {
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) return;
    let data: unknown;
    try {
      data = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    applyEvent(event, data);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

    let splitAt = buffer.indexOf('\n\n');
    while (splitAt >= 0) {
      const raw = buffer.slice(0, splitAt);
      buffer = buffer.slice(splitAt + 2);
      splitAt = buffer.indexOf('\n\n');
      if (raw.trim()) dispatch(raw);
    }
  }

  if (buffer.trim()) dispatch(buffer);
}

export async function undoChange(input: {
  workspaceId: string;
  proposalId: string;
  changeSetId: string;
}): Promise<{ doc: Doc; revision: number }> {
  const token = await getCsrfToken();
  const res = await fetch(
    `${BASE}/api/workspaces/${input.workspaceId}/proposals/${input.proposalId}/ai/changes/${input.changeSetId}/undo`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { ...(token ? { 'X-CSRF-Token': token } : {}) },
    },
  );

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, error?.code ?? 'INTERNAL', error?.message ?? 'Could not undo that turn.');
  }

  const proposal = (payload as { proposal: { doc: Doc; revision: number } }).proposal;
  return { doc: proposal.doc, revision: proposal.revision };
}
