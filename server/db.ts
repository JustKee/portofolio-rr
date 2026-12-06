import Database from 'better-sqlite3';
import fs from 'fs';
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import path from 'path';
import { config, type DbClientType } from './config.ts';
import { isLocalizedJson, serializeLocalized, type Lang, type LocalizedText } from './i18n.ts';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadsDir, { recursive: true });
fs.mkdirSync(config.cvStorageDir, { recursive: true });
fs.mkdirSync(config.exportCacheDir, { recursive: true });

export interface ExecResult {
  changes: number;
  insertId: number;
}

export interface DbQueryRunner {
  readonly dialect: DbClientType;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<ExecResult>;
}

export interface DbAdapter extends DbQueryRunner {
  transaction<T>(fn: (tx: DbQueryRunner) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const IDENTIFIER_RE = /^[a-z_][a-z0-9_]*$/;

function quoteId(id: string): string {
  if (!IDENTIFIER_RE.test(id)) {
    throw new Error(`Invalid SQL identifier: ${id}`);
  }
  return `\`${id}\``;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function nowMysqlDateTime(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

let sqliteInstance: Database.Database | null = null;
let mysqlPool: Pool | null = null;
let initialized = false;
let activeDialect: DbClientType = config.dbClient;

function getSqlite(): Database.Database {
  if (!sqliteInstance) {
    sqliteInstance = new Database(config.dbPath);
    sqliteInstance.pragma('journal_mode = WAL');
    sqliteInstance.pragma('foreign_keys = ON');
  }
  return sqliteInstance;
}

function makeSqliteRunner(conn: Database.Database): DbQueryRunner {
  return {
    dialect: 'sqlite',
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return conn.prepare(sql).get(...params) as T | undefined;
    },
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return conn.prepare(sql).all(...params) as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<ExecResult> {
      const info = conn.prepare(sql).run(...params);
      return {
        changes: info.changes,
        insertId: Number(info.lastInsertRowid ?? 0),
      };
    },
  };
}

function makeMysqlRunner(conn: Pool | PoolConnection): DbQueryRunner {
  const execValues = (params: unknown[]) => params as Array<string | number | boolean | null>;
  return {
    dialect: 'mysql',
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const [rows] = await conn.execute<RowDataPacket[]>(sql, execValues(params));
      return (rows[0] as T | undefined) ?? undefined;
    },
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const [rows] = await conn.execute<RowDataPacket[]>(sql, execValues(params));
      return rows as unknown as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<ExecResult> {
      const [result] = await conn.execute<ResultSetHeader>(sql, execValues(params));
      return {
        changes: result.affectedRows ?? 0,
        insertId: Number(result.insertId ?? 0),
      };
    },
  };
}

function getMysqlPool(): Pool {
  if (!mysqlPool) {
    mysqlPool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password,
      database: config.mysql.database,
      waitForConnections: true,
      connectionLimit: 10,
      charset: 'utf8mb4',
      dateStrings: true,
    });
  }
  return mysqlPool;
}

