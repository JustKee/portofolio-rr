import { ArrowUpRight, Github, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { safeUrl } from '../../lib/url';
import type { LocalizedText, Project } from '../../types/portfolio';
import { SafeImage } from '../SafeImage';

const ALL_KEY = '__ALL__';

interface ProjectsSectionProps {
  projects: Project[];
  sectionLabel: LocalizedText;
  isAlt: boolean;
  sectionDomId: string;
  sectionNumber: string;
}

export function ProjectsSection({
  projects,
  sectionLabel,
  isAlt,
  sectionDomId,
  sectionNumber,
}: ProjectsSectionProps) {
  const { lang, pick, t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<string>(ALL_KEY);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  // Reset category filter when switching languages so localized labels stay matched.
  useEffect(() => {
    setActiveCategory(ALL_KEY);
  }, [lang]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      const cat = pick(p.category);
      if (cat) set.add(cat);
    });
    return [ALL_KEY, ...Array.from(set)];
  }, [projects, pick]);

  const filteredProjects = useMemo(() => {
    if (activeCategory === ALL_KEY) return projects;
    return projects.filter((p) => pick(p.category) === activeCategory);
  }, [projects, activeCategory, pick]);

  useEffect(() => {
    if (!selectedProject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProject(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedProject]);

  if (projects.length === 0) return null;

  const kickerLabel = (pick(sectionLabel) || t('projects.defaultTitle')).toUpperCase();

  return (
    <section
      id={sectionDomId}
      className={`scroll-mt-16 border-t border-[var(--border)] py-20 sm:py-28 ${
        isAlt ? 'bg-[var(--surface)]' : 'bg-[var(--bg)]'
      }`}
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="section-kicker">
              {sectionNumber} / {kickerLabel}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
              {t('projects.heading')}
            </h2>
          </div>

          <p className="font-mono-index text-xs tracking-wider uppercase text-[var(--text-muted)]">
            {t('projects.showing', {
              count: String(filteredProjects.length),
              total: String(projects.length),
            })}
          </p>
        </div>

        {categories.length > 2 && (
          <div
            role="tablist"
            aria-label={t('projects.filterByCategory')}
            className="mt-8 flex flex-wrap items-center gap-2 border-y border-[var(--border)] py-4"
          >
            {categories.map((option) => {
              const active = activeCategory === option;
              const label = option === ALL_KEY ? t('projects.all') : option;
              return (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(option)}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-[2px] px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-[#FFD400] font-semibold text-[#0A0A0A]'
                      : 'border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {filteredProjects.length === 0 ? (
          <div className="mt-8 border-y border-[var(--border)] py-14">
            <p className="text-sm text-[var(--text-muted)]">{t('projects.empty')}</p>
            <button
              type="button"
              onClick={() => setActiveCategory(ALL_KEY)}
              className="mt-4 rounded-[2px] border border-[var(--border-strong)] px-4 py-2 text-xs font-semibold uppercase text-[var(--text)] hover:border-[#FFD400]"
            >
              {t('projects.clearFilters')}
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {filteredProjects.map((project, idx) => {
              const liveHref = safeUrl(project.live_url);
              const repoHref = safeUrl(project.repo_url);
              const title = pick(project.title);
              const category = pick(project.category);
              const summary = pick(project.summary);
              return (
                <article
                  key={project.id}
                  className="group flex h-full flex-col rounded-[2px] border border-[var(--border)] bg-[var(--bg)] transition-colors duration-150 hover:border-[#FFD400]"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProject(project)}
                    className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border)] text-left"
                    aria-label={`${t('projects.details')}: ${title}`}
                  >
                    <SafeImage
                      src={project.thumbnail_url}
                      alt={title}
                      fallbackLabel={title}
                      className="h-full w-full object-cover"
                      containerClassName="h-full w-full"
                    />
                  </button>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center justify-between font-mono-index text-xs text-[var(--text-muted)]">
                      <span>
                        {String(idx + 1).padStart(2, '0')} / {category}
                      </span>
                      <span>{project.year}</span>
                    </div>

                    <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
                      <button
                        type="button"
                        onClick={() => setSelectedProject(project)}
                        className="text-left group-hover:underline group-hover:decoration-[#FFD400] group-hover:decoration-2 group-hover:underline-offset-4"
                      >
                        {title}
                      </button>
                    </h3>

                    <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[var(--text-muted)]">
                      {summary}
                    </p>

                    {project.tech_tags.length > 0 && (
                      <p className="mt-5 font-mono-index text-[11px] text-[var(--text-muted)]">
                        {project.tech_tags.join(' · ')}
                      </p>
                    )}

                    <div className="mt-5 flex items-center gap-5 border-t border-[var(--border)] pt-4 text-xs font-medium">
                      {liveHref && (
                        <a
                          href={liveHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="editorial-link text-[var(--text)]"
                        >
                          <span>{t('projects.live')}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </a>
                      )}
                      {repoHref && (
                        <a
                          href={repoHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="editorial-link text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          <Github className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>{t('projects.code')}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedProject(project)}
                        className="editorial-link ml-auto text-[var(--text)]"
                      >
                        {t('projects.details')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {selectedProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/90 p-4 sm:p-6"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <p className="font-mono-index text-xs uppercase text-[var(--text-muted)]">
                {pick(selectedProject.category)} · {selectedProject.year}
              </p>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label={t('projects.close')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text)] transition-colors hover:border-[#FFD400]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border)] bg-[var(--surface)]">
              <SafeImage
                src={selectedProject.thumbnail_url}
                alt={pick(selectedProject.title)}
                fallbackLabel={pick(selectedProject.title)}
                loading="eager"
                grayscale={false}
                className="h-full w-full object-cover"
                containerClassName="h-full w-full"
              />
            </div>

            <div className="p-6 sm:p-8">
              <h3
                id="project-modal-title"
                className="font-display text-3xl font-bold tracking-tight text-[var(--text)]"
              >
                {pick(selectedProject.title)}
              </h3>
              <p className="mt-3 text-base leading-relaxed text-[var(--text)]">
                {pick(selectedProject.summary)}
              </p>
              {pick(selectedProject.description) && (
                <p className="mt-4 text-sm leading-[1.75] text-[var(--text-muted)]">
                  {pick(selectedProject.description)}
                </p>
              )}

              {selectedProject.tech_tags.length > 0 && (
                <div className="mt-6 border-t border-[var(--border)] pt-5">
                  <p className="font-mono-index text-[11px] tracking-widest uppercase text-[var(--text-muted)]">
                    {t('projects.technologies')}
                  </p>
                  <p className="mt-1.5 text-sm text-[var(--text)]">
                    {selectedProject.tech_tags.join(' · ')}
                  </p>
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {safeUrl(selectedProject.live_url) && (
                  <a
                    href={safeUrl(selectedProject.live_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] bg-[#FFD400] px-5 py-2.5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90"
                  >
                    <span>{t('projects.visitLive')}</span>
                    <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                  </a>
                )}
                {safeUrl(selectedProject.repo_url) && (
                  <a
                    href={safeUrl(selectedProject.repo_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-[var(--border-strong)] px-5 py-2.5 text-xs font-semibold tracking-wider uppercase text-[var(--text)] hover:border-[#FFD400]"
                  >
                    <Github className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t('projects.viewSource')}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
