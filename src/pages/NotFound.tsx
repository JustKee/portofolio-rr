import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18n';

export function NotFound() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--bg)] px-6 py-12 text-[var(--text)]">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-[var(--border)] pb-5">
        <Link
          to="/"
          className="font-display text-sm font-bold tracking-tight text-[var(--text)]"
        >
          INDEX
        </Link>
        <span className="section-kicker">STATUS / {t('notFound.code')}</span>
      </div>

      <main className="mx-auto w-full max-w-6xl py-20">
        <p className="section-kicker">{t('notFound.kicker')}</p>
        <h1 className="mt-4 font-display text-[clamp(4.5rem,16vw,12rem)] leading-[0.88] font-extrabold tracking-tighter text-[var(--text)] tabular-nums">
          {t('notFound.code')}
          <span className="yellow-marker">.</span>
        </h1>
        <p className="mt-6 font-display text-xl font-bold tracking-tight text-[var(--text)]">
          {t('notFound.heading')}
        </p>
        <p className="mt-3 max-w-md text-base leading-relaxed text-[var(--text-muted)]">
          {t('notFound.description')}
        </p>
        <Link
          to="/"
          className="mt-10 inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[var(--black)] bg-[#FFD400] px-6 py-3 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity duration-150 hover:opacity-90"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          <span>{t('notFound.backHome')}</span>
        </Link>
      </main>

      <div className="mx-auto w-full max-w-6xl border-t border-[var(--border)] pt-5">
        <p className="font-mono-index text-xs text-[var(--text-muted)]">
          HTTP 404 — NOT FOUND
        </p>
      </div>
    </div>
  );
}
