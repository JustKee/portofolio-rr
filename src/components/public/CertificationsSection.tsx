import { ArrowUpRight } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { safeUrl } from '../../lib/url';
import type { Certification, LocalizedText } from '../../types/portfolio';

interface CertificationsSectionProps {
  certifications: Certification[];
  sectionLabel: LocalizedText;
  isAlt: boolean;
  sectionDomId: string;
  sectionNumber: string;
}

export function CertificationsSection({
  certifications,
  sectionLabel,
  isAlt,
  sectionDomId,
  sectionNumber,
}: CertificationsSectionProps) {
  const { pick, t } = useI18n();

  if (certifications.length === 0) return null;

  const kickerLabel = (pick(sectionLabel) || t('certifications.defaultTitle')).toUpperCase();

  return (
    <section
      id={sectionDomId}
      className={`scroll-mt-16 border-t border-[var(--border)] py-20 sm:py-28 ${
        isAlt ? 'bg-[var(--surface)]' : 'bg-[var(--bg)]'
      }`}
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="section-kicker">
              {sectionNumber} / {kickerLabel}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
              {t('certifications.heading')}
            </h2>
          </div>
          <span className="font-mono-index text-xs text-[var(--text-muted)]">
            {String(certifications.length).padStart(2, '0')}
          </span>
        </div>

        <div className="grid grid-cols-1 border-l border-[var(--border)] md:grid-cols-3">
          {certifications.map((cert, idx) => {
            const href = safeUrl(cert.credential_url);
            const title = pick(cert.title);
            const notes = pick(cert.notes);
            return (
              <article
                key={cert.id}
                className="group flex h-full flex-col justify-between border-r border-b border-[var(--border)] p-6 transition-colors duration-150 hover:border-b-[#FFD400]"
              >
                <div>
                  <div className="flex items-center justify-between font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
                    <span>
                      {String(idx + 1).padStart(2, '0')} / {cert.issuer}
                    </span>
                    <span>{cert.issue_date}</span>
                  </div>
                  <h3 className="mt-4 font-display text-lg leading-snug font-bold tracking-tight text-[var(--text)]">
                    {title}
                  </h3>
                  {notes && (
                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
                      {notes}
                    </p>
                  )}
                </div>

                <div className="mt-8 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4 font-mono-index text-[11px]">
                  <span className="truncate text-[var(--text-muted)]">
                    {cert.credential_id ? `${t('certifications.credentialId')}: ${cert.credential_id}` : 'ACTIVE'}
                  </span>
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="editorial-link shrink-0 uppercase text-[var(--text)]"
                    >
                      <span>{t('certifications.verify')}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        strokeWidth={1.75}
                      />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
