/**
 * Standalone database seed script (works with both MySQL and SQLite).
 *
 * Usage:
 *   npm run seed                  # Seeds default fresh-graduate content (if empty)
 *   npm run seed -- --force       # Resets and re-seeds default fresh-graduate content
 *
 * Admin account seeding (optional):
 *   Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH (bcrypt) in .env, OR pass
 *   ADMIN_INITIAL_PASSWORD=<strong-password> when running this script to hash
 *   and store the admin user without keeping plaintext in code.
 */
import bcrypt from 'bcryptjs';
import { config, isValidBcryptHash } from '../server/config.ts';
import { db, initSchema, nowIso, seedDefaultContent, upsertRow } from '../server/db.ts';

async function main() {
  const force = process.argv.includes('--force');

  await initSchema();
  await seedDefaultContent(force);
  console.log(
    force
      ? `Portfolio content reset and seeded (${config.dbClient}).`
      : `Portfolio content ensured (${config.dbClient}).`
  );

  const initialPassword = (process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  const envHash = config.adminPasswordHash;
  const now = nowIso();

  if (envHash && isValidBcryptHash(envHash)) {
    await upsertRow(
      db,
      'admin_users',
      {
        id: 1,
        username: config.adminUsername,
        password_hash: envHash,
        created_at: now,
        updated_at: now,
      },
      'id'
    );
    console.log(`Admin user "${config.adminUsername}" synced from ADMIN_PASSWORD_HASH.`);
  } else if (initialPassword) {
    if (initialPassword.length < 10) {
      console.error('ADMIN_INITIAL_PASSWORD must be at least 10 characters long.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(initialPassword, 12);
    await upsertRow(
      db,
      'admin_users',
      {
        id: 1,
        username: config.adminUsername,
        password_hash: hash,
        created_at: now,
        updated_at: now,
      },
      'id'
    );
    console.log(`Admin user "${config.adminUsername}" seeded into ${config.dbClient}.`);
    console.log('To use via .env instead, set ADMIN_PASSWORD_HASH to:');
    console.log(hash);
  } else {
    const existing = await db.queryOne<{ username: string }>(
      'SELECT username FROM admin_users WHERE id = 1'
    );
    if (existing) {
      console.log(`Existing admin user "${existing.username}" retained.`);
    } else {
      console.log(
        `No admin password configured yet. Visit ${config.adminPath} in your browser to complete one-time setup.`
      );
    }
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
