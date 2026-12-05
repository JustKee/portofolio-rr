import { useI18n } from '../../lib/i18n';
import type { LocalizedText, Profile } from '../../types/portfolio';

interface AboutSectionProps {
  profile: Profile;
  sectionLabel: LocalizedText;
  isAlt: boolean;
  sectionDomId: string;
  sectionNumber: string;
}

export function AboutSection({
  profile,
  sectionLabel,
  isAlt,
  sectionDomId,
  sectionNumber,
}: AboutSectionProps) {
  const { pick, t } = useI18n();
  const kickerLabel = (pick(sectionLabel) || t('about.defaultTitle')).toUpperCase();
  const bio = pick(profile.bio);
  const secondaryBio = pick(profile.secondary_bio);

  return (
    <section
      id={sectionDomId}
      className={`scroll-mt-16 border-t border-[var(--border)] py-20 sm:py-28 ${
        isAlt ? 'bg-[var(--surface)]' : 'bg-[var(--bg)]'
      }`}
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <p className="section-kicker">
              {sectionNumber} / {kickerLabel}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
              {t('about.heading')}
            </h2>
            <dl className="mt-8 space-y-4 border-t border-[var(--border)] pt-6 text-sm">
              {profile.location && (
                <div>
                  <dt className="font-mono-index text-[11px] tracking-widest uppercase text-[var(--text-muted)]">
                    {t('about.basedIn')}
                  </dt>
                  <dd className="mt-1 font-medium text-[var(--text)]">{profile.location}</dd>
                </div>
              )}
              {profile.email && (
                <div>
                  <dt className="font-mono-index text-[11px] tracking-widest uppercase text-[var(--text-muted)]">
                    {t('about.directEmail')}
                  </dt>
                  <dd className="mt-1">
                    <a
                      href={`mailto:${profile.email}`}
                      className="editorial-link font-medium text-[var(--text)]"
                    >
                      {profile.email}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="lg:col-span-8">
            <p className="font-display max-w-[36ch] text-xl leading-[1.45] font-medium tracking-tight text-[var(--text)] sm:text-2xl">
              {bio}
            </p>
            {secondaryBio && (
              <p className="mt-8 max-w-[62ch] border-t border-[var(--border)] pt-8 text-base leading-[1.75] text-[var(--text-muted)]">
                {secondaryBio}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
