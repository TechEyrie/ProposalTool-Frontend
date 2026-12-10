'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  Download,
  Eye,
  HelpCircle,
  History,
  Layers,
  ListChecks,
  Maximize,
  Loader2,
  Minus,
  Palette,
  PanelLeft,
  Plus,
  Redo2,
  Search,
  Share2,
  SlidersHorizontal,
  MessageSquare,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { Button, Field, Input, Modal, Spinner, relativeTime, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from '@/components/document/doc-pages';
import { FormatToolbar } from '@/components/document/format-toolbar';
import { SelectionBubble } from '@/components/document/selection-bubble';
import { LayersPanel } from '@/components/document/layers-panel';
import { CommentsPanel } from '@/components/document/comments-panel';
import { Minimap } from '@/components/document/minimap';
import { IntakeUpdateModal } from '@/components/document/intake-wizard';
import { Inspector } from '@/components/document/inspector';
import { FindReplace } from '@/components/document/find-replace';
import { ImageLibrary } from '@/components/document/image-library';
import { PageRail } from '@/components/document/page-rail';
import { DesignPanel } from '@/components/document/design-panel';
import { useWorkspaceFonts } from '@/lib/use-workspace-fonts';
import type { Intake } from '@/lib/document/intake';
import { ChatPanel } from '@/components/document/chat-panel';
import { HistoryDrawer } from '@/components/document/history-drawer';
import { ShareModal } from '@/components/document/share-modal';
import { api, ApiError, uploadImage } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { exportDocToPdf } from '@/lib/document/export';
import { useLiveProposal } from '@/lib/document/live';
import { useDocHistory } from '@/lib/document/history';
import type { PageRecord } from '@/lib/document/paginate';
import type { EditorSelection } from '@/lib/document/chat';
import { migrateDoc } from '@/lib/document/migrate';
import { seedCanvasFrames, stackFrames } from '@/lib/document/frame';
import { duplicateBlocks } from '@/lib/document/clipboard';
import { insertSectionBlocks, sectionBlocks } from '@/lib/document/section';
import {
  addThread,
  removeThread,
  replyToThread,
  setThreadResolved,
} from '@/lib/document/comments';
import { createBlock, newId, type Block, type BlockFrame, type BlockStyle, type Doc } from '@/lib/document/schema';

type ClientReview = {
  outcome: 'approved' | 'changes_requested';
  reviewedAt: string;
  feedback: string;
  name: string;
};

type ProposalPayload = {
  proposal: {
    id: string;
    title: string;
    client: string;
    revision: number;
    doc: Doc;
    intake?: Intake | null;
    review?: ClientReview | null;
    outcome?: 'won' | 'lost' | null;
  };
};

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

export default function ProposalEditorPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { active, me } = useActiveWorkspace();
  const authorName = me?.name || me?.email || 'You';
  const { fonts: workspaceFonts } = useWorkspaceFonts(active?.id);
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
  const [intake, setIntake] = useState<Intake | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'layout' | 'layers' | 'comments' | 'design'>('layout');
  const [reviewMode, setReviewMode] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [commentAnchor, setCommentAnchor] = useState<{
    page: number;
    x: number;
    y: number;
    blockId?: string;
  } | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTarget, setLibraryTarget] = useState<string | null>(null);
  const [railPages, setRailPages] = useState<PageRecord[]>([]);
  const pageCount = Math.max(railPages.length, 1);
  const [activePage, setActivePage] = useState(0);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [dirty, setDirty] = useState(false);
  const [zoom, setZoom] = useState(0.9);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  const [designFocus, setDesignFocus] = useState<'header' | 'footer' | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPages, setExportPages] = useState(0);
  const [reviewDismissed, setReviewDismissed] = useState(false);
  const [aiPreview, setAiPreview] = useState<Doc | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const aiBusyRef = useRef(false);
  const history = useDocHistory();
  const docRef = useRef<Doc | null>(null);
  const loadedFor = useRef<string | null>(null);
  /** True while this tab's own save is in flight, so its echo is not foreign. */
  const savingRef = useRef(false);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  useEffect(() => {
    aiBusyRef.current = aiBusy;
  }, [aiBusy]);

  // The formatting strip edits whichever block owns the caret. The assistant
  // also needs the exact words, so the same listener records them as offsets:
  // a Range detaches when an editable commits, offsets survive it.
  useEffect(() => {
    const resolve = (node: Node | null) => {
      const element = node
        ? node.nodeType === Node.ELEMENT_NODE
          ? (node as HTMLElement)
          : node.parentElement
        : null;
      const id = element?.closest('[data-mid]')?.getAttribute('data-mid') ?? null;
      if (id) setActiveBlockId(id);
      return element;
    };
    const onFocus = (event: FocusEvent) => resolve(event.target as Node | null);
    const onSelection = () => {
      const current = window.getSelection();
      if (!current || current.rangeCount === 0) return;
      // While a turn is running — or while the author is typing in the
      // composer — the selection is being restored by us, not made by them.
      if (aiBusyRef.current) return;
      if (document.activeElement?.closest('input, textarea, select')) return;

      const element = resolve(current.anchorNode);
      const range = current.getRangeAt(0);
      if (range.collapsed) return;

      const host = element?.closest<HTMLElement>('[contenteditable="true"]');
      const blockId = element?.closest('[data-mid]')?.getAttribute('data-mid') ?? null;
      if (!host || !blockId) return;

      const before = document.createRange();
      before.selectNodeContents(host);
      try {
        before.setEnd(range.startContainer, range.startOffset);
      } catch {
        return;
      }
      const text = range.toString();
      if (!text.trim()) return;
      const start = before.toString().length;
      setSelection({ blockId, start, end: start + text.length, text });
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('selectionchange', onSelection);
    return () => {
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('selectionchange', onSelection);
    };
  }, []);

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
    setDoc(migrateDoc(payload.doc));
    setRevision(payload.revision);
    setIntake((payload.intake as Intake | null) ?? null);
    setStatus('idle');
    setDirty(false);
    history.reset();
  }, [history, proposal.data]);

  const save = useCallback(
    async (payload: {
      title: string;
      client: string;
      doc: Doc;
      revision: number;
      intake: Intake | null;
    }) => {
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
      const nextRevision = await save({ title, client, doc, revision, intake });
      setRevision(nextRevision);
      setDirty(false);
      setStatus('saved');
      return nextRevision;
    } catch (err) {
      setStatus((err as ApiError).status === 409 ? 'conflict' : 'error');
      throw err;
    }
  }, [client, dirty, doc, intake, revision, save, title]);

  // Debounced autosave. Depends on content only, so the revision update after a
  // save does not trigger another round trip.
  useEffect(() => {
    if (!canEdit || !dirty || !doc || status === 'conflict' || !active) return;
    const timer = window.setTimeout(async () => {
      setStatus('saving');
      try {
        const nextRevision = await save({ title, client, doc, revision, intake });
        setRevision(nextRevision);
        setDirty(false);
        setStatus('saved');
      } catch (err) {
        setStatus((err as ApiError).status === 409 ? 'conflict' : 'error');
      }
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, doc, title, client, intake]);

  const scrollToPage = useCallback((index: number) => {
    const page = canvasRef.current?.querySelector<HTMLElement>(`[data-page-index="${index}"]`);
    page?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const goToBlock = useCallback((blockId: string) => {
    const el = canvasRef.current?.querySelector<HTMLElement>(
      `[data-page-index] [data-mid="${blockId}"]`,
    );
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  useEffect(() => {
    const host = canvasRef.current;
    if (!host) return;
    const onScroll = () => {
      const top = host.getBoundingClientRect().top;
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const el of Array.from(host.querySelectorAll<HTMLElement>('[data-page-index]'))) {
        const distance = Math.abs(el.getBoundingClientRect().top - top - 8);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = Number(el.dataset.pageIndex ?? 0);
        }
      }
      setActivePage(best);
    };
    host.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => host.removeEventListener('scroll', onScroll);
  }, [pageCount]);

  const handlePagesChange = useCallback((next: PageRecord[]) => {
    setRailPages(next);
  }, []);

  const changeDoc = useCallback(
    (updater: (current: Doc) => Doc) => {
      if (!canEdit) return;
      const current = docRef.current;
      if (current) history.record(current);
      setDoc((value) => (value ? updater(value) : value));
      setDirty(true);
    },
    [canEdit, history],
  );

  const applyFind = useCallback(
    (next: Doc, count: number) => {
      changeDoc(() => next);
      toast.push(`${count} ${count === 1 ? 'replacement' : 'replacements'} made.`, 'success');
    },
    [changeDoc, toast],
  );

  const undo = useCallback(() => {
    const current = docRef.current;
    if (!current) return;
    const previous = history.undo(current);
    if (!previous) return;
    setDoc(previous);
    setDirty(true);
  }, [history]);

  const redo = useCallback(() => {
    const current = docRef.current;
    if (!current) return;
    const next = history.redo(current);
    if (!next) return;
    setDoc(next);
    setDirty(true);
  }, [history]);

  useEffect(() => {
    if (!canEdit) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      // Inside a field the browser's own undo knows better than we do.
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit, redo, undo]);

  const activeBlock = useMemo(
    () => doc?.blocks.find((block) => block.id === activeBlockId) ?? null,
    [activeBlockId, doc],
  );


  const patchBlock = useCallback(
    (blockId: string, patch: Record<string, unknown>) => {
      changeDoc((current) => {
        const target = current.blocks.find((block) => block.id === blockId);
        const blocks = current.blocks.map((block) =>
          block.id === blockId ? ({ ...block, ...patch } as Block) : block,
        );
        // Opening a canvas page gives its section real frames, so its blocks
        // do not all pile up at the sheet's origin.
        const next =
          target?.type === 'pagebreak' && patch.layout === 'free'
            ? seedCanvasFrames(blocks, blockId)
            : blocks;
        return { ...current, blocks: next };
      });
    },
    [changeDoc],
  );

  /** Re-layers a canvas block by renumbering every frame, one undo step. */
  const stackBlock = useCallback(
    (blockId: string, mode: 'front' | 'back') => {
      changeDoc((current) => {
        const entries = current.blocks
          .filter((block) => block.frame)
          .map((block) => ({ id: block.id, frame: block.frame }));
        const updates = stackFrames(entries, blockId, mode);
        if (!updates) return current;
        const next = new Map(updates.map((entry) => [entry.id, entry.frame]));
        return {
          ...current,
          blocks: current.blocks.map((block) => {
            const frame = next.get(block.id);
            return frame ? { ...block, frame } : block;
          }),
        };
      });
    },
    [changeDoc],
  );

  /** Align, distribute and nudge land in one undo step. */
  const patchFrames = useCallback(
    (updates: { id: string; frame: BlockFrame }[]) => {
      changeDoc((current) => ({
        ...current,
        blocks: current.blocks.map((block) => {
          const update = updates.find((entry) => entry.id === block.id);
          return update ? { ...block, frame: update.frame } : block;
        }),
      }));
    },
    [changeDoc],
  );

  const insertBlocks = useCallback(
    (breakId: string | null, blocks: Block[], afterId?: string | null) => {
      changeDoc((current) => ({
        ...current,
        blocks: insertSectionBlocks(current.blocks, breakId, blocks, afterId),
      }));
    },
    [changeDoc],
  );

  const insertImageAt = useCallback(
    async (input: {
      breakId: string | null;
      frame: BlockFrame;
      file: File;
      afterId?: string | null;
      free: boolean;
    }) => {
      if (!active) return;
      try {
        const image = await uploadImage(active.id, input.file);
        const block: Block = {
          ...createBlock('image'),
          frame: input.frame,
          url: image.url,
          alt: input.file.name,
        } as Block;
        insertBlocks(input.breakId, [block], input.afterId ?? null);
      } catch (err) {
        toast.push(
          err instanceof ApiError ? err.message : 'That image could not be uploaded.',
          'error',
        );
      }
    },
    [active, insertBlocks, toast],
  );

  const duplicatePage = useCallback(
    (pageIndex: number) => {
      const page = railPages[pageIndex];
      if (!page) return;
      changeDoc((current) => {
        const source = sectionBlocks(current.blocks, page.breakId ?? null);
        const clones = duplicateBlocks(source);
        const brk = {
          ...createBlock('pagebreak'),
          tone: page.tone === 'cover' ? 'dark' : page.tone,
          layout: page.render === 'free' ? 'free' : 'flow',
        } as Block;
        return { ...current, blocks: [...current.blocks, brk, ...clones] };
      });
    },
    [changeDoc, railPages],
  );

  const actions: CanvasActions = useMemo(
    () => ({
      onPatchFrames: patchFrames,
      onInsertBlocks: (breakId, blocks) => insertBlocks(breakId, blocks),
      onInsertImageAt: (input) => void insertImageAt(input),
      onAddCommentAt: (pageIndex, point, blockId) => {
        setCommentAnchor({ page: pageIndex, ...point, blockId });
        setRightTab('comments');
        setInspectorOpen(true);
      },
      onDuplicatePage: duplicatePage,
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
      onInsertAt: (afterId, type, frame) => {
        changeDoc((current) => {
          const block = { ...createBlock(type), frame } as Block;
          if (!afterId) return { ...current, blocks: [...current.blocks, block] };
          const index = current.blocks.findIndex((b) => b.id === afterId);
          const blocks = [...current.blocks];
          blocks.splice(index + 1, 0, block);
          return { ...current, blocks };
        });
      },
      onDeleteMany: (blockIds) => {
        changeDoc((current) => ({
          ...current,
          blocks: current.blocks.filter((block) => !blockIds.includes(block.id)),
        }));
      },
      onAddPage: () => {
        changeDoc((current) => ({
          ...current,
          // A flow page only exists once it has content, so the break and its
          // first block are added together in one undo step.
          blocks: [...current.blocks, createBlock('pagebreak'), createBlock('paragraph')],
        }));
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
      onReorder: (blockId, beforeId) => {
        changeDoc((current) => {
          const dragged = current.blocks.find((block) => block.id === blockId);
          if (!dragged) return current;
          const rest = current.blocks.filter((block) => block.id !== blockId);
          const at = beforeId ? rest.findIndex((block) => block.id === beforeId) : rest.length;
          if (at < 0) return current;
          const blocks = [...rest];
          blocks.splice(at, 0, dragged);
          return { ...current, blocks };
        });
      },
    }),
    [changeDoc, insertBlocks, insertImageAt, duplicatePage, patchFrames],
  );

  const applyBlockStyle = useCallback(
    (patch: BlockStyle) => {
      if (!activeBlock) return;
      const next: Record<string, unknown> = { ...(activeBlock.style ?? {}) };
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) delete next[key];
        else next[key] = value;
      }
      patchBlock(activeBlock.id, {
        style: Object.keys(next).length > 0 ? next : undefined,
      });
    },
    [activeBlock, patchBlock],
  );

  // Editor shortcuts. Anything typed into a field keeps the browser's own
  // behaviour, so the page never eats a keystroke meant for a caret.
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

      if (event.altKey && activeBlockId && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        actions.onMove(activeBlockId, event.key === 'ArrowUp' ? -1 : 1);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFindOpen(true);
        return;
      }
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && activeBlockId) {
        event.preventDefault();
        actions.onDuplicate(activeBlockId);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault();
        setZoom((current) => {
          if (event.key === '0') return 0.9;
          const step = event.key === '-' ? -0.1 : 0.1;
          return Math.min(1.4, Math.max(0.45, Number((current + step).toFixed(2))));
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, activeBlockId, canEdit]);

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
        setDoc(migrateDoc(fresh.proposal.doc));
        setRevision(fresh.proposal.revision);
        setIntake((fresh.proposal.intake as Intake | null) ?? null);
        loadedFor.current = fresh.proposal.id;
        history.reset();
        setStatus('saved');
        toast.push('Picked up changes from another tab.', 'success');
      } catch {
        setStatus('conflict');
      }
    },
    [active, aiBusy, aiPreview, dirty, history, id, revision, toast],
  );

  const live = useLiveProposal({
    workspaceId: active?.id,
    proposalId: id,
    enabled: Boolean(active?.id && id && doc),
    revision,
    onRevision: handleForeignRevision,
  });

  /** The form's answers were re-applied: the rebuilt document replaces the canvas. */
  const handleApplyIntake = useCallback(
    (nextDoc: Doc, next: Intake) => {
      setDoc(migrateDoc(nextDoc));
      setIntake(next);
      setDirty(true);
      history.reset();
      toast.push('Document rebuilt from the form — save to keep it.', 'success');
    },
    [history, toast],
  );

  /** A restored version replaces the canvas and clears the dirty flag. */
  const handleRestored = useCallback(
    (restored: Doc, nextRevision: number) => {
      setDoc(migrateDoc(restored));
      setRevision(nextRevision);
      setDirty(false);
      setStatus('saved');
      history.reset();
    },
    [history],
  );

  async function saveAsTemplate() {
    if (!doc || !active) return;
    setSavingTemplate(true);
    try {
      await flushSave();
      await api(`/workspaces/${active.id}/doc-templates`, {
        method: 'POST',
        body: {
          name: templateName.trim() || title || 'Untitled template',
          category: 'Your templates',
          doc,
          sourceProposalId: id,
        },
      });
      toast.push('Saved to your templates.', 'success');
      setTemplateOpen(false);
      setTemplateName('');
    } catch (err) {
      toast.push((err as ApiError).message, 'error');
    } finally {
      setSavingTemplate(false);
    }
  }

  const review = proposal.data?.proposal.review ?? null;
  const outcome = proposal.data?.proposal.outcome ?? null;
  useEffect(() => {
    setReviewDismissed(false);
  }, [review?.reviewedAt]);

  // The studio closes the deal after the client answers. It is a separate fact
  // from the verdict: a client can approve and the work still never happen.
  const setOutcome = useMutation({
    mutationFn: (next: 'won' | 'lost' | null) =>
      api(`/workspaces/${active!.id}/proposals/${id}/outcome`, {
        method: 'PATCH',
        body: { outcome: next },
      }),
    onSuccess: async (_data, next) => {
      await queryClient.invalidateQueries({ queryKey: ['proposal', active?.id, id] });
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      await queryClient.invalidateQueries({ queryKey: ['stats', active?.id] });
      toast.push(
        next === 'won' ? 'Marked as won.' : next === 'lost' ? 'Marked as lost.' : 'Deal result cleared.',
        'success',
      );
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  // The tab is how people tell two open proposals apart.
  useEffect(() => {
    if (!doc) return;
    document.title = `${title.trim() || 'Untitled proposal'} — Proposal Studio`;
  }, [doc, title]);

  /**
   * Printing is irreversible from the page's point of view, and the browser
   * keeps its own scale and background settings. Count what will print first
   * so the studio can fix those settings before the dialog opens.
   */
  function openExport() {
    setExportPages(
      document.querySelectorAll('.doc-page[data-doc-page]:not([data-export-skip])').length,
    );
    setExportOpen(true);
  }

  async function handleExport() {
    if (!doc) return;
    setExportOpen(false);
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
      {/* Editor top bar: the title and its save state, then a strip of tools. */}
      <div className="shrink-0 border-b border-line bg-paper">
        <div className="flex h-14 items-center gap-2 px-4">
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
          <div className="px-1.5">
            {canEdit ? (
              <SaveIndicator status={status} dirty={dirty} />
            ) : (
              <span className="text-[12px] text-mute">Read only</span>
            )}
          </div>
        </div>

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            className="lg:hidden"
            onClick={() => setChatOpen(true)}
            icon={<Sparkles className="size-3.5" />}
            aria-label="Assistant"
          >
            <span className="hidden sm:inline">Assistant</span>
          </Button>
        ) : null}

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setShareOpen(true)}
          icon={<Share2 className="size-3.5" />}
          aria-label="Share this proposal"
        >
          <span className="hidden lg:inline">Share</span>
        </Button>

        <Button size="sm" loading={exporting} onClick={openExport} icon={<Download className="size-3.5" />}>
          Export PDF
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => setHelpOpen(true)}
          icon={<HelpCircle className="size-3.5" />}
          aria-label="How this works"
          title="How this works"
        >
          <span className="hidden lg:inline">Help</span>
        </Button>
        </div>

        <div className="flex h-11 items-center gap-2 overflow-x-auto border-t border-line/70 px-4 [scrollbar-width:none] [&>*]:shrink-0">

        {canEdit ? (
          <div className="hidden items-center gap-1 rounded-[8px] border border-line px-1 py-0.5 md:flex">
            <button
              onClick={undo}
              disabled={!history.canUndo}
              className="rounded p-1 text-mute transition hover:bg-ink/5 hover:text-ink disabled:opacity-30"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="size-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={!history.canRedo}
              className="rounded p-1 text-mute transition hover:bg-ink/5 hover:text-ink disabled:opacity-30"
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="size-3.5" />
            </button>
          </div>
        ) : null}

        <div className="hidden items-center gap-1 rounded-[8px] border border-line px-1 py-0.5 xl:flex">
          <button
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
            className="rounded p-1 text-mute hover:bg-ink/5 hover:text-ink"
            aria-label="Zoom out"
          >
            <Minus className="size-3.5" />
          </button>
          <select
            aria-label="Zoom level"
            value={[0.5, 0.75, 1, 1.25, 1.5].includes(zoom) ? String(zoom) : ''}
            onChange={(event) => {
              if (event.target.value) setZoom(Number(event.target.value));
            }}
            className="w-14 rounded border-0 bg-transparent text-center text-[12px] tabular-nums text-ink outline-none"
          >
            <option value="">{Math.round(zoom * 100)}%</option>
            {[0.5, 0.75, 1, 1.25, 1.5].map((value) => (
              <option key={value} value={value}>
                {Math.round(value * 100)}%
              </option>
            ))}
          </select>
          <button
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            className="rounded p-1 text-mute hover:bg-ink/5 hover:text-ink"
            aria-label="Zoom in"
          >
            <Plus className="size-3.5" />
          </button>
          <button
            onClick={() => {
              const container = canvasRef.current;
              if (!container) return;
              const available = container.clientWidth - 88;
              const pageWidth = (210 * 96) / 25.4;
              setZoom(Math.min(1.5, Math.max(0.4, Number((available / pageWidth).toFixed(2)))));
            }}
            className="rounded p-1 text-mute hover:bg-ink/5 hover:text-ink"
            aria-label="Fit width"
            title="Fit the page width"
          >
            <Maximize className="size-3.5" />
          </button>
        </div>

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setInspectorOpen((value) => !value);
              setRightTab('layout');
            }}
            icon={<SlidersHorizontal className="size-3.5" />}
            aria-pressed={inspectorOpen}
            title="Position, size and space of the selected block"
          >
            <span className="hidden xl:inline">Layout</span>
          </Button>
        ) : null}

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setRightTab('layers');
              setInspectorOpen(true);
            }}
            icon={<Layers className="size-3.5" />}
            aria-pressed={rightTab === 'layers' && inspectorOpen}
          >
            <span className="hidden xl:inline">Layers</span>
          </Button>
        ) : null}

        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setRightTab('comments');
            setInspectorOpen(true);
          }}
          icon={<MessageSquare className="size-3.5" />}
          aria-pressed={rightTab === 'comments' && inspectorOpen}
        >
          <span className="hidden xl:inline">Comments</span>
        </Button>

        <Button
          size="sm"
          variant="secondary"
          icon={<Eye className="size-3.5" />}
          onClick={() => setReviewMode((value) => !value)}
          aria-pressed={reviewMode}
          title="Review mode hides editing chrome and keeps pins"
        >
          <span className="hidden xl:inline">{reviewMode ? 'Editing' : 'Review'}</span>
        </Button>

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => duplicatePage(activePage)}
            icon={<Plus className="size-3.5" />}
            title="Duplicate the current page"
          >
            <span className="hidden whitespace-nowrap xl:inline">Duplicate page</span>
          </Button>
        ) : null}

        {canEdit && intake ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setIntakeOpen(true)}
            icon={<ListChecks className="size-3.5" />}
          >
            <span className="hidden xl:inline">Form</span>
          </Button>
        ) : null}

        {canEdit ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setRightTab('design');
                setInspectorOpen(true);
              }}
              icon={<Palette className="size-3.5" />}
              aria-pressed={rightTab === 'design' && inspectorOpen}
              title="Theme, logo, header, footer, page numbers, margins and fonts"
            >
              <span className="hidden xl:inline">Design</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDesignFocus('header');
                setRightTab('design');
                setInspectorOpen(true);
              }}
              title="Edit the header and footer of every page"
            >
              Header &amp; footer
            </Button>
          </>
        ) : null}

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
          onClick={() => setFindOpen(true)}
          icon={<Search className="size-3.5" />}
          aria-label="Find and replace"
          title="Find and replace"
        >
          <span className="hidden xl:inline">Find</span>
        </Button>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setRailCollapsed((value) => !value)}
          icon={<PanelLeft className="size-3.5" />}
          aria-pressed={!railCollapsed}
          aria-label="Toggle page thumbnails"
          title="Toggle page thumbnails"
        >
          <span className="hidden xl:inline">Pages</span>
        </Button>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setHistoryOpen(true)}
          icon={<History className="size-3.5" />}
        >
          <span className="hidden lg:inline">History</span>
        </Button>

        {canEdit ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setTemplateName(title);
              setTemplateOpen(true);
            }}
            icon={<Bookmark className="size-3.5" />}
          >
            <span className="hidden 2xl:inline">Save as template</span>
          </Button>
        ) : null}

        </div>
      </div>

      {review && !reviewDismissed ? (
        <div
          className={clsx(
            'flex flex-wrap items-center gap-3 border-b px-4 py-2 text-[12.5px]',
            review.outcome === 'approved'
              ? 'border-sage/25 bg-sage/[0.07] text-sage'
              : 'border-amber/25 bg-amber/[0.08] text-amber',
          )}
        >
          <span className="font-medium">
            {review.outcome === 'approved'
              ? `${review.name || 'The client'} approved this proposal`
              : `${review.name || 'The client'} asked for changes`}{' '}
            {relativeTime(review.reviewedAt)}.
          </span>
          {review.feedback ? (
            <span className="min-w-0 flex-1 truncate italic text-ink-soft">“{review.feedback}”</span>
          ) : (
            <span className="flex-1" />
          )}
          {canEdit ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden text-[11px] uppercase tracking-[0.12em] text-mute lg:inline">
                Deal
              </span>
              <Button
                size="sm"
                variant={outcome === 'won' ? 'primary' : 'secondary'}
                disabled={setOutcome.isPending}
                aria-pressed={outcome === 'won'}
                onClick={() => setOutcome.mutate(outcome === 'won' ? null : 'won')}
              >
                Won
              </Button>
              <Button
                size="sm"
                variant={outcome === 'lost' ? 'primary' : 'secondary'}
                disabled={setOutcome.isPending}
                aria-pressed={outcome === 'lost'}
                onClick={() => setOutcome.mutate(outcome === 'lost' ? null : 'lost')}
              >
                Lost
              </Button>
            </div>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setReviewDismissed(true)}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {canEdit && !aiPreview ? (
        <FormatToolbar
          block={activeBlock}
          onStyle={applyBlockStyle}
          onBlockPatch={(patch) => activeBlock && patchBlock(activeBlock.id, patch)}
          fonts={workspaceFonts}
          disabled={aiBusy}
        />
      ) : null}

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

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        size="md"
        title="How this works"
        description="Five short steps. You cannot break the document: every change can be undone."
        footer={
          <Button size="sm" onClick={() => setHelpOpen(false)}>
            Got it
          </Button>
        }
      >
        <ol className="space-y-3 text-[13px] leading-relaxed text-ink-soft">
          {[
            ['1', 'Click any text on the page and type. It saves as you go.'],
            ['2', 'Use the top toolbar for font, colour and alignment. The Space button sets the air above, below, left and right of the block.'],
            ['3', 'Design opens the page setup: theme, logo, header, footer, page numbers, margins and fonts. Click the header or footer on the page to jump straight to it.'],
            ['4', 'The Assistant rail writes and rewrites copy. Ask in your own words. Every turn can be undone.'],
            ['5', 'Share sends a read-only link. Export PDF prints the exact pages you see.'],
          ].map(([number, text]) => (
            <li key={number} className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-paper">
                {number}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-[8px] border border-line bg-white/60 px-3 py-2 text-[12px] text-mute">
          Tip: a question mark next to a control opens a short note about what it does.
        </p>
      </Modal>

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
              setDoc(migrateDoc(next));
              setRevision(nextRevision);
              setDirty(false);
              setStatus('saved');
              setAiPreview(null);
              setSelection(null);
              history.reset();
            }}
            prepare={flushSave}
            selection={selection}
            onSelectionUsed={() => setSelection(null)}
            onClose={() => setChatOpen(false)}
          />
        </aside>

        {canEdit && !aiPreview ? (
          <PageRail
            doc={doc}
            pagesPlan={railPages}
            activePage={activePage}
            onSelect={scrollToPage}
            collapsed={railCollapsed}
            onToggle={() => setRailCollapsed((value) => !value)}
          />
        ) : null}

        {/* Canvas */}
        <div ref={canvasRef} data-canvas-scroll className="relative min-w-0 flex-1 overflow-auto texture-desk">
          {aiPreview ? (
            <div className="sticky top-0 z-20 flex items-center justify-center gap-2 border-b border-accent/25 bg-[#fbeee9]/95 px-3 py-1.5 text-[12px] text-[#8f3220] backdrop-blur">
              <Sparkles className="size-3" />
              Assistant preview — the turn saves only when it finishes
            </div>
          ) : null}
          <div className="mx-auto w-fit px-6 py-10">
            <DocPages
              doc={aiPreview ?? doc}
              editing={canEdit && !aiBusy && !aiPreview && !reviewMode}
              zoom={zoom}
              onPatch={patchBlock}
              onUploadImage={handleUploadImage}
              actions={actions}
              comments={doc.comments ?? []}
              onSelectThread={(threadId) => {
                setActiveThreadId(threadId);
                setRightTab('comments');
                setInspectorOpen(true);
              }}
              onEditFurniture={(kind) => {
                setDesignFocus(kind);
                setRightTab('design');
                setInspectorOpen(true);
              }}
              onGuidesChange={(guides) => changeDoc((current) => ({ ...current, guides }))}
              onPagesChange={handlePagesChange}
              onOpenImageLibrary={(blockId) => {
                setLibraryTarget(blockId);
                setLibraryOpen(true);
              }}
            />
            <p className="mt-6 text-center text-[12px] text-mute">
              {doc.blocks.length} block{doc.blocks.length === 1 ? '' : 's'} · A4 · export uses these exact pages
            </p>
          </div>
        </div>

        <Minimap pages={railPages} />

        {canEdit && inspectorOpen ? (
          <div
            className="fixed inset-0 z-30 bg-ink/30 backdrop-blur-[1px] lg:hidden"
            onClick={() => setInspectorOpen(false)}
            aria-hidden
          />
        ) : null}

        {canEdit && inspectorOpen ? (
          <div
            className="fixed inset-y-0 right-0 z-40 w-[min(92vw,320px)] shrink-0 overflow-y-auto border-l border-line bg-paper p-3 shadow-paper lg:static lg:z-auto lg:w-[268px] lg:shadow-none"
            data-testid="right-rail"
          >
            <div className="mb-3 flex items-center gap-1 rounded-[8px] border border-line p-0.5">
              {(
                [
                  ['layout', 'Layout'],
                  ['layers', 'Layers'],
                  ['comments', 'Comments'],
                  ['design', 'Design'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRightTab(value)}
                  aria-pressed={rightTab === value}
                  className={clsx(
                    'flex-1 rounded-[6px] px-0.5 py-1 text-[11px] font-medium transition',
                    rightTab === value ? 'bg-ink text-paper' : 'text-mute hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                aria-label="Close the panel"
                className="grid size-6 shrink-0 place-items-center rounded-[6px] text-mute hover:text-ink lg:hidden"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {rightTab === 'layout' ? (
              activeBlock ? (
                <Inspector
                  block={activeBlock}
                  onPatch={patchBlock}
                  onStack={stackBlock}
                  onClose={() => setInspectorOpen(false)}
                />
              ) : (
                <p className="text-[12px] text-mute">
                  Click a block to see its position, size and spacing.
                </p>
              )
            ) : null}

            {rightTab === 'design' ? (
              <DesignPanel
                doc={doc}
                workspaceId={active.id}
                fonts={workspaceFonts}
                focus={designFocus}
                onChange={(patchTheme) =>
                  changeDoc((current) => ({
                    ...current,
                    theme: { ...current.theme, ...patchTheme },
                  }))
                }
                onLogo={(url) =>
                  changeDoc((current) => ({
                    ...current,
                    blocks: current.blocks.map((block, index) =>
                      index === 0 && block.type === 'cover'
                        ? { ...block, logo: url || undefined }
                        : block,
                    ),
                  }))
                }
              />
            ) : null}

            {rightTab === 'layers' ? (
              <LayersPanel
                doc={doc}
                pages={railPages}
                activeBlockId={activeBlockId}
                onSelect={(blockId) => {
                  setActiveBlockId(blockId);
                  document
                    .querySelector<HTMLElement>(`[data-mid="${blockId}"]`)
                    ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }}
                onPatch={patchBlock}
                onStack={stackBlock}
                onDelete={(blockId) => actions.onDelete(blockId)}
              />
            ) : null}

            {rightTab === 'comments' ? (
              <CommentsPanel
                threads={doc.comments ?? []}
                author={authorName}
                activeThreadId={activeThreadId}
                disabled={!canEdit}
                onAdd={(body) => {
                  const anchor = commentAnchor ?? {
                    page: activePage,
                    x: 105,
                    y: 40,
                  };
                  changeDoc((current) => ({
                    ...current,
                    comments: addThread(current.comments, {
                      ...anchor,
                      author: authorName,
                      body,
                    }),
                  }));
                  setCommentAnchor(null);
                }}
                onReply={(threadId, body) =>
                  changeDoc((current) => ({
                    ...current,
                    comments: replyToThread(current.comments, threadId, {
                      author: authorName,
                      body,
                    }),
                  }))
                }
                onResolve={(threadId, resolved) =>
                  changeDoc((current) => ({
                    ...current,
                    comments: setThreadResolved(current.comments, threadId, resolved),
                  }))
                }
                onDelete={(threadId) =>
                  changeDoc((current) => ({
                    ...current,
                    comments: removeThread(current.comments, threadId),
                  }))
                }
                onFocus={(threadId) => {
                  setActiveThreadId(threadId);
                  const thread = (doc.comments ?? []).find((entry) => entry.id === threadId);
                  if (!thread) return;
                  const page = document.querySelector<HTMLElement>(
                    `[data-doc-page][data-page-index="${thread.page}"]`,
                  );
                  page?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }}
                onClose={() => setInspectorOpen(false)}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <SelectionBubble enabled={canEdit && !reviewMode && !aiPreview} />

      <HistoryDrawer
        workspaceId={active.id}
        proposalId={id}
        open={historyOpen}
        canEdit={canEdit}
        currentDoc={doc}
        currentRevision={revision}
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

      <IntakeUpdateModal
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        intake={intake}
        onApply={handleApplyIntake}
      />

      <FindReplace
        open={findOpen}
        doc={doc}
        onClose={() => setFindOpen(false)}
        onApply={applyFind}
        onGoTo={goToBlock}
      />

      <ImageLibrary
        workspaceId={active.id}
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelect={(url) => {
          if (libraryTarget) patchBlock(libraryTarget, { url });
        }}
      />

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Before you print"
        description="The PDF comes from the browser's own print engine, so these settings are the ones that decide how it looks."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={exporting} onClick={handleExport}>
              Print / Save as PDF
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <div className="rounded-[10px] border border-line bg-desk/30 px-3 py-2.5">
            <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-mute">This document</p>
            <p className="mt-1 text-[14px] text-ink">
              {exportPages} page{exportPages === 1 ? '' : 's'} · A4 · {title || 'Untitled'}
            </p>
            <p className="mt-0.5 text-[12.5px] text-mute">
              Pages are exported exactly as they sit on the canvas, including their own margins.
            </p>
          </div>

          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-mute">In the print dialog</p>
          <ul className="space-y-1.5">
            {[
              ['Paper', 'A4'],
              ['Margins', 'None — the page already carries them'],
              ['Scale', '100% (not “Fit to page”)'],
              ['Background graphics', 'On, or accent colours and rules disappear'],
              ['Headers and footers', 'Off'],
            ].map(([label, value]) => (
              <li
                key={label}
                className="flex items-baseline justify-between gap-3 rounded-[8px] border border-line/70 px-3 py-1.5 text-[13px]"
              >
                <span className="text-mute">{label}</span>
                <span className="text-right font-medium text-ink">{value}</span>
              </li>
            ))}
          </ul>
          <p className="text-[12.5px] text-mute">
            Then choose “Save as PDF” as the destination. Nothing leaves your machine until you save.
          </p>
        </div>
      </Modal>

      <Modal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title="Save as template"
        description="Keeps this document as a starting point in Templates. The proposal stays independent of the copy."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setTemplateOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={savingTemplate}
              disabled={templateName.trim().length < 2}
              onClick={saveAsTemplate}
            >
              Save template
            </Button>
          </>
        }
      >
        <Field label="Template name" htmlFor="template-name">
          <Input
            id="template-name"
            autoFocus
            value={templateName}
            onChange={(event) => setTemplateName(event.target.value)}
            placeholder="Website proposal, studio edition"
          />
        </Field>
      </Modal>
    </div>
  );
}

function SaveIndicator({ status, dirty }: { status: SaveStatus; dirty: boolean }) {
  if (status === 'saving') {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-mute">
        <Loader2 className="size-3 animate-spin" /> Saving
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-[#9c3724]">
        <AlertTriangle className="size-3" /> Not saved — check your connection
      </span>
    );
  }
  if (dirty) {
    return <span className="block text-[12px] text-mute">Unsaved changes</span>;
  }
  if (status === 'saved') {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-sage">
        <Check className="size-3" /> Saved
      </span>
    );
  }
  return <span className="block text-[12px] text-mute">Draft</span>;
}

