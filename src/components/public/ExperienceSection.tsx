import { useI18n } from '../../lib/i18n';
import type { ExperienceItem, LocalizedText } from '../../types/portfolio';

interface ExperienceSectionProps {
  experiences: ExperienceItem[];
  sectionLabel: LocalizedText;
  isAlt: boolean;
  sectionDomId: string;
  sectionNumber: string;
}

export function ExperienceSection({
  experiences,
  sectionLabel,
  isAlt,
  sectionDomId,
  sectionNumber,
}: ExperienceSectionProps) {
  const { pick, t } = useI18n();

  if (experiences.length === 0) return null;

  const kickerLabel = (pick(sectionLabel) || t('experience.defaultTitle')).toUpperCase();
  const work = experiences.filter((e) => e.type === 'experience');
  const education = experiences.filter((e) => e.type === 'education');

  const renderGroup = (title: string, items: ExperienceItem[]) => (
    <div>
      <div className="flex items-center justify-between border-b border-[var(--border-strong)] pb-3">
        <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
          {title}
        </h3>
        <span className="font-mono-index text-xs text-[var(--text-muted)]">
          {String(items.length).padStart(2, '0')}
        </span>
      </div>

      <div className="divide-y divide-[var(--border)]">
        {items.map((item) => {
          const endDate = pick(item.end_date) || t('experience.present');
          const description = pick(item.description);
          return (
            <div
              key={item.id}
              className="grid grid-cols-1 gap-3 py-7 md:grid-cols-12 md:gap-8"
            >
              <div className="font-mono-index text-xs text-[var(--text-muted)] md:col-span-3">
                <p>
                  {item.start_date} — {endDate}
                </p>
                {item.location && (
                  <p className="mt-1 text-[11px] uppercase">{item.location}</p>
                )}
              </div>
              <div className="md:col-span-9">
                <h4 className="font-display text-xl font-bold tracking-tight text-[var(--text)]">
                  {pick(item.role)}
                </h4>
                <p className="mt-0.5 text-sm font-medium text-[var(--text-muted)]">
                  {item.organization}
                </p>
                {description && (
                  <p className="mt-3 max-w-[64ch] text-sm leading-[1.75] text-[var(--text-muted)]">
                    {description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      id={sectionDomId}
      className={`scroll-mt-16 border-t border-[var(--border)] py-20 sm:py-28 ${
        isAlt ? 'bg-[var(--surface)]' : 'bg-[var(--bg)]'
      }`}
    >
      <div className="mx-auto max-w-6xl px-6">
        <p className="section-kicker">
          {sectionNumber} / {kickerLabel}
        </p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
          {t('experience.heading')}
        </h2>

        <div className="mt-14 space-y-16">
          {work.length > 0 && renderGroup(t('experience.workHeading'), work)}
          {education.length > 0 && renderGroup(t('experience.educationHeading'), education)}
        </div>
      </div>
    </section>
  );
}