export const db: DbAdapter = {
  get dialect(): DbClientType {
    return activeDialect;
  },

  async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    if (activeDialect === 'mysql') {
      return makeMysqlRunner(getMysqlPool()).queryOne<T>(sql, params);
    }
    return makeSqliteRunner(getSqlite()).queryOne<T>(sql, params);
  },

  async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (activeDialect === 'mysql') {
      return makeMysqlRunner(getMysqlPool()).queryAll<T>(sql, params);
    }
    return makeSqliteRunner(getSqlite()).queryAll<T>(sql, params);
  },

  async execute(sql: string, params: unknown[] = []): Promise<ExecResult> {
    if (activeDialect === 'mysql') {
      return makeMysqlRunner(getMysqlPool()).execute(sql, params);
    }
    return makeSqliteRunner(getSqlite()).execute(sql, params);
  },

  async transaction<T>(fn: (tx: DbQueryRunner) => Promise<T>): Promise<T> {
    if (activeDialect === 'mysql') {
      const conn = await getMysqlPool().getConnection();
      await conn.beginTransaction();
      try {
        const result = await fn(makeMysqlRunner(conn));
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    const sqlite = getSqlite();
    sqlite.exec('BEGIN');
    try {
      const result = await fn(makeSqliteRunner(sqlite));
      sqlite.exec('COMMIT');
      return result;
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }
  },

  async close(): Promise<void> {
    if (mysqlPool) {
      await mysqlPool.end();
      mysqlPool = null;
    }
    if (sqliteInstance) {
      sqliteInstance.close();
      sqliteInstance = null;
    }
    initialized = false;
  },
};

export async function upsertRow(
  runner: DbQueryRunner,
  table: string,
  record: Record<string, unknown>,
  pkColumn: string
): Promise<ExecResult> {
  const keys = Object.keys(record);
  const colsSql = keys.map(quoteId).join(', ');
  const placeholders = keys.map(() => '?').join(', ');
  const values = keys.map((k) => record[k]);

  if (runner.dialect === 'mysql') {
    const updateCols = keys
      .filter((k) => k !== pkColumn)
      .map((k) => `${quoteId(k)} = VALUES(${quoteId(k)})`)
      .join(', ');
    const sql = updateCols
      ? `INSERT INTO ${quoteId(table)} (${colsSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateCols}`
      : `INSERT IGNORE INTO ${quoteId(table)} (${colsSql}) VALUES (${placeholders})`;
    return runner.execute(sql, values);
  }

  return runner.execute(
    `INSERT OR REPLACE INTO ${quoteId(table)} (${colsSql}) VALUES (${placeholders})`,
    values
  );
}

export async function insertIgnoreRow(
  runner: DbQueryRunner,
  table: string,
  record: Record<string, unknown>
): Promise<ExecResult> {
  const keys = Object.keys(record);
  const colsSql = keys.map(quoteId).join(', ');
  const placeholders = keys.map(() => '?').join(', ');
  const values = keys.map((k) => record[k]);

  const verb = runner.dialect === 'mysql' ? 'INSERT IGNORE INTO' : 'INSERT OR IGNORE INTO';
  return runner.execute(`${verb} ${quoteId(table)} (${colsSql}) VALUES (${placeholders})`, values);
}

const loc = (en: string, id: string): string => JSON.stringify({ en, id });

async function ensureMysqlDatabaseExists(): Promise<void> {
  const dbName = config.mysql.database;
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error('DB_NAME may only contain letters, numbers, and underscores.');
  }
  const bootstrap = await mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    connectTimeout: 2500,
  });
  try {
    await bootstrap.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await bootstrap.end();
  }
}

