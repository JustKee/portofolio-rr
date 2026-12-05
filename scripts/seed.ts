/**
 * Standalone database seed script.
 *
 * Usage:
 *   npm run seed                  # Seeds default portfolio content (if empty)
 *   npm run seed -- --force       # Resets and re-seeds default portfolio content
 *
 * Admin account seeding (optional):
 *   Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH (bcrypt) in .env, OR pass
 *   ADMIN_INITIAL_PASSWORD=<strong-password> when running this script to hash
 *   and store the admin user in SQLite without storing plaintext in code.
 */
import bcrypt from 'bcryptjs';
import { config } from '../server/config.ts';
import { db, initSchema, seedDefaultContent } from '../server/db.ts';

async function main() {
  const force = process.argv.includes('--force');

  initSchema();
  seedDefaultContent(force);
  console.log(force ? 'Portfolio content reset and seeded.' : 'Portfolio content ensured.');

  const initialPassword = (process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  const envHash = config.adminPasswordHash;

  if (envHash) {
    db.prepare(
      `INSERT OR REPLACE INTO admin_users (id, username, password_hash, updated_at)
       VALUES (1, ?, ?, datetime('now'))`
    ).run(config.adminUsername, envHash);
    console.log(`Admin user "${config.adminUsername}" synced from ADMIN_PASSWORD_HASH.`);
  } else if (initialPassword) {
    if (initialPassword.length < 10) {
      console.error('ADMIN_INITIAL_PASSWORD must be at least 10 characters long.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(initialPassword, 12);
    db.prepare(
      `INSERT OR REPLACE INTO admin_users (id, username, password_hash, updated_at)
       VALUES (1, ?, ?, datetime('now'))`
    ).run(config.adminUsername, hash);
    console.log(`Admin user "${config.adminUsername}" seeded into SQLite.`);
    console.log('To use via .env instead, set ADMIN_PASSWORD_HASH to:');
    console.log(hash);
  } else {
    const existing = db.prepare('SELECT username FROM admin_users WHERE id = 1').get() as
      | { username: string }
      | undefined;
    if (existing) {
      console.log(`Existing admin user "${existing.username}" retained.`);
    } else {
      console.log(
        'No admin password configured yet. Visit your secret ADMIN_PATH URL to complete first-run setup, or run with ADMIN_INITIAL_PASSWORD.'
      );
    }
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
