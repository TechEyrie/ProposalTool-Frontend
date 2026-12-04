import clsx from 'clsx';

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden
    >
      <rect x="4" y="2.5" width="21" height="27" rx="4" fill="currentColor" opacity="0.1" />
      <path
        d="M9 2.5h11.5L27 9v16.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6.5a4 4 0 0 1 4-4Z"
        fill="currentColor"
      />
      <path d="M20.5 2.5 27 9h-4.5a2 2 0 0 1-2-2V2.5Z" fill="currentColor" opacity="0.55" />
      <path
        d="M11 14h11M11 18h11M11 22h6.5"
        stroke="#FBF9F5"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.92"
      />
    </svg>
  );
}

export function Wordmark({ className, tone = 'ink' }: { className?: string; tone?: 'ink' | 'paper' }) {
  return (
    <span className={clsx('flex items-center gap-2', className)}>
      <BrandMark size={26} className="text-accent" />
      <span
        className={clsx(
          'text-[15px] font-semibold tracking-[-0.015em]',
          tone === 'ink' ? 'text-ink' : 'text-paper',
        )}
      >
        Proposal<span className="text-mute"> Studio</span>
      </span>
    </span>
  );
}
