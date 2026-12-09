export type Role = 'owner' | 'admin' | 'editor' | 'viewer';

export type User = {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  emailVerified: boolean;
  createdAt: string;
};

import type { Theme } from './document/schema';

export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  role: Role;
  accentColor: string;
  plan: string;
  ownerId: string;
  createdAt: string;
  /** Branding applied to documents created from now on. */
  defaults?: { theme?: Partial<Theme> | null } | null;
};

export type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: Role;
  joinedAt: string;
};

export type Invite = {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
  expiresAt: string;
};

export type SessionInfo = {
  id: string;
  current: boolean;
  userAgent: string;
  ip: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
};

export type MeResponse = { user: User; workspaces: WorkspaceSummary[] };

export type WorkspaceDetail = {
  workspace: WorkspaceSummary;
  members: Member[];
  invites: Invite[];
};

export type InvitePreview =
  | { valid: false }
  | {
      valid: true;
      workspaceName: string;
      role: Role;
      email: string;
      invitedBy: string;
      expiresAt: string;
    };

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const ROLE_HINT: Record<Role, string> = {
  owner: 'Full control, including deleting the workspace.',
  admin: 'Manage members, invites and workspace settings.',
  editor: 'Create and edit proposals.',
  viewer: 'Read-only access to proposals.',
};
