'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Check,
  ChevronsUpDown,
  FileText,
  LayoutGrid,
  LogOut,
  Plus,
  Settings,
  Sparkles,
} from 'lucide-react';
import { Avatar, Button, Field, Input, Modal, useToast } from './ui';
import { Wordmark } from './brand';
import { api, ApiError } from '@/lib/api';
import { ME_KEY, useActiveWorkspace, useSignOut } from '@/lib/auth';
import { ROLE_LABEL, type WorkspaceSummary } from '@/lib/types';

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutGrid, soon: false },
  { href: '/dashboard/proposals', label: 'Proposals', icon: FileText, soon: false },
  { href: '/dashboard/templates', label: 'Templates', icon: Sparkles, soon: false },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings, soon: false },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { workspaces, active, select, me } = useActiveWorkspace();
  const pathname = usePathname();
  const signOut = useSignOut();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = useState(false);
  // The proposal editor owns the whole viewport on a phone; a tab bar there
  // would sit on top of the canvas. It keeps its own back button instead.
  const inEditor = /^\/dashboard\/proposals\/[^/]+$/.test(pathname);

  return (
    <div className="flex min-h-dvh bg-paper">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-paper/70 px-3 py-4 md:flex">
        <Link href="/dashboard" className="mb-5 w-fit rounded-md px-2">
          <Wordmark />
        </Link>

        <WorkspaceSwitcher
          workspaces={workspaces}
          active={active}
          onSelect={(ws) => {
            select(ws);
            setSwitcherOpen(false);
          }}
          open={switcherOpen}
          setOpen={setSwitcherOpen}
          onNew={() => {
            setSwitcherOpen(false);
            setNewWorkspaceOpen(true);
          }}
        />

        <nav className="mt-5 space-y-0.5">
          {NAV.map((item) => {
            const activeItem = pathname === item.href;
            const className = clsx(
              'group flex items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[13.5px] transition-colors',
              activeItem
                ? 'bg-ink/[0.055] font-medium text-ink'
                : item.soon
                  ? 'cursor-not-allowed text-mute/70'
                  : 'text-ink-soft hover:bg-ink/[0.035] hover:text-ink',
            );

            const inner = (
              <>
                <item.icon
                  className={clsx('size-[15px]', activeItem ? 'text-accent' : 'text-mute group-hover:text-ink-soft')}
                />
                {item.label}
                {item.soon ? (
                  <span className="ml-auto rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-mute">
                    Soon
                  </span>
                ) : null}
              </>
            );

            if (item.soon) {
              return (
                <div key={item.href} className={className} aria-disabled="true" title="Arrives with the editor">
                  {inner}
                </div>
              );
            }

            return (
              <Link key={item.href} href={item.href} aria-current={activeItem ? 'page' : undefined} className={className}>
                {inner}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-1 border-t border-line pt-3">
          <div className="flex items-center gap-2.5 rounded-[9px] px-1.5 py-1.5">
            <Avatar name={me?.name ?? 'You'} color={me?.avatarColor} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-ink">{me?.name ?? '—'}</p>
              <p className="truncate text-[12px] text-mute">{me?.email}</p>
            </div>
            <button
              onClick={() => signOut.mutate()}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-mute transition hover:bg-ink/5 hover:text-ink"
            >
              <LogOut className="size-[14px]" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur-md md:px-7">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-medium text-ink">{active?.name ?? 'No workspace'}</span>
            {active ? (
              <span className="rounded-full border border-line px-2 py-0.5 text-[12px] font-medium uppercase tracking-wide text-mute">
                {ROLE_LABEL[active.role]}
              </span>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {me && !me.emailVerified ? (
              <span className="hidden rounded-full bg-amber/10 px-2.5 py-1 text-[12px] font-medium text-amber sm:block">
                Email not confirmed
              </span>
            ) : null}
            <Link
              href="/dashboard/proposals?new=1"
              aria-label="New proposal"
              title="New proposal"
              className="grid size-8 place-items-center rounded-full bg-accent text-paper md:hidden"
            >
              <Plus className="size-4" />
            </Link>
            <Link href="/dashboard/settings" className="md:hidden" aria-label="Settings">
              <Avatar name={me?.name ?? 'You'} color={me?.avatarColor} size={28} />
            </Link>
          </div>
        </header>

        <main
          className={clsx(
            'min-w-0 flex-1 px-4 pt-6 md:px-7 md:py-8',
            inEditor ? 'pb-0' : 'pb-24',
          )}
        >
          {children}
        </main>

        {/* Phones get the same destinations as the sidebar, thumb-height. */}
        <nav
          aria-label="Primary"
          className={clsx(
            'fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden',
            inEditor ? 'hidden' : 'flex',
          )}
        >
          {NAV.map((item) => {
            const current = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={clsx(
                  'flex flex-1 flex-col items-center gap-1 py-2.5 text-[12px] font-medium transition-colors',
                  current ? 'text-accent' : 'text-mute hover:text-ink',
                )}
              >
                <item.icon className="size-[19px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <NewWorkspaceModal open={newWorkspaceOpen} onClose={() => setNewWorkspaceOpen(false)} />
    </div>
  );
}

/* ------------------------------------------------------------ switcher */

function WorkspaceSwitcher({
  workspaces,
  active,
  onSelect,
  open,
  setOpen,
  onNew,
}: {
  workspaces: WorkspaceSummary[];
  active: WorkspaceSummary | null;
  onSelect: (ws: WorkspaceSummary) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  onNew: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-[10px] border border-line bg-white/70 px-2.5 py-2 text-left transition hover:border-mute/50"
      >
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-paper"
          style={{ background: active?.accentColor ?? '#B4432E' }}
        >
          <Building2 className="size-[14px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">
            {active?.name ?? 'Select workspace'}
          </span>
          <span className="block truncate text-[12px] text-mute">
            {workspaces.length} workspace{workspaces.length === 1 ? '' : 's'}
          </span>
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-mute" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-[12px] border border-line bg-paper p-1 shadow-lift"
        >
          <div className="max-h-[240px] overflow-y-auto">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                role="menuitem"
                onClick={() => onSelect(ws)}
                className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition hover:bg-ink/[0.045]"
              >
                <span className="size-5 shrink-0 rounded-[5px]" style={{ background: ws.accentColor }} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{ws.name}</span>
                {active?.id === ws.id ? <Check className="size-3.5 text-accent" /> : null}
              </button>
            ))}
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            role="menuitem"
            onClick={onNew}
            className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-[12.5px] font-medium text-accent transition hover:bg-accent/10"
          >
            <Plus className="size-3.5" />
            New workspace
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ new workspace */

function NewWorkspaceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { select } = useActiveWorkspace();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const create = useMutation({
    mutationFn: () => api<{ workspace: WorkspaceSummary }>('/workspaces', { method: 'POST', body: { name } }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      select(data.workspace);
      toast.push(`${data.workspace.name} is ready.`, 'success');
      setName('');
      onClose();
    },
    onError: (err) => setError((err as ApiError).message),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New workspace"
      description="Keep each client or team in its own space. You can move between them at any time."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" loading={create.isPending} onClick={() => create.mutate()} disabled={name.trim().length < 2}>
            Create workspace
          </Button>
        </>
      }
    >
      <Field label="Workspace name" htmlFor="ws-name" error={error}>
        <Input
          id="ws-name"
          autoFocus
          placeholder="Nordwell rebrand"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim().length >= 2) create.mutate();
          }}
        />
      </Field>
    </Modal>
  );
}
