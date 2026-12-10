'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArchiveRestore,
  CircleAlert,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import clsx from 'clsx';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Spinner,
  relativeTime,
  useToast,
} from '@/components/ui';
import {
  ProposalActivity,
  type ProposalReview,
  type ProposalShare,
} from '@/components/document/proposal-activity';
import { TemplatePicker } from '@/components/document/template-picker';
import { IntakeWizard } from '@/components/document/intake-wizard';
import { api, ApiError } from '@/lib/api';
import { useActiveWorkspace } from '@/lib/auth';
import { buildTemplate, templateById, type TemplateId } from '@/lib/document/templates';
import { applyWorkspaceDefaults } from '@/lib/document/defaults';
import type { Block, Doc } from '@/lib/document/schema';
import { buildDocFromPages, readPdfPages } from '@/lib/document/import';

type ProposalSummary = {
  id: string;
  title: string;
  client: string;
  revision: number;
  blockCount: number;
  updatedAt: string;
  createdAt: string;
  review: ProposalReview;
  share?: ProposalShare;
  outcome?: 'won' | 'lost' | null;
};

type ProposalPage = {
  proposals: ProposalSummary[];
  total: number;
  page: number;
  pageCount: number;
  limit: number;
};

export default function ProposalsPage() {
  const { active } = useActiveWorkspace();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  // Viewers read and export; creating, duplicating and archiving are rejected
  // by the API for them, so the controls stay out of their way.
  const canEdit = Boolean(
    active && (active.role === 'owner' || active.role === 'admin' || active.role === 'editor'),
  );
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'updated' | 'title'>('updated');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);

  // The list is paged and searched by the API, so a big workspace stays fast.
  // Typing settles first: one request per pause, not one per key.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(id);
  }, [search]);

  // The overview and the empty state deep-link here with an intent. Open it
  // once, then drop the parameter so a reload lands on the plain list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setOpen(true);
    if (params.get('import') === '1') setImportOpen(true);
    if (params.get('guided') === '1') setWizardOpen(true);
    if (params.has('new') || params.has('import') || params.has('guided')) {
      window.history.replaceState(null, '', '/dashboard/proposals');
    }
  }, []);

  const proposals = useQuery<ProposalPage, ApiError>({
    queryKey: ['proposals', active?.id, tab, query, sort, page],
    queryFn: () => {
      const params = new URLSearchParams({ sort, page: String(page), limit: '18' });
      if (tab === 'archived') params.set('archived', '1');
      if (query) params.set('q', query);
      return api(`/workspaces/${active!.id}/proposals?${params.toString()}`);
    },
    enabled: Boolean(active?.id),
    // Keep the old page on screen while the next one loads: no layout jump.
    placeholderData: (previous) => previous,
  });

  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [template, setTemplate] = useState<TemplateId>('service');
  const chosen = templateById(template);

  const create = useMutation({
    mutationFn: async () => {
      const doc: Doc = applyWorkspaceDefaults(
        buildTemplate(template, { title: title.trim(), client: client.trim() }),
        active?.defaults,
      );
      return api<{ proposal: { id: string } }>(`/workspaces/${active!.id}/proposals`, {
        method: 'POST',
        body: { title: title.trim(), client: client.trim(), doc },
      });
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      router.push(`/dashboard/proposals/${data.proposal.id}`);
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const duplicate = useMutation({
    mutationFn: (id: string) =>
      api(`/workspaces/${active!.id}/proposals/${id}/duplicate`, { method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push('Duplicated.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/workspaces/${active!.id}/proposals/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push('Archived — restore it any time from the Archived tab.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const restore = useMutation({
    mutationFn: (id: string) =>
      api(`/workspaces/${active!.id}/proposals/${id}/restore`, { method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push('Restored to your active proposals.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const bulk = useMutation({
    mutationFn: (action: 'archive' | 'restore') =>
      api<{ updated: number }>(`/workspaces/${active!.id}/proposals/bulk`, {
        method: 'POST',
        body: { ids: selected, action },
      }),
    onSuccess: async (data, action) => {
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push(
        `${data.updated} ${data.updated === 1 ? 'proposal' : 'proposals'} ${action === 'archive' ? 'archived' : 'restored'}.`,
        'success',
      );
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const visible = proposals.data?.proposals ?? [];
  const total = proposals.data?.total ?? 0;
  const pageCount = proposals.data?.pageCount ?? 1;

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );

  if (!active) {
    return <p className="py-20 text-center text-[13px] text-mute">Select a workspace first.</p>;
  }

  return (
    <div className="mx-auto max-w-[1080px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-mute">Documents</p>
          <h1 className="mt-1.5 font-display text-[30px] leading-tight text-ink">Proposals</h1>
          <p className="mt-1 text-[13.5px] text-ink-soft">
            Every document is an A4 page you can print exactly as it looks.
          </p>
        </div>
        {canEdit ? (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              icon={<Wand2 className="size-4" />}
              onClick={() => setWizardOpen(true)}
              title="Write one paragraph and let AI fill the form, then check the live document"
            >
              Guided form
            </Button>
            <Button
              variant="secondary"
              icon={<FileUp className="size-4" />}
              onClick={() => setImportOpen(true)}
            >
              Import PDF
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
              New proposal
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex rounded-[9px] border border-line p-0.5">
          {(['active', 'archived'] as const).map((value) => (
            <button
              key={value}
              onClick={() => {
                setTab(value);
                setPage(1);
                setSelected([]);
              }}
              aria-pressed={tab === value}
              className={clsx(
                'rounded-[7px] px-2.5 py-1 text-[12px] font-medium capitalize transition',
                tab === value ? 'bg-ink text-paper' : 'text-mute hover:text-ink',
              )}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="relative min-w-[170px] flex-1 sm:max-w-[280px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-mute" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title or client"
            aria-label="Search proposals"
            className="w-full rounded-[9px] border border-line bg-paper py-1.5 pl-8 pr-2.5 text-[12.5px] focus:border-accent/60 focus:outline-none"
          />
        </div>

        <select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value as 'updated' | 'title');
            setPage(1);
          }}
          aria-label="Sort proposals"
          className="rounded-[9px] border border-line bg-paper px-2 py-1.5 text-[12.5px] text-ink focus:border-accent/60 focus:outline-none"
        >
          <option value="updated">Last edited</option>
          <option value="title">Title A–Z</option>
        </select>

        {canEdit && selected.length > 0 ? (
          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-[12.5px] text-mute">{selected.length} selected</span>
            <Button
              size="sm"
              variant="secondary"
              loading={bulk.isPending && bulk.variables === 'restore'}
              onClick={() => bulk.mutate('restore')}
            >
              Restore
            </Button>
            <Button
              size="sm"
              variant="secondary"
              loading={bulk.isPending && bulk.variables === 'archive'}
              onClick={() => bulk.mutate('archive')}
            >
              Archive
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {proposals.isPending ? (
          <div className="flex justify-center py-16">
            <Spinner className="text-mute" />
          </div>
        ) : proposals.isError ? (
          <EmptyState
            icon={<CircleAlert className="size-6" />}
            title="We could not load your proposals"
            description="The server did not answer. Your work is safe — try again in a moment."
            action={
              <Button size="sm" onClick={() => proposals.refetch()}>
                Try again
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<FileText className="size-6" />}
            title={
              query
                ? 'Nothing matches that search'
                : tab === 'archived'
                  ? 'Nothing archived'
                  : 'No proposals yet'
            }
            description={
              query
                ? 'Try part of the title or the client name.'
                : tab === 'archived'
                  ? 'Archived proposals land here and can be restored at any time.'
                  : 'Start from a template, then edit every line on the page.'
            }
            action={
              canEdit && tab === 'active' && !query ? (
                <Button size="sm" icon={<Sparkles className="size-3.5" />} onClick={() => setOpen(true)}>
                  Create the first one
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((proposal) => (
              <Card key={proposal.id} className="group relative overflow-hidden p-0 transition hover:shadow-lift">
                <Link href={`/dashboard/proposals/${proposal.id}`} className="block p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex size-9 items-center justify-center rounded-[8px] bg-accent/10 text-accent"
                      aria-hidden
                    >
                      <FileText className="size-4" />
                    </div>
                    <span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[12px] font-medium uppercase tracking-wide text-mute">
                      v{proposal.revision}
                    </span>
                  </div>
                  <h3 className="mt-4 line-clamp-2 text-[15px] font-medium leading-snug text-ink">
                    {proposal.title}
                  </h3>
                  <p className="mt-1 truncate text-[12.5px] text-mute">
                    {proposal.client || 'No client set'}
                  </p>
                  <p className="mt-3 text-[12.5px] text-mute">
                    {proposal.blockCount} block{proposal.blockCount === 1 ? '' : 's'} · edited{' '}
                    {relativeTime(proposal.updatedAt)}
                  </p>
                  <ProposalActivity
                    review={proposal.review}
                    share={proposal.share ?? null}
                    outcome={proposal.outcome ?? null}
                    className="mt-2"
                  />
                </Link>
                <div className="flex items-center justify-between border-t border-line/70 px-5 py-2.5">
                  <div className="flex items-center gap-3">
                    {canEdit ? (
                      <input
                        type="checkbox"
                        checked={selected.includes(proposal.id)}
                        onChange={() => toggle(proposal.id)}
                        aria-label={`Select ${proposal.title}`}
                        className="size-3.5 accent-[#B4432E]"
                      />
                    ) : null}
                    {canEdit ? (
                      <button
                        onClick={() => duplicate.mutate(proposal.id)}
                        className="text-[12.5px] font-medium text-mute transition hover:text-ink"
                      >
                        Duplicate
                      </button>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    {canEdit && tab === 'active' ? (
                      <button
                        onClick={() => remove.mutate(proposal.id)}
                        className="text-[12.5px] font-medium text-mute transition hover:text-[#9c3724]"
                      >
                        Archive
                      </button>
                    ) : null}
                    {canEdit && tab === 'archived' ? (
                      <button
                        onClick={() => restore.mutate(proposal.id)}
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-mute transition hover:text-ink"
                      >
                        <ArchiveRestore className="size-3" /> Restore
                      </button>
                    ) : null}
                    <Link
                      href={`/dashboard/proposals/${proposal.id}`}
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline"
                    >
                      Open <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {visible.length > 0 && pageCount > 1 ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-white/50 px-3 py-2">
            <p className="text-[12.5px] text-mute">
              Showing {(page - 1) * (proposals.data?.limit ?? 18) + 1}–
              {Math.min(page * (proposals.data?.limit ?? 18), total)} of {total}
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1 || proposals.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span className="px-1 text-[12.5px] tabular-nums text-mute">
                {page} / {pageCount}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pageCount || proposals.isFetching}
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <ImportPdfModal open={importOpen} onClose={() => setImportOpen(false)} />
      <IntakeWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="New proposal"
        description="Pick a starting document. Each one is a real A4 proposal you can edit line by line, or start from an empty page."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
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
        <div className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor="prop-title">
              <Input
                id="prop-title"
                autoFocus
                placeholder={chosen.name}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label="Client" htmlFor="prop-client" hint="Optional">
              <Input
                id="prop-client"
                placeholder="Nordwell"
                value={client}
                onChange={(e) => setClient(e.target.value)}
              />
            </Field>
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="text-[12px] font-medium text-ink">Start from</p>
              <p className="text-[12px] text-mute">{chosen.highlights.join(' · ')}</p>
            </div>
            <TemplatePicker value={template} onChange={setTemplate} title={title} client={client} />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ImportPdfModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { active } = useActiveWorkspace();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');

  const reset = () => {
    setBusy(false);
    setError('');
    setFileName('');
    setPageCount(0);
    setDoc(null);
    setTitle('');
    setClient('');
  };

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError('');
    setBusy(true);
    setDoc(null);
    try {
      const pages = await readPdfPages(file);
      const next = buildDocFromPages(pages);
      const content = next.blocks.filter((block) => block.type !== 'pagebreak');
      if (content.length < 2) {
        setError('That PDF has no selectable text — it is probably a scan, which is not supported yet.');
        return;
      }
      const cover = next.blocks.find((block) => block.type === 'cover');
      setDoc(next);
      setPageCount(pages.length);
      setFileName(file.name);
      setTitle(
        cover && cover.type === 'cover' && cover.title
          ? cover.title
          : file.name.replace(/\.pdf$/i, ''),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `That file could not be read as a PDF: ${err.message}`
          : 'That file could not be read as a PDF.',
      );
    } finally {
      setBusy(false);
    }
  }

  const create = useMutation({
    mutationFn: () =>
      api<{ proposal: { id: string } }>(`/workspaces/${active!.id}/proposals`, {
        method: 'POST',
        body: { title: title.trim(), client: client.trim(), doc },
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['proposals', active?.id] });
      toast.push('Imported into the editor — every block is editable.', 'success');
      reset();
      onClose();
      router.push(`/dashboard/proposals/${data.proposal.id}`);
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const counts = doc
    ? doc.blocks.reduce<Record<string, number>>((acc, block) => {
        acc[block.type] = (acc[block.type] ?? 0) + 1;
        return acc;
      }, {})
    : {};
  const sections = doc
    ? doc.blocks.filter((block): block is Block & { type: 'heading' } => block.type === 'heading')
    : [];

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Import a PDF"
      description="The text is read in your browser and rebuilt as editable blocks. Nothing is stored until you create the proposal."
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              reset();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            loading={create.isPending}
            disabled={!doc || title.trim().length < 2}
            onClick={() => create.mutate()}
          >
            Create proposal
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-desk/30 px-4 py-6 text-center transition hover:border-accent/50 hover:bg-desk/50">
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(event) => handleFile(event.target.files?.[0])}
          />
          {busy ? (
            <>
              <Loader2 className="size-5 animate-spin text-mute" />
              <span className="mt-2 text-[12.5px] font-medium text-ink">Reading the PDF…</span>
              <span className="mt-0.5 text-[12.5px] text-mute">Large documents take a few seconds.</span>
            </>
          ) : (
            <>
              <FileUp className="size-5 text-mute" />
              <span className="mt-2 text-[12.5px] font-medium text-ink">
                {fileName || 'Choose a PDF'}
              </span>
              <span className="mt-0.5 text-[12.5px] text-mute">
                {doc
                  ? `${pageCount} pages · ${doc.blocks.length} blocks — choose another file to replace`
                  : 'Selectable-text PDFs only. Images and scans are skipped.'}
              </span>
            </>
          )}
        </label>

        {error ? (
          <p className="rounded-[8px] border border-[#e3bdb4] bg-[#fbeeea] px-3 py-2 text-[12px] text-[#8f3220]">
            {error}
          </p>
        ) : null}

        {doc ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(counts).map(([type, count]) => (
                <span
                  key={type}
                  className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[12px] font-medium uppercase tracking-wide text-mute"
                >
                  {count} {type}
                </span>
              ))}
            </div>

            {sections.length > 0 ? (
              <div className="max-h-[132px] overflow-auto rounded-[8px] border border-line/70 bg-white/60 px-3 py-2">
                <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-mute">Sections found</p>
                <ul className="mt-1 space-y-0.5">
                  {sections.slice(0, 24).map((section) => (
                    <li key={section.id} className="truncate text-[12px] text-ink-soft">
                      {section.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <Field label="Title" htmlFor="import-title">
              <Input
                id="import-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Proposal title"
              />
            </Field>
            <Field label="Client" htmlFor="import-client" hint="Optional">
              <Input
                id="import-client"
                value={client}
                onChange={(event) => setClient(event.target.value)}
                placeholder="Client name"
              />
            </Field>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
