'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  History,
  Loader2,
  Minus,
  Palette,
  Plus,
  Share2,
  Sparkles,
} from 'lucide-react';
import clsx from 'clsx';
import { Button, Spinner, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from '@/components/document/doc-pages';
import { ChatPanel } from '@/components/document/chat-panel';
import { HistoryDrawer } from '@/components/document/history-drawer';
import { ShareModal } from '@/components/document/share-modal';
import { api, ApiError, uploadImage } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { exportDocToPdf } from '@/lib/document/export';
import { useLiveProposal } from '@/lib/document/live';
import {
  PRESET_LABEL,
  createBlock,
  newId,
  type Block,
  type Doc,
  type ThemePreset,
} from '@/lib/document/schema';

type ProposalPayload = {
  proposal: {
    id: string;
    title: string;
    client: string;
    revision: number;
    doc: Doc;
  };
};

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

const ACCENTS = ['#B4432E', '#1F3A5F', '#2F6B57', '#6B4E8F', '#8A6A2F', '#17181B'];

export default function ProposalEditorPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { active } = useActiveWorkspace();
  const toast = useToast();
  const queryClient = useQueryClient();
  // Viewers can read and export, but the API refuses their writes: the canvas
  // must not offer editing they cannot save.
  const canEdit = Boolean(
    active && (active.role === 'owner' || active.role === 'admin' || active.role === 'editor'),
  );

  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [doc, setDoc] = useState<Doc | null>(null);
  const [revision, setRevision] = useState(1);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [dirty, setDirty] = useState(false);
  const [zoom, setZoom] = useState(0.9);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiPreview, setAiPreview] = useState<Doc | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const loadedFor = useRef<string | null>(null);
  /** True while this tab's own save is in flight, so its echo is not foreign. */
  const savingRef = useRef(false);

  const proposal = useQuery<ProposalPayload, ApiError>({
    queryKey: ['proposal', active?.id, id],
    queryFn: () => api(`/workspaces/${active!.id}/proposals/${id}`),
    enabled: Boolean(active?.id && id),
    retry: false,
  });

  // Fit the page to the canvas on first render so it never overflows sideways.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || fitted.current) return;
    const available = el.clientWidth - 56;
    const pageWidthPx = (210 / 25.4) * 96; // A4 at CSS 96dpi
    if (available > 240) {
      setZoom(Math.min(1, Math.max(0.45, Number((available / pageWidthPx).toFixed(2)))));
      fitted.current = true;
    }
  }, [doc]);

  useEffect(() => {
    const payload = proposal.data?.proposal;
    if (!payload || loadedFor.current === payload.id) return;
    loadedFor.current = payload.id;
    setTitle(payload.title);
    setClient(payload.client);
    setDoc(payload.doc);
    setRevision(payload.revision);
    setStatus('idle');
    setDirty(false);
  }, [proposal.data]);

  const save = useCallback(
    async (payload: { title: string; client: string; doc: Doc; revision: number }) => {
      savingRef.current = true;
      try {
        const res = await api<ProposalPayload>(`/workspaces/${active!.id}/proposals/${id}`, {
          method: 'PATCH',
          body: payload,
        });
        return res.proposal.revision;
      } finally {
        savingRef.current = false;
      }
    },
    [active, id],
  );

  /** Saves anything still dirty and resolves with the revision to build on. */
  const flushSave = useCallback(async (): Promise<number> => {
    if (!doc) throw new ApiError(0, 'INTERNAL', 'The document is not ready yet.');
    if (!dirty) return revision;
    setStatus('saving');
    try {
      const nextRevision = await save({ title, client, doc, revision });
      setRevision(nextRevision);
      setDirty(false);
      setStatus('saved');
      return nextRevision;
    } catch (err) {
      setStatus((err as ApiError).status === 409 ? 'conflict' : 'error');
      throw err;
    }
  }, [client, dirty, doc, revision, save, title]);

  // Debounced autosave. Depends on content only, so the revision update after a
  // save does not trigger another round trip.
  useEffect(() => {
    if (!canEdit || !dirty || !doc || status === 'conflict' || !active) return;
    const timer = window.setTimeout(async () => {
      setStatus('saving');
      try {
        const nextRevision = await save({ title, client, doc, revision });
        setRevision(nextRevision);
        setDirty(false);
        setStatus('saved');
      } catch (err) {
        setStatus((err as ApiError).status === 409 ? 'conflict' : 'error');
      }
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, doc, title, client]);

  const changeDoc = useCallback(
    (updater: (current: Doc) => Doc) => {
      if (!canEdit) return;
      setDoc((current) => (current ? updater(current) : current));
      setDirty(true);
    },
    [canEdit],
  );

  const patchBlock = useCallback(
    (blockId: string, patch: Record<string, unknown>) => {
      changeDoc((current) => ({
        ...current,
        blocks: current.blocks.map((block) =>
          block.id === blockId ? ({ ...block, ...patch } as Block) : block,
        ),
      }));
    },
    [changeDoc],
  );

  const actions: CanvasActions = useMemo(
    () => ({
      onInsertAfter: (afterId, type) => {
        changeDoc((current) => {
          const block = createBlock(type);
          if (!afterId) return { ...current, blocks: [...current.blocks, block] };
          const index = current.blocks.findIndex((b) => b.id === afterId);
          const blocks = [...current.blocks];
          blocks.splice(index + 1, 0, block);
          return { ...current, blocks };
        });
      },
      onMove: (blockId, direction) => {
        changeDoc((current) => {
          const index = current.blocks.findIndex((b) => b.id === blockId);
          const target = index + direction;
          if (index < 0 || target < 0 || target >= current.blocks.length) return current;
          const blocks = [...current.blocks];
          [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
          return { ...current, blocks };
        });
      },
      onDuplicate: (blockId) => {
        changeDoc((current) => {
          const index = current.blocks.findIndex((b) => b.id === blockId);
          if (index < 0) return current;
          const clone = { ...current.blocks[index], id: newId() } as Block;
          const blocks = [...current.blocks];
          blocks.splice(index + 1, 0, clone);
          return { ...current, blocks };
        });
      },
      onDelete: (blockId) => {
        changeDoc((current) => ({
          ...current,
          blocks: current.blocks.filter((b) => b.id !== blockId),
        }));
      },
    }),
    [changeDoc],
  );

  const handleUploadImage = useCallback(
    async (blockId: string, file: File) => {
      if (!active) return;
      try {
        const image = await uploadImage(active.id, file);
        changeDoc((current) => ({
          ...current,
          blocks: current.blocks.map((block) =>
            block.id === blockId && block.type === 'image'
              ? { ...block, url: image.url, alt: block.alt || file.name }
              : block,
          ),
        }));
        toast.push('Image uploaded.', 'success');
      } catch (err) {
        toast.push(err instanceof ApiError ? err.message : 'That image could not be uploaded.', 'error');
        throw err;
      }
    },
    [active, changeDoc, toast],
  );

  /**
   * Someone else saved this proposal. A clean tab adopts the newer document;
   * a tab with unsaved edits keeps them and raises the conflict banner instead
   * of losing work.
   */
  const handleForeignRevision = useCallback(
    async (event: { revision: number; actorId: string | null }) => {
      // Already reflected here, or the echo of our own in-flight save.
      if (event.revision <= revision || savingRef.current) return;
      if (dirty || aiBusy || aiPreview) {
        setStatus('conflict');
        return;
      }
      if (!active) return;
      try {
        const fresh = await api<ProposalPayload>(`/workspaces/${active.id}/proposals/${id}`);
        setTitle(fresh.proposal.title);
        setClient(fresh.proposal.client);
        setDoc(fresh.proposal.doc);
        setRevision(fresh.proposal.revision);
        loadedFor.current = fresh.proposal.id;
        setStatus('saved');
        toast.push('Picked up changes from another tab.', 'success');
      } catch {
        setStatus('conflict');
      }
    },
    [active, aiBusy, aiPreview, dirty, id, revision, toast],
  );

  const live = useLiveProposal({
    workspaceId: active?.id,
    proposalId: id,
    enabled: Boolean(active?.id && id && doc),
    revision,
    onRevision: handleForeignRevision,
  });

  /** A restored version replaces the canvas and clears the dirty flag. */
  const handleRestored = useCallback((restored: Doc, nextRevision: number) => {
    setDoc(restored);
    setRevision(nextRevision);
    setDirty(false);
    setStatus('saved');
  }, []);

  async function handleExport() {
    if (!doc) return;
    setExporting(true);
    try {
      // Flush pending edits first: window.print() blocks the main thread, so a
      // debounced save scheduled after it would never run.
      if (dirty) {
        try {
          await flushSave();
        } catch (err) {
          setStatus('error');
          toast.push(
            err instanceof ApiError ? err.message : 'Could not save before exporting.',
            'error',
          );
          return;
        }
      }

      api(`/workspaces/${active!.id}/proposals/${id}/exported`, { method: 'POST' }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });

      const result = await exportDocToPdf({ title: title || 'Proposal' });
      if (!result.ok) {
        toast.push(result.reason, 'error');
        return;
      }
      toast.push('Print dialog opened — choose "Save as PDF".', 'success');
    } finally {
      setExporting(false);
    }
  }

  if (!active) {
    return <p className="py-20 text-center text-[13px] text-mute">Select a workspace first.</p>;
  }

  if (proposal.isPending) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner className="text-mute" />
      </div>
    );
  }

  if (proposal.error || !doc) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <p className="font-display text-[24px] text-ink">That proposal is not here.</p>
        <p className="mt-2 text-[13px] text-mute">
          It may belong to another workspace, or it was archived.
        </p>
        <Link
          href="/dashboard/proposals"
          className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Back to proposals
        </Link>
      </div>
    );
  }

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-56px)] flex-col overflow-hidden md:-mx-7 md:-my-8">
      {/* Editor top bar */}
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-paper px-4">
        <Link
          href="/dashboard/proposals"
          className="rounded-md p-1.5 text-mute transition hover:bg-ink/5 hover:text-ink"
          aria-label="Back to proposals"
        >
          <ArrowLeft className="size-4" />
        </Link>

        <div className="min-w-0 flex-1">
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            aria-label="Proposal title"
            readOnly={!canEdit}
            className="w-full max-w-[420px] truncate rounded-[6px] border border-transparent bg-transparent px-1.5 py-1 text-[14px] font-medium text-ink outline-none transition hover:border-line focus:border-accent/50 focus:bg-white"
          />
        </div>

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            className="lg:hidden"
            onClick={() => setChatOpen(true)}
            icon={<Sparkles className="size-3.5" />}
          >
            Assistant
          </Button>
        ) : null}

        {canEdit ? (
          <SaveIndicator status={status} dirty={dirty} />
        ) : (
          <span className="hidden text-[11.5px] text-mute sm:block">Read only</span>
        )}

        <div className="hidden items-center gap-1 rounded-[8px] border border-line px-1 py-0.5 xl:flex">
          <button
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
            className="rounded p-1 text-mute hover:bg-ink/5 hover:text-ink"
            aria-label="Zoom out"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="w-9 text-center text-[11px] tabular-nums text-mute">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            className="rounded p-1 text-mute hover:bg-ink/5 hover:text-ink"
            aria-label="Zoom in"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className={clsx('relative', !canEdit && 'hidden')}>
          <Button size="sm" variant="secondary" onClick={() => setThemeOpen((v) => !v)}>
            <Palette className="size-3.5" />
            Theme
            <ChevronDown className="size-3" />
          </Button>
          {themeOpen ? (
            <ThemePanel
              doc={doc}
              workspaceId={active.id}
              onChange={(patchTheme) =>
                changeDoc((current) => ({ ...current, theme: { ...current.theme, ...patchTheme } }))
              }
              onLogo={(url) =>
                changeDoc((current) => ({
                  ...current,
                  blocks: current.blocks.map((block, index) =>
                    index === 0 && block.type === 'cover' ? { ...block, logo: url || undefined } : block,
                  ),
                }))
              }
              onClose={() => setThemeOpen(false)}
            />
          ) : null}
        </div>

        {live.viewers.length > 0 ? (
          <div
            className="hidden items-center -space-x-1.5 sm:flex"
            title={`Also here: ${live.viewers.map((viewer) => viewer.name).join(', ')}`}
          >
            {live.viewers.slice(0, 3).map((viewer) => (
              <span
                key={viewer.id}
                className="grid size-6 place-items-center rounded-full border-2 border-paper text-[9.5px] font-semibold text-paper"
                style={{ background: viewer.color }}
              >
                {viewer.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
            {live.viewers.length > 3 ? (
              <span className="grid size-6 place-items-center rounded-full border-2 border-paper bg-mute text-[9.5px] font-semibold text-paper">
                +{live.viewers.length - 3}
              </span>
            ) : null}
          </div>
        ) : null}

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setHistoryOpen(true)}
          icon={<History className="size-3.5" />}
        >
          <span className="hidden lg:inline">History</span>
        </Button>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setShareOpen(true)}
          icon={<Share2 className="size-3.5" />}
        >
          <span className="hidden lg:inline">Share</span>
        </Button>

        <Button size="sm" loading={exporting} onClick={handleExport} icon={<Download className="size-3.5" />}>
          Export PDF
        </Button>
      </div>

      {status === 'conflict' ? (
        <div className="flex items-center gap-3 border-b border-[#e3bdb4] bg-[#fbeeea] px-4 py-2 text-[12.5px] text-[#8f3220]">
          <AlertTriangle className="size-4" />
          <span className="flex-1">
            This proposal changed somewhere else. Reload to get the newest version — your unsaved edits here
            would be lost.
          </span>
          <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
            Reload
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (!active) return;
              try {
                const fresh = await api<ProposalPayload>(`/workspaces/${active.id}/proposals/${id}`);
                setRevision(fresh.proposal.revision);
                setStatus('idle');
                toast.push('Your edits will save on top of the newer revision.', 'success');
              } catch {
                toast.push('Could not reach the server. Try again in a moment.', 'error');
              }
            }}
          >
            Keep mine
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* AI rail — a drawer under lg, a column above it. */}
        {canEdit && chatOpen ? (
          <div
            className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-[1px] lg:hidden"
            onClick={() => setChatOpen(false)}
            aria-hidden
          />
        ) : null}
        <aside
          className={clsx(
            'shrink-0 flex-col border-r border-line',
            'fixed inset-y-0 left-0 z-40 w-[min(92vw,380px)] shadow-paper lg:static lg:z-auto lg:w-[356px] lg:shadow-none',
            canEdit ? (chatOpen ? 'flex' : 'hidden lg:flex') : 'hidden',
          )}
        >
          <ChatPanel
            workspaceId={active.id}
            proposalId={id}
            onBusyChange={setAiBusy}
            onPreview={setAiPreview}
            onApply={(next, nextRevision) => {
              setDoc(next);
              setRevision(nextRevision);
              setDirty(false);
              setStatus('saved');
              setAiPreview(null);
            }}
            prepare={flushSave}
            onClose={() => setChatOpen(false)}
          />
        </aside>

        {/* Canvas */}
        <div ref={canvasRef} className="relative min-w-0 flex-1 overflow-auto texture-desk">
          {aiPreview ? (
            <div className="sticky top-0 z-20 flex items-center justify-center gap-2 border-b border-accent/25 bg-[#fbeee9]/95 px-3 py-1.5 text-[11.5px] text-[#8f3220] backdrop-blur">
              <Sparkles className="size-3" />
              Assistant preview — the turn saves only when it finishes
            </div>
          ) : null}
          <div className="mx-auto w-fit px-6 py-10">
            <DocPages
              doc={aiPreview ?? doc}
              editing={canEdit && !aiBusy && !aiPreview}
              zoom={zoom}
              onPatch={patchBlock}
              onUploadImage={handleUploadImage}
              actions={actions}
            />
            <p className="mt-6 text-center text-[11px] text-mute">
              {doc.blocks.length} block{doc.blocks.length === 1 ? '' : 's'} · A4 · export uses these exact pages
            </p>
          </div>
        </div>
      </div>

      <HistoryDrawer
        workspaceId={active.id}
        proposalId={id}
        open={historyOpen}
        canEdit={canEdit}
        onClose={() => setHistoryOpen(false)}
        onRestored={handleRestored}
      />

      <ShareModal
        workspaceId={active.id}
        proposalId={id}
        canEdit={canEdit}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}

