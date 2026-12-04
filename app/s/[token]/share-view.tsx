'use client';

import { useEffect, useState } from 'react';
import { Download, FileWarning } from 'lucide-react';
import { Button, Spinner, useToast } from '@/components/ui';
import { DocPages, type CanvasActions } from '@/components/document/doc-pages';
import type { PatchFn } from '@/components/document/block-view';
import { API_BASE } from '@/lib/api';
import { exportDocToPdf } from '@/lib/document/export';
import type { Doc } from '@/lib/document/schema';

type SharedPayload = {
  title: string;
  client: string;
  doc: Doc;
  revision: number;
  updatedAt: string;
  studio: { name: string };
  expiresAt: string | null;
};

const NO_PATCH: PatchFn = () => {};
const NO_ACTIONS: CanvasActions = {
  onInsertAfter: () => {},
  onMove: () => {},
  onDuplicate: () => {},
  onDelete: () => {},
};

export function ShareView({ token }: { token: string }) {
  const toast = useToast();
  const [state, setState] = useState<{ status: 'loading' | 'error' | 'ready'; data?: SharedPayload }>({
    status: 'loading',
  });
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/public/shares/${encodeURIComponent(token)}`, {
          credentials: 'omit',
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('unavailable');
        const data = (await res.json()) as SharedPayload;
        if (!cancelled) setState({ status: 'ready', data });
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleExport(title: string) {
    setExporting(true);
    try {
      const result = await exportDocToPdf({ title });
      if (!result.ok) {
        toast.push(result.reason, 'error');
        return;
      }
      toast.push('Print dialog opened — choose "Save as PDF".', 'success');
    } finally {
      setExporting(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="text-mute" />
      </div>
    );
  }

  if (state.status === 'error' || !state.data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <FileWarning className="size-8 text-mute" />
        <p className="mt-3 font-display text-[24px] text-ink">This link is not available</p>
        <p className="mt-2 text-[13px] leading-relaxed text-mute">
          It may have expired, been revoked by the sender, or the proposal was archived. Ask whoever shared it for a
          fresh link.
        </p>
      </div>
    );
  }

  const { data } = state;
  const updated = new Date(data.updatedAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="min-h-dvh bg-desk/40">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{data.title}</p>
            <p className="mt-0.5 truncate text-[11.5px] text-mute">
              {[data.client, data.studio.name, `updated ${updated}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="hidden rounded-full border border-line px-2 py-0.5 text-[10.5px] uppercase tracking-wide text-mute sm:inline">
            Read only
          </span>
          <Button
            size="sm"
            loading={exporting}
            onClick={() => handleExport(data.title || 'Proposal')}
            icon={<Download className="size-3.5" />}
          >
            Print / PDF
          </Button>
        </div>
      </header>

      <main className="mx-auto w-fit px-4 py-8">
        <DocPages doc={data.doc} editing={false} zoom={0.82} onPatch={NO_PATCH} actions={NO_ACTIONS} />
        <p className="mt-5 text-center text-[11px] text-mute">
          Shared by {data.studio.name || 'a Proposal Studio workspace'} · view only
        </p>
      </main>
    </div>
  );
}
