import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import en from '../locales/en.json';
import id from '../locales/id.json';
import type { Lang, LocalizedText } from '../types/portfolio';

const STORAGE_KEY = 'portfolio_lang';

type Dict = Record<string, unknown>;
const DICTS: Record<Lang, Dict> = { en, id };

function normalizeLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'id' || lower.startsWith('id-') || lower.startsWith('in-')) return 'id';
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  return null;
}

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';

  const param = normalizeLang(new URLSearchParams(window.location.search).get('lang'));
  if (param) return param;

  try {
    const saved = normalizeLang(window.localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // Ignore storage read errors in restricted iframe contexts.
  }

  const browser = normalizeLang(window.navigator.language);
  return browser ?? 'en';
}

function lookup(dict: Dict, key: string): string | undefined {
  const parts = key.split('.');
  let cur: unknown = dict;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Dict)) {
      cur = (cur as Dict)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

export function pickLocalized(
  value: LocalizedText | string | null | undefined,
  lang: Lang
): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const primary = (value[lang] ?? '').trim();
  if (primary) return primary;
  const fallbackLang: Lang = lang === 'en' ? 'id' : 'en';
  return (value[fallbackLang] ?? '').trim();
}

export function formatFileSize(bytes: number, lang: Lang): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(mb)} MB`;
}

interface I18nContextValue {
  lang: Lang;
  locale: string;
  setLang: (next: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  pick: (value: LocalizedText | string | null | undefined) => string;
  formatDate: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatBytes: (bytes: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors in restricted iframe contexts.
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', next);
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }
  }, []);

  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let str = lookup(DICTS[lang], key) ?? lookup(DICTS.en, key) ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replaceAll(`{{${k}}}`, String(v));
        }
      }
      return str;
    },
    [lang]
  );

  const pick = useCallback(
    (value: LocalizedText | string | null | undefined) => pickLocalized(value, lang),
    [lang]
  );

  const formatDate = useCallback(
    (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => {
      const date = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(date.getTime())) return String(value);
      return new Intl.DateTimeFormat(
        locale,
        options ?? { year: 'numeric', month: 'short', day: 'numeric' }
      ).format(date);
    },
    [locale]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, options).format(value),
    [locale]
  );

  const formatBytes = useCallback((bytes: number) => formatFileSize(bytes, lang), [lang]);

  const contextValue = useMemo<I18nContextValue>(
    () => ({ lang, locale, setLang, t, pick, formatDate, formatNumber, formatBytes }),
    [lang, locale, setLang, t, pick, formatDate, formatNumber, formatBytes]
  );

  return <I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
