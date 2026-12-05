import { useState } from 'react';
import { safeUrl } from '../lib/url';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  fallbackLabel?: string;
  className?: string;
  containerClassName?: string;
  loading?: 'lazy' | 'eager';
  variant?: 'portrait' | 'card';
  grayscale?: boolean;
}

export function SafeImage({
  src,
  alt,
  fallbackLabel,
  className = 'h-full w-full object-cover',
  containerClassName = '',
  loading = 'lazy',
  variant = 'card',
  grayscale = true,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = safeUrl(src);

  if (!resolvedSrc || failed) {
    const initials = (fallbackLabel || alt || 'MO')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[var(--surface)] text-[var(--text-muted)] select-none ${containerClassName}`}
      >
        <div className="flex flex-col items-center gap-2 px-4 text-center">
          <span
            className={
              variant === 'portrait'
                ? 'font-display text-5xl font-bold tracking-tight text-[var(--text)]'
                : 'font-mono-index text-xs tracking-widest uppercase text-[var(--text-muted)]'
            }
          >
            {variant === 'portrait' ? initials : fallbackLabel || alt}
          </span>
          {variant === 'card' && (
            <span className="h-px w-8 bg-[var(--yellow)]" aria-hidden="true" />
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${grayscale ? 'editorial-img' : ''} ${className}`.trim()}
    />
  );
}
