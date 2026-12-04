'use client';

import { useEffect, useRef, useState } from 'react';
import { API_BASE } from '@/lib/api';

export type LiveViewer = { id: string; userId: string; name: string; color: string };

type RevisionEvent = { revision: number; actorId: string | null };

/**
 * Presence and revision notifications for one proposal.
 *
 * The server only says "who else is here" and "the revision moved"; deciding
 * what to do with unsaved work stays with the editor.
 */
export function useLiveProposal({
  workspaceId,
  proposalId,
  enabled,
  revision,
  onRevision,
}: {
  workspaceId?: string | null;
  proposalId: string;
  enabled: boolean;
  revision: number;
  onRevision: (event: RevisionEvent) => void;
}) {
  const [viewers, setViewers] = useState<LiveViewer[]>([]);
  const [connected, setConnected] = useState(false);

  const revisionRef = useRef(revision);
  const onRevisionRef = useRef(onRevision);
  const meRef = useRef<string | null>(null);
  revisionRef.current = revision;
  onRevisionRef.current = onRevision;

  useEffect(() => {
    if (!enabled || !workspaceId || !proposalId) return;

    const source = new EventSource(
      `${API_BASE}/api/workspaces/${workspaceId}/proposals/${proposalId}/live`,
      { withCredentials: true },
    );

    const onHello = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as { viewers?: LiveViewer[]; you?: { id: string } };
        meRef.current = data.you?.id ?? null;
        setViewers(data.viewers ?? []);
        setConnected(true);
      } catch {
        // A malformed frame is not worth tearing the stream down for.
      }
    };

    const onPresence = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as { viewers?: LiveViewer[] };
        setViewers(data.viewers ?? []);
      } catch {
        // ignored
      }
    };

    const onRevisionEvent = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as RevisionEvent;
        if (!data?.revision || data.revision === revisionRef.current) return;
        onRevisionRef.current(data);
      } catch {
        // ignored
      }
    };

    const onError = () => setConnected(false);

    source.addEventListener('hello', onHello);
    source.addEventListener('presence', onPresence);
    source.addEventListener('revision', onRevisionEvent);
    source.addEventListener('error', onError);

    return () => {
      source.removeEventListener('hello', onHello);
      source.removeEventListener('presence', onPresence);
      source.removeEventListener('revision', onRevisionEvent);
      source.removeEventListener('error', onError);
      source.close();
      setConnected(false);
      setViewers([]);
    };
  }, [enabled, workspaceId, proposalId]);

  // One badge per person: the same account can have several tabs open.
  const others = viewers.filter(
    (viewer, index) => viewer.userId !== meRef.current && viewers.findIndex((v) => v.userId === viewer.userId) === index,
  );
  return { viewers: others, connected };
}