const MYSQL_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS admin_users (
    id INT PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS profile (
    id INT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    headline TEXT NOT NULL,
    tagline TEXT NOT NULL,
    bio MEDIUMTEXT NOT NULL,
    secondary_bio MEDIUMTEXT NOT NULL,
    location VARCHAR(120) NOT NULL DEFAULT '',
    email VARCHAR(160) NOT NULL DEFAULT '',
    availability TEXT NOT NULL,
    years_experience VARCHAR(40) NOT NULL DEFAULT '3.82 / 4.0',
    projects_shipped VARCHAR(40) NOT NULL DEFAULT '6',
    photo_url VARCHAR(500) NOT NULL DEFAULT '',
    cv_url VARCHAR(500) NOT NULL DEFAULT '',
    cv_filename VARCHAR(255) NOT NULL DEFAULT '',
    updated_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS seo_settings (
    id INT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    og_image_url VARCHAR(500) NOT NULL DEFAULT '',
    updated_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sections (
    id VARCHAR(40) PRIMARY KEY,
    label TEXT NOT NULL,
    visible TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    category TEXT NOT NULL,
    level TEXT NOT NULL,
    icon VARCHAR(60) NOT NULL DEFAULT 'Code2',
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    description MEDIUMTEXT NOT NULL,
    category TEXT NOT NULL,
    tech_tags TEXT NOT NULL,
    thumbnail_url VARCHAR(500) NOT NULL DEFAULT '',
    live_url VARCHAR(500) NOT NULL DEFAULT '',
    repo_url VARCHAR(500) NOT NULL DEFAULT '',
    year VARCHAR(20) NOT NULL DEFAULT '2026',
    featured TINYINT(1) NOT NULL DEFAULT 0,
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS experiences (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(20) NOT NULL,
    role TEXT NOT NULL,
    organization VARCHAR(160) NOT NULL,
    location VARCHAR(120) NOT NULL DEFAULT '',
    start_date VARCHAR(40) NOT NULL,
    end_date TEXT NOT NULL,
    description MEDIUMTEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS certifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title TEXT NOT NULL,
    issuer VARCHAR(140) NOT NULL,
    issue_date VARCHAR(40) NOT NULL,
    credential_id VARCHAR(100) NOT NULL DEFAULT '',
    credential_url VARCHAR(500) NOT NULL DEFAULT '',
    notes TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS social_links (
    id INT AUTO_INCREMENT PRIMARY KEY,
    platform VARCHAR(80) NOT NULL,
    label VARCHAR(160) NOT NULL,
    url VARCHAR(500) NOT NULL,
    icon VARCHAR(60) NOT NULL DEFAULT 'Globe',
    sort_order INT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL,
    subject VARCHAR(200) NOT NULL DEFAULT '',
    body MEDIUMTEXT NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS cv_files (
    lang VARCHAR(5) PRIMARY KEY,
    stored_filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    size_bytes INT NOT NULL,
    mime_type VARCHAR(80) NOT NULL DEFAULT 'application/pdf',
    download_count INT NOT NULL DEFAULT 0,
    uploaded_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS site_meta (
    \`key\` VARCHAR(80) PRIMARY KEY,
    value TEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function initSchema(): Promise<void> {
  if (initialized) return;

  if (activeDialect === 'mysql') {
    try {
      await ensureMysqlDatabaseExists();
      const pool = getMysqlPool();
      for (const stmt of MYSQL_SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      initialized = true;
      await migrateExistingContentToBilingual(config.defaultContentLang);
      console.log(
        `[DB] Connected to MySQL (${config.mysql.user}@${config.mysql.host}:${config.mysql.port}/${config.mysql.database})`
      );
      return;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const unreachable = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH', 'ECONNRESET'].includes(
        code
      );
      if (!config.isProd && unreachable) {
        if (mysqlPool) {
          await mysqlPool.end().catch(() => {});
          mysqlPool = null;
        }
        activeDialect = 'sqlite';
        console.warn(
          `[DB] MySQL at ${config.mysql.host}:${config.mysql.port} is unreachable (${code}). Falling back to local SQLite (${config.dbPath}).`
        );
      } else {
        throw err;
      }
    }
  }

  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      headline TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL,
      secondary_bio TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      availability TEXT NOT NULL DEFAULT '',
      years_experience TEXT NOT NULL DEFAULT '3.82 / 4.0',
      projects_shipped TEXT NOT NULL DEFAULT '6',
      photo_url TEXT NOT NULL DEFAULT '',
      cv_url TEXT NOT NULL DEFAULT '',
      cv_filename TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS seo_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      og_image_url TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sections (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'Core',
      icon TEXT NOT NULL DEFAULT 'Code2',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Web Application',
      tech_tags TEXT NOT NULL DEFAULT '[]',
      thumbnail_url TEXT NOT NULL DEFAULT '',
      live_url TEXT NOT NULL DEFAULT '',
      repo_url TEXT NOT NULL DEFAULT '',
      year TEXT NOT NULL DEFAULT '2026',
      featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS experiences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('experience', 'education')),
      role TEXT NOT NULL,
      organization TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL DEFAULT 'Present',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS certifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      issuer TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      credential_id TEXT NOT NULL DEFAULT '',
      credential_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '{"en":"","id":""}',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS social_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      label TEXT NOT NULL,
      url TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'Globe',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cv_files (
      lang TEXT PRIMARY KEY CHECK (lang IN ('en', 'id')),
      stored_filename TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      download_count INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_meta (
      \`key\` TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const certCols = sqlite
    .prepare('PRAGMA table_info(certifications)')
    .all() as Array<{ name: string }>;
  if (!certCols.some((c) => c.name === 'notes')) {
    sqlite.exec(
      `ALTER TABLE certifications ADD COLUMN notes TEXT NOT NULL DEFAULT '{"en":"","id":""}'`
    );
  }

  initialized = true;
  await migrateExistingContentToBilingual(config.defaultContentLang);
  console.log(`[DB] Using local SQLite fallback (${config.dbPath}). Set DB_CLIENT=mysql for Laragon/XAMPP.`);
}

function convertScalarToBilingual(raw: string, defaultLang: Lang): string {
  if (isLocalizedJson(raw)) return raw;
  const trimmed = raw || '';
  const obj: LocalizedText =
    defaultLang === 'id' ? { en: '', id: trimmed } : { en: trimmed, id: '' };
  return serializeLocalized(obj);
}

export async function migrateExistingContentToBilingual(
  defaultLang: Lang = 'en'
): Promise<number> {
  let migratedCells = 0;

  const tables: Array<{ table: string; pk: string; columns: string[] }> = [
    {
      table: 'profile',
      pk: 'id',
      columns: ['headline', 'tagline', 'bio', 'secondary_bio', 'availability'],
    },
    { table: 'seo_settings', pk: 'id', columns: ['title', 'description'] },
    { table: 'sections', pk: 'id', columns: ['label'] },
    { table: 'skills', pk: 'id', columns: ['category', 'level'] },
    { table: 'projects', pk: 'id', columns: ['title', 'summary', 'description', 'category'] },
    { table: 'experiences', pk: 'id', columns: ['role', 'end_date', 'description'] },
    { table: 'certifications', pk: 'id', columns: ['title', 'notes'] },
  ];

  await db.transaction(async (tx) => {
    for (const def of tables) {
      const selectCols = [def.pk, ...def.columns].map(quoteId).join(', ');
      const rows = await tx.queryAll<Record<string, unknown>>(
        `SELECT ${selectCols} FROM ${quoteId(def.table)}`
      );
      for (const row of rows) {
        const updates: string[] = [];
        const values: unknown[] = [];
        for (const col of def.columns) {
          const raw = typeof row[col] === 'string' ? (row[col] as string) : '';
          if (!isLocalizedJson(raw)) {
            updates.push(`${quoteId(col)} = ?`);
            values.push(convertScalarToBilingual(raw, defaultLang));
            migratedCells++;
          }
        }
        if (updates.length > 0) {
          values.push(row[def.pk]);
          await tx.execute(
            `UPDATE ${quoteId(def.table)} SET ${updates.join(', ')} WHERE ${quoteId(def.pk)} = ?`,
            values
          );
        }
      }
    }
  });

  // Move legacy single CV from /uploads to private /storage/cv once if present.
  const existingCv = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM cv_files');
  if (Number(existingCv?.cnt ?? 0) === 0) {
    const legacyProfile = await db.queryOne<{ cv_url: string; cv_filename: string }>(
      'SELECT cv_url, cv_filename FROM profile WHERE id = 1'
    );
    if (legacyProfile?.cv_url?.startsWith('/uploads/')) {
      const base = path.basename(legacyProfile.cv_url);
      const srcPath = path.resolve(config.uploadsDir, base);
      if (srcPath.startsWith(config.uploadsDir + path.sep) && fs.existsSync(srcPath)) {
        const destName = `cv-en-${Date.now()}.pdf`;
        const destPath = path.resolve(config.cvStorageDir, destName);
        fs.copyFileSync(srcPath, destPath);
        const stat = fs.statSync(destPath);
        await upsertRow(
          db,
          'cv_files',
          {
            lang: defaultLang,
            stored_filename: destName,
            original_filename: legacyProfile.cv_filename || 'resume.pdf',
            size_bytes: stat.size,
            mime_type: 'application/pdf',
            download_count: 0,
            uploaded_at: nowIso(),
          },
          'lang'
        );
      }
    }
  }

  return migratedCells;
}

export async function seedDefaultContent(force = false): Promise<void> {
  const existing = await db.queryOne<{ id: number }>('SELECT id FROM profile WHERE id = 1');
  if (existing && !force) {
    return;
  }

  const timestamp = nowIso();

  await db.transaction(async (tx) => {
    if (force) {
      await tx.execute('DELETE FROM profile');
      await tx.execute('DELETE FROM seo_settings');
      await tx.execute('DELETE FROM sections');
      await tx.execute('DELETE FROM skills');
      await tx.execute('DELETE FROM projects');
      await tx.execute('DELETE FROM experiences');
      await tx.execute('DELETE FROM certifications');
      await tx.execute('DELETE FROM social_links');
    }

    await upsertRow(
      tx,
      'profile',
      {
        id: 1,
        name: 'Raka Pratama',
        headline: loc(
          'Junior Full-Stack Developer · Fresh Graduate',
          'Junior Full-Stack Developer · Fresh Graduate'
        ),
        tagline: loc(
          'Computer Science graduate building clean, fast, and practical web applications with React, Node.js, and MySQL.',
          'Lulusan Ilmu Komputer yang membangun aplikasi web rapi, cepat, dan fungsional dengan React, Node.js, dan MySQL.'
        ),
        bio: loc(
          'I recently graduated with a B.Sc. in Computer Science (2026), focusing on modern web development and relational databases. Through my final thesis, internship, and campus organization projects, I enjoy turning everyday problems into simple, maintainable interfaces and clean REST APIs.',
          'Saya baru lulus dari jurusan Ilmu Komputer (2026) dengan fokus pada pengembangan web modern dan basis data relasional. Melalui skripsi, magang, dan proyek organisasi kampus, saya terbiasa mengubah masalah sehari-hari menjadi antarmuka yang sederhana dan REST API yang rapi.'
        ),
        secondary_bio: loc(
          'I am eager to join an engineering team where I can contribute from day one, learn good code review habits, and grow across frontend and backend fundamentals.',
          'Saya siap bergabung dengan tim engineering untuk berkontribusi sejak hari pertama, belajar praktik code review yang baik, serta berkembang di fondasi frontend dan backend.'
        ),
        location: 'Bandung, Indonesia',
        email: 'raka.pratama@example.com',
        availability: loc(
          'Open to full-time, internship & freelance roles',
          'Terbuka untuk posisi full-time, magang & freelance'
        ),
        years_experience: '3.82 / 4.0',
        projects_shipped: '6',
        photo_url: '/src/assets/images/hero_portrait_1796464728793.jpg',
        cv_url: '',
        cv_filename: '',
        updated_at: timestamp,
      },
      'id'
    );

    await upsertRow(
      tx,
      'seo_settings',
      {
        id: 1,
        title: loc(
          'Raka Pratama — Junior Web Developer Portfolio',
          'Raka Pratama — Portofolio Junior Web Developer'
        ),
        description: loc(
          'Fresh graduate portfolio of Raka Pratama showcasing web projects, technical skills, internship experience, and education.',
          'Portofolio fresh graduate Raka Pratama berisi proyek web, keahlian teknis, pengalaman magang, dan pendidikan.'
        ),
        og_image_url: '/src/assets/images/project_ledger_1796464730513.jpg',
        updated_at: timestamp,
      },
      'id'
    );

    const defaultSections = [
      { id: 'hero', label: loc('Home', 'Beranda'), visible: 1, sort_order: 0 },
      { id: 'about', label: loc('About', 'Tentang'), visible: 1, sort_order: 1 },
      { id: 'projects', label: loc('Projects', 'Proyek'), visible: 1, sort_order: 2 },
      { id: 'skills', label: loc('Skills', 'Keahlian'), visible: 1, sort_order: 3 },
      { id: 'experience', label: loc('Education & Exp', 'Pendidikan & Pengalaman'), visible: 1, sort_order: 4 },
      { id: 'certifications', label: loc('Certificates', 'Sertifikat'), visible: 1, sort_order: 5 },
      { id: 'contact', label: loc('Contact', 'Kontak'), visible: 1, sort_order: 6 },
    ];

    for (const s of defaultSections) {
      await upsertRow(tx, 'sections', s, 'id');
    }

    const defaultSkills = [
      { name: 'HTML, CSS & Tailwind', category: loc('Frontend', 'Frontend'), level: loc('Core', 'Utama'), icon: 'Layout' },
      { name: 'JavaScript / TypeScript', category: loc('Frontend', 'Frontend'), level: loc('Core', 'Utama'), icon: 'Code2' },
      { name: 'React (Vite)', category: loc('Frontend', 'Frontend'), level: loc('Core', 'Utama'), icon: 'Layers' },
      { name: 'Node.js & Express', category: loc('Backend & Database', 'Backend & Database'), level: loc('Intermediate', 'Menengah'), icon: 'Server' },
      { name: 'MySQL (Laragon / XAMPP)', category: loc('Backend & Database', 'Backend & Database'), level: loc('Intermediate', 'Menengah'), icon: 'Database' },
      { name: 'REST API Design', category: loc('Backend & Database', 'Backend & Database'), level: loc('Intermediate', 'Menengah'), icon: 'Cpu' },
      { name: 'Git & GitHub', category: loc('Tools', 'Tools'), level: loc('Core', 'Utama'), icon: 'GitBranch' },
      { name: 'Figma', category: loc('Tools', 'Tools'), level: loc('Basic', 'Dasar'), icon: 'Palette' },
    ];

    for (let i = 0; i < defaultSkills.length; i++) {
      const sk = defaultSkills[i];
      await tx.execute(
        'INSERT INTO skills (name, category, level, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [sk.name, sk.category, sk.level, sk.icon, i]
      );
    }

    const defaultProjects = [
      {
        title: loc('KasKu — UMKM Finance Tracker', 'KasKu — Pencatat Keuangan UMKM'),
        summary: loc(
          'Final year thesis web app for small businesses to track daily sales, expenses, and monthly cashflow reports.',
          'Aplikasi web tugas akhir untuk UMKM mencatat penjualan harian, pengeluaran, dan laporan arus kas bulanan.'
        ),
        description: loc(
          'Built with React, Express, and MySQL. Features role-based login, categorized transactions, simple monthly summaries, and printable PDF reports so shop owners can replace manual spreadsheets.',
          'Dibangun dengan React, Express, dan MySQL. Dilengkapi login berbasis peran, kategori transaksi, ringkasan bulanan sederhana, dan ekspor laporan PDF siap cetak untuk menggantikan pencatatan manual.'
        ),
        category: loc('Final Project', 'Tugas Akhir'),
        tech_tags: JSON.stringify(['React', 'Node.js', 'Express', 'MySQL']),
        thumbnail_url: '/src/assets/images/project_ledger_1796464730513.jpg',
        live_url: 'https://example.com/kasku',
        repo_url: 'https://github.com/example/kasku',
        year: '2026',
        featured: 1,
      },
      {
        title: loc('KampusHub — Event & Org Portal', 'KampusHub — Portal Event Kampus'),
        summary: loc(
          'Campus web portal for student clubs to publish events, manage attendee registration, and share announcements.',
          'Portal web kampus bagi organisasi mahasiswa untuk mempublikasikan acara, pendaftaran peserta, dan pengumuman.'
        ),
        description: loc(
          'Developed with a team of three students. I designed the responsive frontend components in TypeScript and Tailwind CSS and implemented the registration endpoints with input validation.',
          'Dikembangkan bersama tim beranggotakan tiga mahasiswa. Saya mengerjakan komponen frontend responsif menggunakan TypeScript dan Tailwind CSS serta endpoint pendaftaran dengan validasi input.'
        ),
        category: loc('Campus Project', 'Proyek Kampus'),
        tech_tags: JSON.stringify(['TypeScript', 'React', 'Tailwind CSS', 'MySQL']),
        thumbnail_url: '/src/assets/images/project_atlas_1796464730655.jpg',
        live_url: 'https://example.com/kampushub',
        repo_url: 'https://github.com/example/kampushub',
        year: '2025',
        featured: 1,
      },
      {
        title: loc('NusaNote — Study Notes App', 'NusaNote — Aplikasi Catatan Kuliah'),
        summary: loc(
          'Lightweight markdown notebook for organizing lecture summaries, course tags, and exam checklists.',
          'Aplikasi catatan markdown ringan untuk merapikan rangkuman kuliah, tag mata kuliah, dan checklist ujian.'
        ),
        description: loc(
          'Personal side project built to practice clean React state management, fast client-side search, dark/light theming, and keyboard shortcuts.',
          'Proyek pribadi untuk melatih manajemen state React yang rapi, pencarian cepat, tema terang/gelap, dan pintasan keyboard.'
        ),
        category: loc('Personal Project', 'Proyek Pribadi'),
        tech_tags: JSON.stringify(['React', 'Vite', 'Tailwind CSS']),
        thumbnail_url: '/src/assets/images/project_pulse_1796464733339.jpg',
        live_url: 'https://example.com/nusanote',
        repo_url: 'https://github.com/example/nusanote',
        year: '2025',
        featured: 0,
      },
    ];

    for (let i = 0; i < defaultProjects.length; i++) {
      const p = defaultProjects[i];
      await tx.execute(
        `INSERT INTO projects (
          title, summary, description, category, tech_tags,
          thumbnail_url, live_url, repo_url, year, featured, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.title,
          p.summary,
          p.description,
          p.category,
          p.tech_tags,
          p.thumbnail_url,
          p.live_url,
          p.repo_url,
          p.year,
          p.featured,
          i,
        ]
      );
    }

    const defaultExperiences = [
      {
        type: 'experience',
        role: loc('Frontend Developer Intern', 'Magang Frontend Developer'),
        organization: 'PT Karya Digital Nusantara',
        location: 'Bandung, Indonesia',
        start_date: 'Feb 2025',
        end_date: loc('Jul 2025', 'Jul 2025'),
        description: loc(
          'Built reusable React and Tailwind UI components for an internal admin dashboard, fixed responsive layout bugs across mobile viewports, and collaborated with backend engineers via Git pull requests.',
          'Membangun komponen UI React dan Tailwind yang dapat digunakan ulang untuk dashboard internal, memperbaiki tampilan responsif di perangkat mobile, dan berkolaborasi dengan tim backend melalui pull request Git.'
        ),
      },
      {
        type: 'experience',
        role: loc('Head of Web Division', 'Ketua Divisi Web'),
        organization: 'Himpunan Mahasiswa Informatika',
        location: 'Bandung, Indonesia',
        start_date: '2023',
        end_date: loc('2024', '2024'),
        description: loc(
          'Maintained the student organization website, coordinated 5 junior members during campus tech events, and ran beginner Git & HTML/CSS workshops for first-year students.',
          'Mengelola situs web himpunan mahasiswa, mengoordinasi 5 anggota selama acara teknologi kampus, dan mengadakan workshop dasar Git serta HTML/CSS untuk mahasiswa baru.'
        ),
      },
      {
        type: 'education',
        role: loc('B.Sc. in Computer Science (S.Kom)', 'S1 Ilmu Komputer (S.Kom)'),
        organization: 'Universitas Teknologi Nusantara',
        location: 'Bandung, Indonesia',
        start_date: '2022',
        end_date: loc('2026', '2026'),
        description: loc(
          'GPA 3.82 / 4.00. Relevant coursework: Web Programming, Database Systems (MySQL), Software Engineering, Data Structures, and UI/UX Design.',
          'IPK 3,82 / 4,00. Mata kuliah relevan: Pemrograman Web, Sistem Basis Data (MySQL), Rekayasa Perangkat Lunak, Struktur Data, dan Desain UI/UX.'
        ),
      },
    ];

    for (let i = 0; i < defaultExperiences.length; i++) {
      const e = defaultExperiences[i];
      await tx.execute(
        `INSERT INTO experiences (
          type, role, organization, location, start_date, end_date, description, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.type,
          e.role,
          e.organization,
          e.location,
          e.start_date,
          e.end_date,
          e.description,
          i,
        ]
      );
    }

    const defaultCerts = [
      {
        title: loc('Frontend Web Developer Learning Path', 'Belajar Membuat Aplikasi Web dengan React'),
        issuer: 'Dicoding Indonesia',
        issue_date: '2025',
        credential_id: 'DCD-REACT-2025',
        credential_url: 'https://www.dicoding.com/',
        notes: loc(
          'Covered React components, hooks, routing, and consuming REST APIs.',
          'Mencakup komponen React, hooks, routing, dan konsumsi REST API.'
        ),
      },
      {
        title: loc('Back-End & MySQL Database Fundamentals', 'Dasar Pemrograman Back-End & MySQL'),
        issuer: 'freeCodeCamp',
        issue_date: '2024',
        credential_id: 'FCC-BE-2024',
        credential_url: 'https://www.freecodecamp.org/',
        notes: loc(
          'REST API fundamentals with Node.js, Express, and relational database modeling.',
          'Dasar REST API dengan Node.js, Express, dan perancangan basis data relasional.'
        ),
      },
    ];

    for (let i = 0; i < defaultCerts.length; i++) {
      const c = defaultCerts[i];
      await tx.execute(
        `INSERT INTO certifications (
          title, issuer, issue_date, credential_id, credential_url, notes, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          c.title,
          c.issuer,
          c.issue_date,
          c.credential_id,
          c.credential_url,
          c.notes,
          i,
        ]
      );
    }

    const defaultSocials = [
      { platform: 'GitHub', label: '@rakapratama', url: 'https://github.com/', icon: 'Github' },
      { platform: 'LinkedIn', label: 'in/rakapratama', url: 'https://linkedin.com/', icon: 'Linkedin' },
      { platform: 'Email', label: 'raka.pratama@example.com', url: 'mailto:raka.pratama@example.com', icon: 'Mail' },
    ];

    for (let i = 0; i < defaultSocials.length; i++) {
      const s = defaultSocials[i];
      await tx.execute(
        'INSERT INTO social_links (platform, label, url, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [s.platform, s.label, s.url, s.icon, i]
      );
    }

    await upsertRow(
      tx,
      'site_meta',
      { key: 'last_published_at', value: timestamp },
      'key'
    );
  });

  invalidateExportCache();
}

export function invalidateExportCache(): void {
  try {
    if (!fs.existsSync(config.exportCacheDir)) return;
    for (const file of fs.readdirSync(config.exportCacheDir)) {
      if (file.endsWith('.pdf') || file.endsWith('.pptx')) {
        const target = path.resolve(config.exportCacheDir, file);
        if (target.startsWith(config.exportCacheDir + path.sep)) {
          fs.unlinkSync(target);
        }
      }
    }
  } catch {
    // Non-fatal; exports regenerate on next request.
  }
}

export async function touchPublishedAt(): Promise<string> {
  const now = nowIso();
  await upsertRow(db, 'site_meta', { key: 'last_published_at', value: now }, 'key');
  invalidateExportCache();
  return now;
}

export async function getPublishedAt(): Promise<string> {
  const row = await db.queryOne<{ value: string }>(
    'SELECT value FROM site_meta WHERE `key` = ?',
    ['last_published_at']
  );
  return row?.value || nowIso();
}
