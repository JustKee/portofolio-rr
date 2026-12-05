import {
  Award,
  Briefcase,
  Check,
  Code2,
  Eye,
  FileText,
  FolderKanban,
  Globe,
  Inbox,
  LayoutList,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Share2,
  Smartphone,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, ApiError } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import type { PortfolioData } from '../../types/portfolio';
import { PortfolioRenderer } from '../public/PortfolioRenderer';
import { ToastContainer, type ToastItem } from '../Toast';
import { CertificationsTab } from './CertificationsTab';
import { ExperienceTab } from './ExperienceTab';
import { InboxTab } from './InboxTab';
import { ProfileTab } from './ProfileTab';
import { ProjectsTab } from './ProjectsTab';
import { ResumeTab } from './ResumeTab';
import { SectionsTab } from './SectionsTab';
import { SeoTab } from './SeoTab';
import { SkillsTab } from './SkillsTab';
import { SocialsTab } from './SocialsTab';

type AdminTab =
  | 'profile'
  | 'resume'
  | 'sections'
  | 'skills'
  | 'projects'
  | 'experience'
  | 'certifications'
  | 'socials'
  | 'seo'
  | 'inbox';

interface AdminDashboardProps {
  username: string;
  onLoggedOut: () => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'resume', label: 'Resume / CV', icon: FileText },
  { id: 'sections', label: 'Sections', icon: LayoutList },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'skills', label: 'Skills', icon: Code2 },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'certifications', label: 'Certifications', icon: Award },
  { id: 'socials', label: 'Social Links', icon: Share2 },
  { id: 'seo', label: 'SEO', icon: Globe },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
];

