'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Laptop, LogOut, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PasswordInput,
  SectionHeading,
  Spinner,
  describeUserAgent,
  relativeTime,
  useToast,
} from '@/components/ui';
import { API_BASE, api, ApiError, uploadFont } from '@/lib/api';
import { ME_KEY, useActiveWorkspace, useSignOut } from '@/lib/auth';
import type { SessionInfo, User } from '@/lib/types';
import { useWorkspaceFonts } from '@/lib/use-workspace-fonts';
import { FONT_KEYS, FONT_LABEL, fontStack } from '@/lib/document/style';
import { PRESET_LABEL, type FontKey, type ThemePreset } from '@/lib/document/schema';

const SWATCHES = ['#B4432E', '#3E5C76', '#6B4E8F', '#2F6B57', '#8A6A2F', '#7A3B4A', '#17181B'];

export default function SettingsPage() {
  const { me, active } = useActiveWorkspace();
  const canManage = active?.role === 'owner' || active?.role === 'admin';
  const defaultsTheme = active?.defaults?.theme ?? null;
  const [preset, setPreset] = useState<ThemePreset>('slate');
  const [accent, setAccent] = useState('#B4432E');
  const [footerLabel, setFooterLabel] = useState('');
  const [pageNumbers, setPageNumbers] = useState(true);
  const [headingFont, setHeadingFont] = useState('');
  const [bodyFont, setBodyFont] = useState('');
  const [baseSize, setBaseSize] = useState('');
  const fonts = useWorkspaceFonts(active?.id);
  const fontInput = useRef<HTMLInputElement>(null);
  const [fontBusy, setFontBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const toast = useToast();

  /** Downloads the whole workspace as one JSON file, named by the server. */
  async function exportWorkspace() {
    if (!active) return;
    setExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/workspaces/${active.id}/export`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? 'That export failed.');
      }
      const blob = await res.blob();
      const header = res.headers.get('Content-Disposition') ?? '';
      const match = header.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = match?.[1] ?? 'workspace-export.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.push('Export downloaded.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'That export failed.', 'error');
    } finally {
      setExporting(false);
    }
  }

  const [name, setName] = useState(me?.name ?? '');
  const [color, setColor] = useState(me?.avatarColor ?? SWATCHES[0]);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    if (me) {
      setName(me.name);
      setColor(me.avatarColor);
    }
  }, [me?.id, me?.name, me?.avatarColor, me]);

  const saveProfile = useMutation({
    mutationFn: () => api<{ user: User }>('/me', { method: 'PATCH', body: { name, avatarColor: color } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      toast.push('Profile saved.', 'success');
    },
    onError: (err) => setProfileError((err as ApiError).message),
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const changePassword = useMutation({
    mutationFn: () =>
      api('/me/password', { method: 'POST', body: { currentPassword, newPassword } }),
    onSuccess: async () => {
      setCurrentPassword('');
      setNewPassword('');
      setPasswordErrors({});
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
      toast.push('Password updated. Other devices were signed out.', 'success');
    },
    onError: (err) => {
      const apiErr = err as ApiError;
      setPasswordErrors(apiErr.fields ?? {});
      if (Object.keys(apiErr.fields ?? {}).length === 0) {
        toast.push(apiErr.message, 'error');
      }
    },
  });

  useEffect(() => {
    setPreset((defaultsTheme?.preset as ThemePreset) ?? 'slate');
    setAccent(defaultsTheme?.accent ?? active?.accentColor ?? '#B4432E');
    setFooterLabel(defaultsTheme?.footerLabel ?? '');
    setPageNumbers(defaultsTheme?.pageNumbers ?? true);
    setHeadingFont(defaultsTheme?.typography?.headingFont ?? '');
    setBodyFont(defaultsTheme?.typography?.bodyFont ?? '');
    setBaseSize(
      typeof defaultsTheme?.typography?.baseSize === 'number'
        ? String(defaultsTheme.typography.baseSize)
        : '',
    );
  }, [active?.accentColor, active?.id, defaultsTheme]);

  const saveDefaults = useMutation({
    mutationFn: () =>
      api(`/workspaces/${active!.id}`, {
        method: 'PATCH',
        body: {
          defaults: {
            theme: {
              preset,
              accent,
              pageNumbers,
              footerLabel,
              typography: {
                ...(headingFont ? { headingFont } : {}),
                ...(bodyFont ? { bodyFont } : {}),
                ...(baseSize ? { baseSize: Number(baseSize) } : {}),
              },
            },
          },
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      toast.push('Document defaults saved.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  async function handleFontFile(file: File | undefined) {
    if (!file || !active) return;
    setFontBusy(true);
    try {
      await uploadFont(active.id, file);
      await fonts.refetch();
      toast.push('Font added to the workspace.', 'success');
    } catch (err) {
      toast.push((err as ApiError).message, 'error');
    } finally {
      setFontBusy(false);
      if (fontInput.current) fontInput.current.value = '';
    }
  }

  const removeFont = useMutation({
    mutationFn: (fontId: string) =>
      api(`/workspaces/${active!.id}/fonts/${fontId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await fonts.refetch();
      toast.push('Font removed.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const sessions = useQuery<{ sessions: SessionInfo[] }, ApiError>({
    queryKey: ['sessions'],
    queryFn: () => api<{ sessions: SessionInfo[] }>('/me/sessions'),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api(`/me/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await sessions.refetch();
      toast.push('Device signed out.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  const revokeOthers = useMutation({
    mutationFn: () => api<{ revoked: number }>('/me/sessions', { method: 'DELETE' }),
    onSuccess: async () => {
      await sessions.refetch();
      toast.push('Other devices signed out.', 'success');
    },
    onError: (err) => toast.push((err as ApiError).message, 'error'),
  });

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <div>
        <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-mute">Account</p>
        <h1 className="mt-1.5 font-display text-[30px] leading-tight text-ink">Settings</h1>
        <p className="mt-1 text-[13.5px] text-ink-soft">Your profile, password and signed-in devices.</p>
      </div>

      <Card className="p-5">
        <SectionHeading title="Profile" description="How your name appears to the rest of the workspace." />
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="flex items-center gap-3 sm:w-[180px] sm:flex-col sm:items-start">
            <Avatar name={name || 'You'} color={color} size={56} />
            <div className="flex flex-wrap gap-1.5">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  onClick={() => setColor(swatch)}
                  aria-label={`Use ${swatch}`}
                  className="size-5 rounded-full ring-offset-2 transition hover:scale-110"
                  style={{
                    background: swatch,
                    boxShadow: color === swatch ? '0 0 0 2px #FBF9F5, 0 0 0 3.5px #B4432E' : 'none',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-3">
            <Field label="Name" htmlFor="profile-name" error={profileError}>
              <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email" htmlFor="profile-email" hint={me?.emailVerified ? 'Confirmed' : 'Not confirmed'}>
              <Input id="profile-email" value={me?.email ?? ''} disabled />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {!me?.emailVerified ? (
                <Badge tone="amber" className="min-w-0 whitespace-normal text-left">
                  Confirm your email to secure the account
                </Badge>
              ) : (
                <span className="flex items-center gap-1.5 text-[12px] text-sage">
                  <ShieldCheck className="size-3.5" />
                  Email confirmed
                </span>
              )}
              <Button
                size="sm"
                className="ml-auto shrink-0 whitespace-nowrap"
                loading={saveProfile.isPending}
                onClick={() => saveProfile.mutate()}
              >
                Save changes
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <SectionHeading title="Password" description="Changing it signs other devices out." />
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            changePassword.mutate();
          }}
        >
          <Field label="Current password" htmlFor="current-password" error={passwordErrors.currentPassword}>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>
          <Field
            label="New password"
            htmlFor="new-password"
            error={passwordErrors.newPassword}
            hint="10+ characters"
          >
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2 flex justify-end">
            <Button
              size="sm"
              type="submit"
              loading={changePassword.isPending}
              disabled={!currentPassword || newPassword.length < 10}
            >
              Update password
            </Button>
          </div>
        </form>
      </Card>

      {canManage ? (
        <Card className="p-5">
          <SectionHeading
            title="Document defaults"
            description="Branding for new proposals. Templates keep their own palette unless they use Slate; typography and the footer apply everywhere."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Page preset" htmlFor="defaults-preset">
              <select
                id="defaults-preset"
                value={preset}
                onChange={(event) => setPreset(event.target.value as ThemePreset)}
                className="h-9 w-full rounded-[7px] border border-line bg-white px-2 text-[12.5px] text-ink"
              >
                {(Object.keys(PRESET_LABEL) as ThemePreset[]).map((key) => (
                  <option key={key} value={key}>
                    {PRESET_LABEL[key]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Accent" htmlFor="defaults-accent" hint="Hex">
              <span className="flex items-center gap-2">
                <input
                  id="defaults-accent"
                  type="color"
                  value={accent}
                  onChange={(event) => setAccent(event.target.value)}
                  className="size-8 cursor-pointer rounded-[5px] border border-line bg-white p-0.5"
                />
                <Input
                  value={accent}
                  onChange={(event) => setAccent(event.target.value)}
                  className="font-mono text-[12px]"
                />
              </span>
            </Field>
            <Field label="Footer label" htmlFor="defaults-footer" hint="Optional">
              <Input
                id="defaults-footer"
                value={footerLabel}
                onChange={(event) => setFooterLabel(event.target.value)}
                placeholder="TechEyrie · techEyrie.com"
              />
            </Field>
            <div className="flex items-end">
              <label className="flex items-center gap-2 pb-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={pageNumbers}
                  onChange={(event) => setPageNumbers(event.target.checked)}
                  className="accent-accent"
                />
                Show page numbers
              </label>
            </div>
            <Field label="Heading font" htmlFor="defaults-heading">
              <select
                id="defaults-heading"
                value={headingFont}
                onChange={(event) => setHeadingFont(event.target.value)}
                className="h-9 w-full rounded-[7px] border border-line bg-white px-2 text-[12.5px] text-ink"
              >
                <option value="">Preset</option>
                {FONT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {FONT_LABEL[key]}
                  </option>
                ))}
                {fonts.fonts.map((font) => (
                  <option key={font.key} value={font.key}>
                    {font.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Body font" htmlFor="defaults-body">
              <select
                id="defaults-body"
                value={bodyFont}
                onChange={(event) => setBodyFont(event.target.value)}
                className="h-9 w-full rounded-[7px] border border-line bg-white px-2 text-[12.5px] text-ink"
              >
                <option value="">Preset</option>
                {FONT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {FONT_LABEL[key]}
                  </option>
                ))}
                {fonts.fonts.map((font) => (
                  <option key={font.key} value={font.key}>
                    {font.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Body size" htmlFor="defaults-size" hint="Points">
              <Input
                id="defaults-size"
                type="number"
                min={8}
                max={16}
                step={0.5}
                value={baseSize}
                onChange={(event) => setBaseSize(event.target.value)}
                placeholder="10.5"
              />
            </Field>
            <div className="sm:col-span-2 flex items-center justify-between">
              <p className="text-[12px] text-mute">
                Applied when a proposal is created from a template, the guided form or a client intake.
              </p>
              <Button size="sm" loading={saveDefaults.isPending} onClick={() => saveDefaults.mutate()}>
                Save defaults
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {canManage ? (
        <Card className="p-5">
          <SectionHeading
            title="Export workspace data"
            description="Download every proposal, template and form answer as one JSON file. Share links and client names stay out; this is a backup, not a client report."
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<Download className="size-3.5" />}
                loading={exporting}
                onClick={() => exportWorkspace()}
              >
                Download JSON
              </Button>
            }
          />
        </Card>
      ) : null}

      {canManage ? (
        <Card className="p-5">
          <SectionHeading
            title="Custom fonts"
            description="Upload the WOFF2, WOFF, TTF or OTF faces your studio is licensed to use. They appear in every font picker here."
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<Upload className="size-3.5" />}
                loading={fontBusy}
                onClick={() => fontInput.current?.click()}
              >
                Upload font
              </Button>
            }
          />
          <input
            ref={fontInput}
            type="file"
            accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
            className="hidden"
            onChange={(event) => handleFontFile(event.target.files?.[0])}
          />
          <div className="mt-4 space-y-2">
            {fonts.fonts.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-line px-3 py-4 text-[12.5px] text-mute">
                No custom fonts yet. Presets stay available either way.
              </p>
            ) : (
              fonts.fonts.map((font) => (
                <div
                  key={font.id}
                  className="flex items-center gap-3 rounded-[10px] border border-line bg-white/60 px-3 py-2"
                >
                  <span
                    className="min-w-0 flex-1 truncate text-[15px] text-ink"
                    style={{ fontFamily: fontStack(font.key as FontKey) }}
                  >
                    {font.name}
                  </span>
                  <span className="text-[12px] uppercase text-mute">
                    {font.mime.replace('font/', '')} · {Math.max(1, Math.round(font.size / 1024))} KB
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete ${font.name}`}
                    title="Delete font"
                    onClick={() => removeFont.mutate(font.id)}
                    className="grid size-7 place-items-center rounded-[5px] text-mute hover:bg-[#fbeeea] hover:text-[#8f3220]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>
      ) : null}

      <Card className="p-5">
        <SectionHeading
          title="Signed-in devices"
          description="Revoke anything you do not recognise."
          action={
            <Button
              size="sm"
              variant="secondary"
              loading={revokeOthers.isPending}
              onClick={() => revokeOthers.mutate()}
            >
              Sign out everywhere else
            </Button>
          }
        />

        <div className="mt-4 space-y-2">
          {sessions.isPending ? (
            <div className="flex justify-center py-6">
              <Spinner className="text-mute" />
            </div>
          ) : (sessions.data?.sessions.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Laptop className="size-5" />}
              title="No active sessions"
              description="Sign in again to see your devices here."
            />
          ) : (
            sessions.data?.sessions.map((session) => (
              <div
                key={session.id}
                className="flex items-center gap-3 rounded-[10px] border border-line bg-white/60 px-3 py-2.5"
              >
                <Laptop className="size-4 shrink-0 text-mute" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-[12.5px] font-medium text-ink">
                    {describeUserAgent(session.userAgent)}
                    {session.current ? <Badge tone="sage">This device</Badge> : null}
                  </p>
                  <p className="text-[12px] text-mute">
                    {session.ip || 'unknown ip'} · active {relativeTime(session.lastUsedAt)}
                  </p>
                </div>
                {!session.current ? (
                  <button
                    onClick={() => revoke.mutate(session.id)}
                    className="rounded-md p-1.5 text-mute transition hover:bg-[#fbeeea] hover:text-[#8f3220]"
                    aria-label="Revoke session"
                  >
                    <LogOut className="size-3.5" />
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-[14px] font-medium text-ink">Sign out of this device</p>
          <p className="mt-0.5 text-[12.5px] text-mute">Your work stays saved in the workspace.</p>
        </div>
        <Button variant="secondary" size="sm" loading={signOut.isPending} onClick={() => signOut.mutate()}>
          Sign out
        </Button>
      </Card>
    </div>
  );
}
