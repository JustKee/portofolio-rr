export type Lang = 'en' | 'id';

export interface LocalizedText {
  en: string;
  id: string;
}

export function normalizeLang(raw: unknown, fallback: Lang = 'en'): Lang {
  if (raw === 'id' || raw === 'ID') return 'id';
  if (raw === 'en' || raw === 'EN') return 'en';
  return fallback;
}

export function isLocalizedJson(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      typeof parsed.en === 'string' &&
      typeof parsed.id === 'string'
    );
  } catch {
    return false;
  }
}

export function parseLocalized(raw: unknown, defaultLang: Lang = 'en'): LocalizedText {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return {
      en: typeof obj.en === 'string' ? obj.en : '',
      id: typeof obj.id === 'string' ? obj.id : '',
    };
  }
  const str = typeof raw === 'string' ? raw : '';
  if (!str) return { en: '', id: '' };
  if (isLocalizedJson(str)) {
    const parsed = JSON.parse(str) as LocalizedText;
    return { en: parsed.en || '', id: parsed.id || '' };
  }
  return defaultLang === 'id' ? { en: '', id: str } : { en: str, id: '' };
}

export function serializeLocalized(val: LocalizedText | string, defaultLang: Lang = 'en'): string {
  const normalized = parseLocalized(val, defaultLang);
  return JSON.stringify({ en: normalized.en, id: normalized.id });
}

export function pickLocalized(val: LocalizedText | string | null | undefined, lang: Lang): string {
  const parsed = parseLocalized(val);
  const primary = parsed[lang]?.trim();
  if (primary) return primary;
  const fallback: Lang = lang === 'en' ? 'id' : 'en';
  return parsed[fallback]?.trim() || '';
}