export function AdminDashboard({ username, onLoggedOut }: AdminDashboardProps) {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AdminTab>('profile');
  const [data, setData] = useState<PortfolioData | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), type, message }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snapshot = await adminApi.getPortfolio();
      setData(snapshot);
      setUnreadCount(snapshot.unread_messages ?? 0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLoggedOut();
        return;
      }
      addToast('error', err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [addToast, onLoggedOut]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await adminApi.publish();
      setData((prev) => (prev ? { ...prev, last_published_at: res.last_published_at } : prev));
      addToast('success', 'All changes are live on the public portfolio.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLoggedOut();
        return;
      }
      addToast('error', err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminApi.logout();
    } finally {
      onLoggedOut();
    }
  };

  const formattedPublished = data?.last_published_at
    ? new Date(
        data.last_published_at.includes('T')
          ? data.last_published_at
          : `${data.last_published_at.replace(' ', 'T')}Z`
      ).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0A0A0A]/80 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar remains anchored in --black in both light and dark modes. */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r border-[#2A2A2A] bg-[#0A0A0A] text-[#FAFAFA] transition-transform duration-150 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#2A2A2A] px-4">
          <div className="min-w-0">
            <p className="font-display truncate text-sm font-bold tracking-tight text-[#FAFAFA]">
              PORTFOLIO CMS
            </p>
            <p className="font-mono-index truncate text-[10px] uppercase text-[#8A8A8A]">
              {username}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="p-1.5 text-[#8A8A8A] hover:text-[#FAFAFA] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Admin sections" className="flex-1 space-y-0.5 overflow-y-auto p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[38px] w-full items-center justify-between rounded-[2px] px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[#FFD400] font-semibold text-[#0A0A0A]'
                    : 'text-[#A3A3A3] hover:bg-[#141414] hover:text-[#FAFAFA]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'inbox' && unreadCount > 0 && (
                  <span
                    className={`font-mono-index text-[11px] font-semibold ${
                      active ? 'text-[#0A0A0A]' : 'text-[#FFD400]'
                    }`}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-0.5 border-t border-[#2A2A2A] p-2.5">
          <Link
            to="/"
            className="flex min-h-[36px] w-full items-center gap-2.5 rounded-[2px] px-3 py-1.5 text-xs text-[#A3A3A3] transition-colors hover:bg-[#141414] hover:text-[#FAFAFA]"
          >
            <Globe className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Public site</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex min-h-[36px] w-full items-center gap-2.5 rounded-[2px] px-3 py-1.5 text-xs text-[#A3A3A3] transition-colors hover:bg-[#141414] hover:text-[#FAFAFA]"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--bg)] px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text)] hover:border-[#FFD400] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            {formattedPublished && (
              <p className="font-mono-index hidden text-[11px] uppercase text-[var(--text-muted)] sm:block">
                PUBLISHED / {formattedPublished}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text)] transition-colors hover:border-[#FFD400]"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              disabled={!data}
              onClick={() => setPreviewOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400] disabled:opacity-50"
            >
              <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Preview</span>
            </button>

            <button
              type="button"
              disabled={publishing || !data}
              onClick={() => void handlePublish()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>{publishing ? 'Saving...' : 'Publish'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-7 sm:px-8 sm:py-9">
          {loading || !data ? (
            <div className="space-y-4">
              <div className="skeleton-bar h-6 w-48" />
              <div className="skeleton-bar h-64 w-full" />
            </div>
          ) : (
            <>
              {activeTab === 'profile' && (
                <ProfileTab
                  profile={data.profile}
                  onUpdated={(profile, last_published_at) =>
                    setData({ ...data, profile, last_published_at })
                  }
                  onOpenResume={() => setActiveTab('resume')}
                  onToast={addToast}
                />
              )}
              {activeTab === 'resume' && (
                <ResumeTab
                  cvFiles={data.cv_files ?? { en: null, id: null }}
                  maxSizeMb={data.max_cv_size_mb ?? 5}
                  onChange={(cv_files, last_published_at) =>
                    setData({ ...data, cv_files, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'sections' && (
                <SectionsTab
                  sections={data.sections}
                  onChange={(sections, last_published_at) =>
                    setData({ ...data, sections, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'projects' && (
                <ProjectsTab
                  projects={data.projects}
                  onChange={(projects, last_published_at) =>
                    setData({ ...data, projects, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'skills' && (
                <SkillsTab
                  skills={data.skills}
                  onChange={(skills, last_published_at) =>
                    setData({ ...data, skills, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'experience' && (
                <ExperienceTab
                  experiences={data.experiences}
                  onChange={(experiences, last_published_at) =>
                    setData({ ...data, experiences, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'certifications' && (
                <CertificationsTab
                  certifications={data.certifications}
                  onChange={(certifications, last_published_at) =>
                    setData({ ...data, certifications, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'socials' && (
                <SocialsTab
                  socials={data.social_links}
                  onChange={(social_links, last_published_at) =>
                    setData({ ...data, social_links, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'seo' && (
                <SeoTab
                  seo={data.seo}
                  onUpdated={(seo, last_published_at) =>
                    setData({ ...data, seo, last_published_at })
                  }
                  onToast={addToast}
                />
              )}
              {activeTab === 'inbox' && (
                <InboxTab onUnreadChange={setUnreadCount} onToast={addToast} />
              )}
            </>
          )}
        </main>
      </div>

      {previewOpen && data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live site preview"
          className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0A]"
        >
          <div className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-[#2A2A2A] bg-[#0A0A0A] px-4 text-[#FAFAFA] sm:px-6">
            <p className="font-mono-index text-xs uppercase text-[#FAFAFA]">
              LIVE PREVIEW / HIDDEN SECTIONS OMITTED
            </p>
            <div className="flex items-center gap-2">
              <div className="hidden border border-[#2A2A2A] sm:inline-flex">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  aria-label="Desktop preview width"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs ${
                    previewViewport === 'desktop'
                      ? 'bg-[#FFD400] font-semibold text-[#0A0A0A]'
                      : 'text-[#8A8A8A] hover:text-[#FAFAFA]'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  aria-label="Mobile preview width"
                  className={`inline-flex items-center gap-1.5 border-l border-[#2A2A2A] px-2.5 py-1 text-xs ${
                    previewViewport === 'mobile'
                      ? 'bg-[#FFD400] font-semibold text-[#0A0A0A]'
                      : 'text-[#8A8A8A] hover:text-[#FAFAFA]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[#2A2A2A] px-3 text-xs font-medium text-[#FAFAFA] hover:border-[#FFD400]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto bg-[#141414] p-0 sm:p-4">
            <div
              className={`mx-auto overflow-hidden border-[#2A2A2A] transition-all duration-150 ${
                previewViewport === 'mobile'
                  ? 'max-w-[390px] border'
                  : 'max-w-full sm:border'
              }`}
            >
              <PortfolioRenderer data={data} isPreview />
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
