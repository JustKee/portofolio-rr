/**
 * Standalone idempotent migration for converting single-language portfolio columns
 * into bilingual JSON objects `{ "en": "...", "id": "..." }`.
 *
 * Usage:
 *   npm run migrate:bilingual                    # Puts existing text into DEFAULT_CONTENT_LANG (default: en)
 *   npm run migrate:bilingual -- --default-lang=id
 */
import { config } from '../server/config.ts';
import { initSchema, invalidateExportCache, migrateExistingContentToBilingual } from '../server/db.ts';
import type { Lang } from '../server/i18n.ts';

function resolveTargetLang(): Lang {
  const arg = process.argv.find((a) => a.startsWith('--default-lang='));
  if (arg) {
    const val = arg.split('=')[1]?.trim().toLowerCase();
    if (val === 'id') return 'id';
    if (val === 'en') return 'en';
  }
  return config.defaultContentLang;
}

initSchema();
const targetLang = resolveTargetLang();
const updated = migrateExistingContentToBilingual(targetLang);
invalidateExportCache();
console.log(
  updated > 0
    ? `Migrated ${updated} single-language field(s) to bilingual JSON (default: ${targetLang}).`
    : `All portfolio fields are already bilingual (default: ${targetLang}).`
);
