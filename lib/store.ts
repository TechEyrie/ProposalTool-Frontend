'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type UiState = {
  activeWorkspaceId: string | null;
  setActiveWorkspace: (id: string | null) => void;
  chatWidth: number;
  setChatWidth: (width: number) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),
      chatWidth: 400,
      setChatWidth: (width) => set({ chatWidth: Math.min(Math.max(width, 320), 620) }),
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: 'ps-ui' },
  ),
);
