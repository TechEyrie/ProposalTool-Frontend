'use client';

import { useQuery } from '@tanstack/react-query';
import { api, type ApiError, type WorkspaceFontInfo } from './api';

/**
 * The fonts a workspace has uploaded, for font pickers. Rendering does not
 * depend on this list: documents carry `custom:<id>` keys and DocPages emits
 * the matching @font-face rules.
 */
export function useWorkspaceFonts(workspaceId?: string) {
  const query = useQuery<{ fonts: WorkspaceFontInfo[] }, ApiError>({
    queryKey: ['workspace-fonts', workspaceId],
    queryFn: () => api(`/workspaces/${workspaceId}/fonts`),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });

  return {
    fonts: query.data?.fonts ?? [],
    isLoading: query.isPending,
    refetch: query.refetch,
  };
}
