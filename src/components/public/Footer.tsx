import { ArrowUp } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import type { SectionConfig } from '../../types/portfolio';

interface FooterProps {
  brandName: string;
  sections: SectionConfig[];
  lastPublishedAt?: string;
  isPreview?: boolean;
}

export function Footer({
  brandName,
  sections,
  lastPublishedAt,
  isPreview = false,
}: FooterProps) {
  const { pick, t, formatDate } = useI18n();
  const year = new Date().getFullYear();
  const visible = sections.filter((s) => s.visible && s.id !== 'hero').slice(0, 5);

  const scrollTop = () => {
    const el = document.getElementById(isPreview ? 'preview-hero' : 'hero');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)] py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center">
        <div className="font-mono-index text-xs text-[var(--text-muted)]">
          <p>
            &copy; {year} {brandName.toUpperCase()}
          </p>
          {lastPublishedAt && (
            <p className="mt-1 text-[10px] uppercase">
              {t('footer.updated')} {formatDate(lastPublishedAt, { year: 'numeric', month: 'short' })}
            </p>
          )}
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6">
          {visible.map((section) => (
            <a
              key={section.id}
              href={`#${isPreview ? `preview-${section.id}` : section.id}`}
              className="editorial-link font-mono-index text-xs uppercase text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              {pick(section.label)}
            </a>
          ))}
        </nav>

        <button
          type="button"
          onClick={scrollTop}
          aria-label={t('footer.backToTop')}
          className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-[var(--border)] px-3 font-mono-index text-[11px] uppercase text-[var(--text)] transition-colors duration-150 hover:border-[#FFD400]"
        >
          <span>{t('footer.backToTop')}</span>
          <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </footer>
  );
}
