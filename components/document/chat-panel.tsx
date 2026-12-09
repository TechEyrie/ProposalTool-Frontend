'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowUp,
  Check,
  CircleAlert,
  Loader2,
  Sparkles,
  Square,
  Undo2,
  X,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/components/ui';
import type { Doc } from '@/lib/document/schema';
import {
  streamTurn,
  undoChange,
  type ChangeNote,
  type ChatHistoryEntry,
  type EditorSelection,
  type Quota,
} from '@/lib/document/chat';

type ToolChip = { name: string; label: string; ok: boolean; error?: string };

type TurnInfo = {
  changeSetId?: string;
  summary: string;
  changes: ChangeNote[];
  changed: boolean;
  undone?: boolean;
};

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  tools: ToolChip[];
  turn?: TurnInfo;
  error?: string;
  pending?: boolean;
  stopped?: boolean;
};

const SUGGESTIONS = [
  'Turn the pricing into a 3-phase table',
  'Tighten the opening paragraph',
  'Add a scope section before pricing',
  'Give the proposal an executive summary',
];

function nextId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function ChatPanel({
  workspaceId,
  proposalId,
  onBusyChange,
  onPreview,
  onApply,
  prepare,
  selection,
  onSelectionUsed,
  onClose,
}: {
  workspaceId: string;
  proposalId: string;
  onBusyChange: (busy: boolean) => void;
  onPreview: (doc: Doc | null) => void;
  onApply: (doc: Doc, revision: number) => void;
  /** Saves local edits first and returns the revision the turn must start from. */
  prepare: () => Promise<number>;
  /** What the author has selected on the page, if anything. */
  selection?: EditorSelection | null;
  onSelectionUsed?: () => void;
  onClose?: () => void;
}) {
  const toast = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [quota, setQuota] = useState<Quota | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<Message[]>([]);
  messagesRef.current = messages;

  useEffect(() => {
    let alive = true;
    api<{ quota: Quota; configured: boolean }>(
      `/workspaces/${workspaceId}/proposals/${proposalId}/ai/quota`,
    )
      .then((data) => {
        if (!alive) return;
        setQuota(data.quota);
        setConfigured(data.configured);
      })
      .catch(() => {
        if (alive) setConfigured(null);
      });
    return () => {
      alive = false;
    };
  }, [workspaceId, proposalId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, status]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchMessage = useCallback((id: string, patch: (message: Message) => Message) => {
    setMessages((current) => current.map((message) => (message.id === id ? patch(message) : message)));
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (!message || busy) return;

      const history: ChatHistoryEntry[] = messagesRef.current
        .filter((entry) => entry.role === 'user' || entry.text.trim().length > 0)
        .slice(-10)
        .map((entry) => ({ role: entry.role, content: entry.text.trim() }));

      const assistantId = nextId('msg');
      setMessages((current) => [
        ...current,
        { id: nextId('msg'), role: 'user', text: message, tools: [] },
        { id: assistantId, role: 'assistant', text: '', tools: [], pending: true },
      ]);
      setInput('');
      setBusy(true);
      onBusyChange(true);
      setStatus(selection ? 'Formatting your selection' : 'Reading the document');

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        // Any unsaved typing must reach the server before the model reads it.
        const startRevision = await prepare();
        // The selection belongs to this message; a later turn must not reuse it.
        if (selection) onSelectionUsed?.();

        await streamTurn({
          workspaceId,
          proposalId,
          message,
          revision: startRevision,
          history,
          selection,
          signal: controller.signal,
          handlers: {
            onMeta: (meta) => setQuota(meta.quota),
            onStatus: (next) => setStatus(next),
            onDelta: (chunk) =>
              patchMessage(assistantId, (entry) => ({ ...entry, text: entry.text + chunk })),
            onTool: (tool) =>
              patchMessage(assistantId, (entry) => ({ ...entry, tools: [...entry.tools, tool] })),
            onPreview: (doc) => onPreview(doc),
            onDone: (done) => {
              setQuota(done.quota ?? null);
              onPreview(null);
              patchMessage(assistantId, (entry) => ({
                ...entry,
                pending: false,
                text: entry.text.trim() || done.text.trim(),
                turn: {
                  changeSetId: done.changeSetId,
                  summary: done.summary,
                  changes: done.changes ?? [],
                  changed: done.changed,
                },
              }));
              onApply(done.doc, done.revision);
            },
          },
        });
      } catch (err) {
        onPreview(null);
        const aborted = controller.signal.aborted;
        patchMessage(assistantId, (entry) => ({
          ...entry,
          pending: false,
          stopped: aborted,
          error: aborted
            ? undefined
            : err instanceof ApiError
              ? err.message
              : 'The assistant lost its connection. Try again.',
        }));
        if (!aborted && err instanceof ApiError) toast.push(err.message, 'error');
      } finally {
        abortRef.current = null;
        setBusy(false);
        onBusyChange(false);
        setStatus('');
      }
    },
    [
      busy,
      onApply,
      onBusyChange,
      onPreview,
      onSelectionUsed,
      patchMessage,
      prepare,
      proposalId,
      selection,
      toast,
      workspaceId,
    ],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    setStatus('');
  }, []);

  const undo = useCallback(
    async (message: Message) => {
      if (!message.turn?.changeSetId) return;
      setUndoing(message.id);
      try {
        const restored = await undoChange({
          workspaceId,
          proposalId,
          changeSetId: message.turn.changeSetId,
        });
        onApply(restored.doc, restored.revision);
        patchMessage(message.id, (entry) => ({
          ...entry,
          turn: entry.turn ? { ...entry.turn, undone: true } : entry.turn,
        }));
        toast.push('That turn is undone.', 'success');
      } catch (err) {
        toast.push(err instanceof ApiError ? err.message : 'Could not undo that turn.', 'error');
      } finally {
        setUndoing(null);
      }
    },
    [onApply, patchMessage, proposalId, toast, workspaceId],
  );

  const empty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-rail text-paper">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-[#E9B5A5]" />
          <span className="text-[12.5px] font-medium text-paper/90">Assistant</span>
          {busy ? (
            <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9.5px] uppercase tracking-wide text-paper/60">
              <span className="size-1 animate-pulse rounded-full bg-[#8BC7A8]" />
              working
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {quota ? (
            <span
              className="rounded-full border border-white/12 px-2 py-0.5 text-[9.5px] tracking-wide text-paper/45"
              title={`Resets ${new Date(quota.resetAt).toLocaleString()}`}
            >
              {quota.remaining} left today
            </span>
          ) : null}
          {onClose ? (
            <button
              onClick={onClose}
              aria-label="Close assistant"
              className="rounded-md p-1 text-paper/50 transition hover:bg-white/10 hover:text-paper lg:hidden"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {empty ? (
          <div className="space-y-4">
            <div className="rounded-[10px] border border-white/10 bg-white/[0.04] p-3">
              <p className="text-[12px] leading-relaxed text-paper/70">
                Describe the proposal or the change — scope, dates, pricing, tone. Edits appear on the page as they
                are staged, then land as one undoable revision.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-paper/35">Try</p>
              <div className="mt-2 space-y-1.5">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => void send(suggestion)}
                    disabled={busy || configured === false}
                    className="w-full rounded-[8px] border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left text-[12px] leading-snug text-paper/65 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-paper/90 disabled:opacity-40"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="flex justify-end">
                  <p className="max-w-[92%] whitespace-pre-wrap rounded-[10px] rounded-br-[2px] bg-white/[0.09] px-2.5 py-2 text-[12px] leading-relaxed text-paper/85">
                    {message.text}
                  </p>
                </div>
              ) : (
                <div key={message.id} className="space-y-2">
                  {message.text ? (
                    <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-paper/80">
                      {message.text}
                      {message.pending && !message.text ? <span className="animate-blink">▍</span> : null}
                    </p>
                  ) : message.pending ? (
                    <p className="flex items-center gap-2 text-[12px] text-paper/45">
                      <Loader2 className="size-3 animate-spin" />
                      {status || 'Thinking'}
                    </p>
                  ) : null}

                  {message.tools.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {message.tools.map((tool, index) => (
                        <span
                          key={`${tool.name}-${index}`}
                          title={tool.error ?? tool.name}
                          className={clsx(
                            'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] leading-none',
                            tool.ok
                              ? 'border-white/12 bg-white/[0.04] text-paper/50'
                              : 'border-[#c8695a]/40 bg-[#c8695a]/10 text-[#f0b3a8]',
                          )}
                        >
                          {tool.ok ? <Check className="size-2.5" /> : <CircleAlert className="size-2.5" />}
                          {tool.label}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {message.turn?.changed && message.turn.changeSetId ? (
                    <div
                      className={clsx(
                        'rounded-[9px] border p-2.5',
                        message.turn.undone
                          ? 'border-white/10 bg-white/[0.03] opacity-70'
                          : 'border-accent/40 bg-accent/15',
                      )}
                    >
                      <p className="text-[9px] font-medium uppercase tracking-wide text-[#E9B5A5]">
                        {message.turn.undone ? 'Undone' : 'Page updated'}
                      </p>
                      <p className="mt-1 text-[12px] leading-snug text-paper/80">{message.turn.summary}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-paper/40">
                          {message.turn.changes.length} change{message.turn.changes.length === 1 ? '' : 's'}
                        </span>
                        {message.turn.undone ? null : (
                          <button
                            onClick={() => void undo(message)}
                            disabled={undoing === message.id}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#E9B5A5] transition hover:text-paper disabled:opacity-50"
                          >
                            {undoing === message.id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Undo2 className="size-3" />
                            )}
                            Undo this turn
                          </button>
                        )}
                      </div>
                    </div>
                  ) : !message.pending && message.turn && !message.turn.changed ? (
                    <p className="text-[12px] text-paper/40">No page changes were needed.</p>
                  ) : null}

                  {message.stopped ? (
                    <p className="flex items-center gap-1.5 text-[12px] text-paper/40">
                      <Square className="size-2.5" /> Stopped before saving.
                    </p>
                  ) : null}

                  {message.error ? (
                    <p className="flex items-start gap-1.5 rounded-[8px] border border-[#c8695a]/35 bg-[#c8695a]/10 px-2 py-1.5 text-[12px] leading-snug text-[#f0b3a8]">
                      <CircleAlert className="mt-px size-3 shrink-0" />
                      {message.error}
                    </p>
                  ) : null}
                </div>
              ),
            )}

            {busy && status ? (
              <p className="flex items-center gap-2 text-[12px] text-paper/40">
                <Loader2 className="size-3 animate-spin" />
                {status}
              </p>
            ) : null}
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {selection && !busy ? (
          <p
            data-testid="assistant-selection"
            className="mb-2 flex items-center gap-1.5 truncate rounded-[8px] border border-white/12 bg-white/[0.04] px-2 py-1 text-[12px] text-paper/60"
            title={selection.text}
          >
            <span className="shrink-0 text-paper/40">Selection</span>
            <span className="truncate text-paper/80">“{selection.text}”</span>
          </p>
        ) : null}
        {configured === false ? (
          <p className="mb-2 rounded-[8px] border border-[#c9a15a]/30 bg-[#c9a15a]/10 px-2 py-1.5 text-[12px] leading-snug text-[#e7cf9f]">
            The assistant is not configured. Add <code className="font-mono">OPENROUTER_API_KEY</code> to the backend
            environment, then restart the API.
          </p>
        ) : null}

        <div
          className={clsx(
            'flex items-end gap-2 rounded-[10px] border bg-white/[0.04] p-2 transition-colors',
            busy ? 'border-accent/40' : 'border-white/10 focus-within:border-white/25',
          )}
        >
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            placeholder={busy ? 'Working…' : 'Ask for a change…'}
            disabled={busy || configured === false}
            className="max-h-32 min-h-[38px] flex-1 resize-none bg-transparent px-1 py-0.5 text-[12.5px] leading-relaxed text-paper/85 placeholder:text-paper/30 focus:outline-none disabled:opacity-60"
          />
          <button
            onClick={() => (busy ? stop() : void send(input))}
            disabled={!busy && (input.trim().length === 0 || configured === false)}
            aria-label={busy ? 'Stop' : 'Send'}
            className={clsx(
              'rounded-[7px] p-1.5 transition',
              busy
                ? 'bg-white/15 text-paper hover:bg-white/20'
                : 'bg-accent text-paper hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-paper/30',
            )}
          >
            {busy ? <Square className="size-3.5" /> : <ArrowUp className="size-3.5" />}
          </button>
        </div>
        <p className="mt-2 text-center text-[12px] text-paper/45">
          Enter to send · Shift+Enter for a new line · Undo applies to the whole turn
        </p>
      </div>
    </div>
  );
}
