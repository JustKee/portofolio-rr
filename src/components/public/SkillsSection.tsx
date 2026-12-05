import { useI18n } from '../../lib/i18n';
import { getLucideIcon } from '../../lib/icons';
import type { LocalizedText, Skill } from '../../types/portfolio';

interface SkillsSectionProps {
  skills: Skill[];
  sectionLabel: LocalizedText;
  isAlt: boolean;
  sectionDomId: string;
  sectionNumber: string;
}

export function SkillsSection({
  skills,
  sectionLabel,
  isAlt,
  sectionDomId,
  sectionNumber,
}: SkillsSectionProps) {
  const { pick, t, formatNumber } = useI18n();

  if (skills.length === 0) return null;

  const kickerLabel = (pick(sectionLabel) || t('skills.defaultTitle')).toUpperCase();

  const grouped = skills.reduce<Record<string, Skill[]>>((acc, skill) => {
    const cat = pick(skill.category) || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(skill);
    return acc;
  }, {});

  const categories = Object.keys(grouped);

  return (
    <section
      id={sectionDomId}
      className={`scroll-mt-16 border-t border-[var(--border)] py-20 sm:py-28 ${
        isAlt ? 'bg-[var(--surface)]' : 'bg-[var(--bg)]'
      }`}
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="section-kicker">
              {sectionNumber} / {kickerLabel}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
              {t('skills.heading')}
            </h2>
          </div>
          <p className="font-mono-index text-xs uppercase text-[var(--text-muted)]">
            {formatNumber(skills.length)} {t('skills.capabilities')}
          </p>
        </div>

        <div className="grid grid-cols-1 border-l border-[var(--border)] md:grid-cols-2">
          {categories.map((category, catIdx) => (
            <div
              key={category}
              className="border-r border-b border-[var(--border)] p-6 sm:p-8"
            >
              <div className="flex items-baseline justify-between gap-4 pb-5">
                <h3 className="font-display text-lg font-bold tracking-tight text-[var(--text)]">
                  {category}
                </h3>
                <span className="font-mono-index text-xs text-[var(--text-muted)]">
                  {String(catIdx + 1).padStart(2, '0')}
                </span>
              </div>

              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {grouped[category].map((skill) => {
                  const Icon = getLucideIcon(skill.icon);
                  const level = pick(skill.level);
                  return (
                    <li
                      key={skill.id}
                      className="flex items-center justify-between gap-4 py-3 text-sm"
                    >
                      <span className="flex items-center gap-3 font-medium text-[var(--text)]">
                        <Icon
                          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <span>{skill.name}</span>
                      </span>
                      {level && (
                        <span className="font-mono-index shrink-0 text-[11px] uppercase text-[var(--text-muted)]">
                          {level}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
