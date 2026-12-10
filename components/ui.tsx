'use client';

import clsx from 'clsx';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CircleAlert, Eye, EyeOff, Info, X } from 'lucide-react';

/**
 * A small question mark with a short explanation. It opens on hover and on
 * keyboard focus, so a mouse is never required.
 */
export function HelpTip({
  children,
  label = 'Help',
  side = 'bottom',
}: {
  children: ReactNode;
  label?: string;
  side?: 'bottom' | 'right';
}) {
  return (
    <span className="group/help relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        className="ml-1 grid size-4 shrink-0 place-items-center rounded-full border border-line bg-white/60 text-[9.5px] font-semibold text-mute transition hover:border-mute/60 hover:text-ink"
      >
        ?
      </button>
      <span
        role="tooltip"
        className={clsx(
          'pointer-events-none absolute z-50 w-56 rounded-[8px] border border-line bg-paper px-2.5 py-2 text-left text-[11.5px] font-normal leading-snug text-ink-soft opacity-0 shadow-lift transition-opacity duration-150 group-hover/help:opacity-100 group-focus-within/help:opacity-100',
          side === 'right'
            ? 'left-[calc(100%+6px)] top-1/2 -translate-y-1/2'
            : 'left-0 top-[calc(100%+6px)]',
        )}
      >
        {children}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-paper hover:bg-accent-hover shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_6px_16px_-8px_rgba(180,67,46,0.7)]',
  secondary: 'bg-paper text-ink border border-line hover:border-mute/60 hover:bg-white',
  ghost: 'text-ink-soft hover:text-ink hover:bg-ink/5',
  danger: 'bg-[#8f2b1f] text-paper hover:bg-[#7a241a]',
  dark: 'bg-ink text-paper hover:bg-[#26282d]',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-[8px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[10px]',
  lg: 'h-12 px-6 text-[15px] gap-2.5 rounded-[12px]',
};

/** The button's look, for the places that must render a link instead. */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
): string {
  return clsx(
    'inline-flex select-none items-center justify-center font-medium transition-all duration-150',
    'active:translate-y-[0.5px]',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className,
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={clsx(
        buttonClass(variant, size, className),
        'disabled:cursor-not-allowed disabled:opacity-55',
      )}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ Spinner */

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        'inline-block size-4 animate-spin rounded-full border-[1.5px] border-current border-t-transparent opacity-70',
        className,
      )}
      aria-hidden
    />
  );
}

/* ------------------------------------------------------------------ Fields */

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
};

export function Field({ label, hint, error, children, htmlFor }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        {hint && !error ? <span className="text-[12.5px] text-mute">{hint}</span> : null}
      </div>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-1.5 text-[12.5px] text-[#9c3724]"
          >
            <CircleAlert className="size-3.5 shrink-0" />
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const inputClass =
  'w-full rounded-[10px] border border-line bg-white/70 px-3.5 py-2.5 text-[14.5px] text-ink placeholder:text-mute/80 ' +
  'transition-all duration-150 hover:border-mute/50 focus:border-accent/70 focus:bg-white focus:outline-none ' +
  'focus:ring-4 focus:ring-accent/10 disabled:opacity-60';

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={clsx(inputClass, props.className)} />;
}

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Same field as Input, with a show/hide toggle for the value. */
export function PasswordInput({ className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={clsx(inputClass, 'pr-11', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-[10px] text-mute transition-colors hover:text-ink"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={clsx(
        inputClass,
        'cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 12 12\'%3E%3Cpath d=\'M3 4.5 6 7.5 9 4.5\' stroke=\'%238A8275\' stroke-width=\'1.4\' fill=\'none\' stroke-linecap=\'round\'/%3E%3C/svg%3E")] bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-8',
        props.className,
      )}
    />
  );
}

/* ------------------------------------------------------------------ Surfaces */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={clsx(
        'rounded-[16px] border border-line bg-paper/90 shadow-[0_1px_2px_rgba(23,24,27,0.03)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'sage' | 'amber';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-ink/[0.055] text-ink-soft',
    accent: 'bg-accent-soft text-[#8f3220]',
    sage: 'bg-sage/10 text-sage',
    amber: 'bg-amber/10 text-amber',
  } as const;
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium tracking-wide',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({
  name,
  color = '#B4432E',
  size = 32,
  className,
}: {
  name: string;
  color?: string;
  size?: number;
  className?: string;
}) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium text-paper ring-1 ring-black/5',
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(150deg, ${color}, ${shade(color, -18)})`,
        fontSize: size * 0.36,
      }}
      aria-hidden
    >
      {initials || '?'}
    </span>
  );
}

function shade(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-mute">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ Modal */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
}) {
  // Escape is the expected way out of a dialog; without it keyboard users are
  // stranded until they find the close button.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={clsx(
              // A tall dialog must scroll, not push its footer off the screen.
              'relative flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-[18px] border border-line bg-paper p-6 shadow-paper',
              size === 'lg' ? 'max-w-[780px]' : 'max-w-[440px]',
            )}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h3>
                {description ? <p className="mt-1 text-[13px] leading-relaxed text-mute">{description}</p> : null}
              </div>
              <button
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 text-mute transition hover:bg-ink/5 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
            {footer ? (
              <div className="mt-4 flex shrink-0 justify-end gap-2 border-t border-line/60 pt-4">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ Toast */

type Toast = { id: number; message: string; tone: 'success' | 'error' | 'info' };
type ToastContextValue = { push: (message: string, tone?: Toast['tone']) => void };

const ToastContext = createContext<ToastContextValue>({ push: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={clsx(
                'pointer-events-auto flex items-start gap-2.5 rounded-[12px] border px-3.5 py-3 text-[13px] shadow-lift backdrop-blur',
                toast.tone === 'error'
                  ? 'border-[#e3bdb4] bg-[#fbeeea] text-[#8f3220]'
                  : toast.tone === 'success'
                    ? 'border-[#bfd8cb] bg-[#eef6f0] text-sage'
                    : 'border-line bg-paper text-ink',
              )}
            >
              {toast.tone === 'success' ? (
                <Check className="mt-px size-4 shrink-0" />
              ) : toast.tone === 'error' ? (
                <CircleAlert className="mt-px size-4 shrink-0" />
              ) : (
                <Info className="mt-px size-4 shrink-0" />
              )}
              <span className="leading-snug">{toast.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* ------------------------------------------------------------------ Misc */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-[14px] border border-dashed border-line px-6 py-10 text-center">
      {icon ? <div className="mb-3 text-mute">{icon}</div> : null}
      <p className="text-[14px] font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-[34ch] text-[13px] leading-relaxed text-mute">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function relativeTime(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function describeUserAgent(ua: string): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Safari\//.test(ua) && !/Chrome/.test(ua)
        ? 'Safari'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}
