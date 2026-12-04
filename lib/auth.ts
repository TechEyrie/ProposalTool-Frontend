'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { api, ApiError } from './api';
import type { MeResponse, WorkspaceSummary } from './types';
import { useUiStore } from './store';

export const ME_KEY = ['me'] as const;

export function useMe() {
  return useQuery<MeResponse, ApiError>({
    queryKey: ME_KEY,
    queryFn: () => api<MeResponse>('/me'),
    // A dropped request must not leave the workspace gate loading forever.
    retry: 2,
    retryDelay: (attempt) => 400 * (attempt + 1),
    staleTime: 20_000,
  });
}

export function useActiveWorkspace() {
  const { data } = useMe();
  const { activeWorkspaceId, setActiveWorkspace } = useUiStore();

  const workspaces = data?.workspaces ?? [];
  const active =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const select = useCallback(
    (ws: WorkspaceSummary) => setActiveWorkspace(ws.id),
    [setActiveWorkspace],
  );

  return { workspaces, active, select, me: data?.user ?? null };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: () => api<{ ok: true }>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      router.replace('/login');
    },
  });
}

export function useIsAuthed() {
  const { data, isPending, error } = useMe();
  return {
    user: data?.user ?? null,
    workspaces: data?.workspaces ?? [],
    isPending,
    isAuthed: Boolean(data?.user),
    isSignedOut: !isPending && Boolean(error),
  };
}
