import { useEffect, useState } from 'react';
import { PortfolioRenderer } from '../components/public/PortfolioRenderer';
import { PortfolioSkeleton } from '../components/SkeletonLoader';
import { publicApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { safeUrl } from '../lib/url';
import type { PortfolioData } from '../types/portfolio';

function setMetaTag(selector: string, attr: 'name' | 'property', key: string, content: string) {
  if (!content) return;
  let tag = document.querySelector<HTMLMetaElement>(selector);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

export function PublicPortfolio() {
  const { lang, pick, t } = useI18n();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPortfolio = async () => {
    setLoading(true);
    setError(null);
    try {
      const snapshot = await publicApi.getPortfolio();
      setData(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.loadErrorBody'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPortfolio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!data?.seo) return;
    const title = pick(data.seo.title) || data.profile.name;
    const description = pick(data.seo.description);
    document.title = title;
    setMetaTag('meta[name="description"]', 'name', 'description', description);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
    const ogImg = safeUrl(data.seo.og_image_url);
    if (ogImg) {
      setMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImg);
    }
  }, [data?.seo, data?.profile.name, lang, pick]);

  if (loading) {
    return <PortfolioSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-start justify-center bg-[var(--bg)] px-6 text-[var(--text)]">
        <div className="mx-auto w-full max-w-xl border border-[var(--border)] bg-[var(--surface)] p-8">
          <span className="bg-[#FFD400] px-2 py-0.5 font-mono-index text-xs font-medium uppercase text-[#0A0A0A]">
            LOAD ERROR
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">{t('common.loadErrorTitle')}</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {error || t('common.loadErrorBody')}
          </p>
          <button
            type="button"
            onClick={() => void loadPortfolio()}
            className="mt-6 rounded-[2px] bg-[#FFD400] px-5 py-2.5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity hover:opacity-90"
          >
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  return <PortfolioRenderer data={data} />;
}