function SaveIndicator({ status, dirty }: { status: SaveStatus; dirty: boolean }) {
  if (status === 'saving') {
    return (
      <span className="hidden items-center gap-1.5 text-[11.5px] text-mute sm:flex">
        <Loader2 className="size-3 animate-spin" /> Saving
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="hidden items-center gap-1.5 text-[11.5px] text-[#9c3724] sm:flex">
        <AlertTriangle className="size-3" /> Not saved
      </span>
    );
  }
  if (dirty) {
    return <span className="hidden text-[11.5px] text-mute sm:block">Unsaved changes</span>;
  }
  if (status === 'saved') {
    return (
      <span className="hidden items-center gap-1.5 text-[11.5px] text-sage sm:flex">
        <Check className="size-3" /> Saved
      </span>
    );
  }
  return <span className="hidden text-[11.5px] text-mute sm:block">Draft</span>;
}

function ThemePanel({
  doc,
  workspaceId,
  onChange,
  onLogo,
  onClose,
}: {
  doc: Doc;
  workspaceId: string;
  onChange: (patch: Partial<Doc['theme']>) => void;
  onLogo: (url: string) => void;
  onClose: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState('');
  const coverLogo = doc.blocks.find((block) => block.type === 'cover')?.logo;

  async function handleLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLogoError('');
    setLogoBusy(true);
    try {
      const image = await uploadImage(workspaceId, file);
      onLogo(image.url);
    } catch (err) {
      setLogoError(err instanceof ApiError ? err.message : 'That image could not be uploaded.');
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden />
      <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-[264px] rounded-[12px] border border-line bg-paper p-3 shadow-lift">
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Type preset</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {(Object.keys(PRESET_LABEL) as ThemePreset[]).map((preset) => (
            <button
              key={preset}
              onClick={() => onChange({ preset })}
              className={clsx(
                'rounded-[7px] border px-1.5 py-2 text-[10.5px] font-medium transition',
                doc.theme.preset === preset
                  ? 'border-accent bg-accent/10 text-ink'
                  : 'border-line text-mute hover:border-mute/50',
              )}
            >
              {PRESET_LABEL[preset].split(' ')[0]}
            </button>
          ))}
        </div>

        <p className="mt-3.5 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">Accent</p>
        <div className="mt-2 flex gap-1.5">
          {ACCENTS.map((color) => (
            <button
              key={color}
              onClick={() => onChange({ accent: color })}
              aria-label={`Accent ${color}`}
              className="size-6 rounded-full transition hover:scale-110"
              style={{
                background: color,
                boxShadow: doc.theme.accent === color ? '0 0 0 2px #FBF9F5, 0 0 0 3.5px #17181B' : 'none',
              }}
            />
          ))}
        </div>

        <label className="mt-3.5 flex items-center justify-between text-[12px] text-ink">
          Page numbers
          <input
            type="checkbox"
            checked={doc.theme.pageNumbers}
            onChange={(e) => onChange({ pageNumbers: e.target.checked })}
            className="size-3.5 accent-[#B4432E]"
          />
        </label>

        <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
          Footer label · date header
        </p>
        <input
          value={doc.theme.footerLabel}
          onChange={(e) => onChange({ footerLabel: e.target.value })}
          placeholder="Studio Marrow · Confidential"
          className="mt-1.5 w-full rounded-[7px] border border-line bg-white/70 px-2 py-1.5 text-[11.5px] focus:border-accent/60 focus:outline-none"
        />

        <p className="mt-3.5 text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
          Logo · studio URL
        </p>
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-line bg-white/70">
            {coverLogo ? (
              <img src={coverLogo} alt="Document logo" className="max-h-7 max-w-12 object-contain" />
            ) : (
              <span className="text-[9.5px] text-mute">None</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={logoBusy}
            className="rounded-[7px] border border-line px-2 py-1.5 text-[10.5px] font-medium text-ink transition hover:border-mute/50 disabled:opacity-60"
          >
            {logoBusy ? 'Uploading…' : 'Upload'}
          </button>
          {coverLogo ? (
            <button
              type="button"
              onClick={() => onLogo('')}
              className="rounded-[7px] px-1.5 py-1.5 text-[10.5px] text-mute transition hover:text-ink"
            >
              Clear
            </button>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleLogoFile}
            className="hidden"
          />
        </div>
        {logoError ? <p className="mt-1 text-[10.5px] text-[#9c3724]">{logoError}</p> : null}
        <input
          value={doc.theme.siteUrl ?? ''}
          onChange={(e) => onChange({ siteUrl: e.target.value })}
          placeholder="www.yourstudio.com"
          className="mt-1.5 w-full rounded-[7px] border border-line bg-white/70 px-2 py-1.5 text-[11.5px] focus:border-accent/60 focus:outline-none"
        />
      </div>
    </>
  );
}

