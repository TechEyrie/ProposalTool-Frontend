'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, GitCompareArrows, History, RotateCcw, X } from 'lucide-react';
import { Button, Modal, Spinner, relativeTime, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from './doc-pages';
import { migrateDoc } from '@/lib/document/migrate';
import type { PatchFn } from './block-view';
import { api, ApiError } from '@/lib/api';
import type { Doc } from '@/lib/document/schema';
import { diffDocs, diffCount, type DocDiff } from '@/lib/document/diff';

type VersionRow = {
  id: string;
  revision: number;
  label: string;
  author: string;
  createdAt: string;
};

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

export function HistoryDrawer({
  workspaceId,
  proposalId,
  open,
  canEdit,
  currentDoc,
  currentRevision,
  onClose,
  onRestored,
}: {
  workspaceId: string;
  proposalId: string;
  open: boolean;
  canEdit: boolean;
  /** The document as it is now, so a version can be compared with it. */
  currentDoc?: Doc | null;
  currentRevision?: number;
  onClose: () => void;
  onRestored: (doc: Doc, revision: number) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [label, setLabel] = useState('');
  const [preview, setPreview] = useState<{ title: string; doc: Doc } | null>(null);
  const [compare, setCompare] = useState<{ title: string; diff: DocDiff } | null>(null);

  const versions = useQuery<{ versions: VersionRow[] }, ApiError>({
    queryKey: ['versions', workspaceId, proposalId],
    queryFn: () => api(`/workspaces/${workspaceId}/proposals/${proposalId}/versions`),
    enabled: open,
    retry: false,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['versions', workspaceId, proposalId] });

  const saveVersion = useMutation({
    mutationFn: () =>
      api(`/workspaces/${workspaceId}/proposals/${proposalId}/checkpoint`, {
        method: 'POST',
        body: { label: label.trim() || 'Manual checkpoint' },
      }),
    onSuccess: async () => {
      setLabel('');
      await refresh();
      toast.push('Version saved.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const openPreview = useMutation({
    mutationFn: (version: VersionRow) =>
      api<{ version: { doc: Doc; revision: number } }>(
        `/workspaces/${workspaceId}/proposals/${proposalId}/versions/${version.id}`,
      ),
    onSuccess: (data) =>
      setPreview({ title: `Revision ${data.version.revision}`, doc: data.version.doc }),
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const openCompare = useMutation({
    mutationFn: (version: VersionRow) =>
      api<{ version: { doc: Doc; revision: number } }>(
        `/workspaces/${workspaceId}/proposals/${proposalId}/versions/${version.id}`,
      ),
    onSuccess: (data) => {
      if (!currentDoc) return;
      setCompare({
        title: `Revision ${data.version.revision} → now`,
        diff: diffDocs(data.version.doc, currentDoc),
      });
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const restore = useMutation({
    mutationFn: (version: VersionRow) =>
      api<{ proposal: { revision: number; doc: Doc } }>(
        `/workspaces/${workspaceId}/proposals/${proposalId}/versions/${version.id}/restore`,
        { method: 'POST', body: {} },
      ),
    onSuccess: async (data) => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['proposal', workspaceId, proposalId] });
      onRestored(data.proposal.doc, data.proposal.revision);
      toast.push('Restored. The version you replaced is saved as “Before restore”.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  return (
    <>
      {open ? <div className="fixed inset-0 z-40 bg-ink/25" onClick={onClose} aria-hidden /> : null}
      <aside
        className={`fixed right-0 top-0 z-50 flex h-dvh w-[min(94vw,380px)] flex-col border-l border-line bg-paper shadow-paper transition-transform duration-200 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-hidden={!open}
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <History className="size-4 text-mute" />
          <h2 className="flex-1 text-[13.5px] font-medium text-ink">Version history</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-mute transition hover:bg-ink/5 hover:text-ink"
            aria-label="Close history"
          >
            <X className="size-4" />
          </button>
        </header>

        {canEdit ? (
          <div className="border-b border-line px-4 py-3">
            <label htmlFor="version-label" className="text-[10px] font-medium uppercase tracking-[0.16em] text-mute">
              Save a version now
            </label>
            <div className="mt-1.5 flex gap-1.5">
              <input
                id="version-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Before the big rewrite"
                maxLength={120}
                className="min-w-0 flex-1 rounded-[7px] border border-line bg-white/70 px-2 py-1.5 text-[12px] focus:border-accent/60 focus:outline-none"
              />
              <Button size="sm" loading={saveVersion.isPending} onClick={() => saveVersion.mutate()}>
                Save
              </Button>
            </div>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {versions.isPending ? (
            <div className="flex justify-center py-8">
              <Spinner className="text-mute" />
            </div>
          ) : versions.data && versions.data.versions.length > 0 ? (
            <ul className="space-y-2">
              {versions.data.versions.map((version) => (
                <li key={version.id} className="rounded-[9px] border border-line px-2.5 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">
                        {version.label || `Revision ${version.revision}`}
                      </p>
                      <p className="mt-0.5 text-[12px] text-mute">
                        r{version.revision} · {version.author || 'Someone'} · {relativeTime(version.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Eye className="size-3" />}
                      loading={openPreview.isPending && openPreview.variables?.id === version.id}
                      onClick={() => openPreview.mutate(version)}
                    >
                      Preview
                    </Button>
                    {currentDoc ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<GitCompareArrows className="size-3" />}
                        loading={openCompare.isPending && openCompare.variables?.id === version.id}
                        onClick={() => openCompare.mutate(version)}
                      >
                        Compare
                      </Button>
                    ) : null}
                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<RotateCcw className="size-3" />}
                        loading={restore.isPending && restore.variables?.id === version.id}
                        onClick={() => {
                          const ok = window.confirm(
                            'Restore this version? Your current document is saved first as a “Before restore” version, so nothing is lost.',
                          );
                          if (ok) restore.mutate(version);
                        }}
                      >
                        Restore
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-[12.5px] text-mute">
              No versions yet. Save one before a big change and you can always come back to it.
            </p>
          )}
        </div>
      </aside>

      <Modal
        open={Boolean(compare)}
        onClose={() => setCompare(null)}
        size="lg"
        title={compare?.title ?? 'Compare'}
        description={
          compare
            ? `${diffCount(compare.diff)} block${diffCount(compare.diff) === 1 ? '' : 's'} differ from revision ${currentRevision ?? ''}. “Before” is the saved version; “Now” is the page you have open.`
            : undefined
        }
        footer={
          <Button size="sm" variant="secondary" onClick={() => setCompare(null)}>
            Close
          </Button>
        }
      >
        {compare ? <DiffList diff={compare.diff} /> : null}
      </Modal>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        size="lg"
        title={preview?.title ?? 'Version'}
        description="Read-only snapshot. Nothing here changes your proposal."
        footer={
          <Button size="sm" variant="secondary" onClick={() => setPreview(null)}>
            Close
          </Button>
        }
      >
        {preview ? (
          <div className="max-h-[62vh] overflow-y-auto rounded-[8px] bg-desk/40 p-3">
            <DocPages
              doc={migrateDoc(preview.doc)}
              editing={false}
              zoom={0.62}
              onPatch={NO_PATCH}
              actions={NO_ACTIONS}
            />
          </div>
        ) : null}
      </Modal>
    </>
  );
}

const CHANGE_STYLE = {
  added: { label: 'Added', tone: 'bg-sage/10 text-sage' },
  removed: { label: 'Removed', tone: 'bg-[#fbeeea] text-[#8f3220]' },
  changed: { label: 'Changed', tone: 'bg-amber/10 text-amber' },
} as const;

/** Added, removed and changed blocks, grouped so a restore is an informed click. */
function DiffList({ diff }: { diff: DocDiff }) {
  if (diff.same) {
    return (
      <p className="rounded-[8px] border border-line bg-desk/30 px-3 py-4 text-[13px] text-mute">
        This version matches the open page. Nothing would change.
      </p>
    );
  }

  const groups = [
    ['changed', diff.changed],
    ['added', diff.added],
    ['removed', diff.removed],
  ] as const;

  return (
    <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
      {groups.map(([kind, entries]) =>
        entries.length === 0 ? null : (
          <section key={kind}>
            <h3 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-mute">
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${CHANGE_STYLE[kind].tone}`}>
                {CHANGE_STYLE[kind].label}
              </span>
              {entries.length}
            </h3>
            <ul className="mt-2 space-y-1.5">
              {entries.map((entry) => (
                <li key={entry.id} className="rounded-[8px] border border-line bg-white/60 px-3 py-2">
                  <p className="truncate text-[12.5px] font-medium text-ink">{entry.label}</p>
                  {kind === 'changed' ? (
                    <div className="mt-1 grid gap-1 sm:grid-cols-2">
                      <p className="rounded-[6px] bg-[#fbeeea]/60 px-2 py-1 text-[12px] leading-snug text-ink-soft line-through decoration-[#c08a7d]">
                        {entry.before || 'No text'}
                      </p>
                      <p className="rounded-[6px] bg-sage/[0.08] px-2 py-1 text-[12px] leading-snug text-ink">
                        {entry.after || 'No text'}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-[12px] leading-snug text-ink-soft">
                      {kind === 'added' ? entry.after : entry.before || 'No text'}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
