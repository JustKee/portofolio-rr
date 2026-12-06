/**
 * Standalone idempotent migration for converting single-language portfolio columns
 * into bilingual JSON objects `{ "en": "...", "id": "..." }`.
 * Works with both MySQL and SQLite.
 *
 * Usage:
 *   npm run migrate:bilingual
 *   npm run migrate:bilingual -- --default-lang=id
 */
import { config } from '../server/config.ts';
import {
  db,
  initSchema,
  invalidateExportCache,
  migrateExistingContentToBilingual,
} from '../server/db.ts';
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

async function main() {
  await initSchema();
  const targetLang = resolveTargetLang();
  const updated = await migrateExistingContentToBilingual(targetLang);
  invalidateExportCache();
  console.log(
    updated > 0
      ? `Migrated ${updated} single-language field(s) to bilingual JSON (${config.dbClient}, default: ${targetLang}).`
      : `All portfolio fields are already bilingual (${config.dbClient}, default: ${targetLang}).`
  );
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
