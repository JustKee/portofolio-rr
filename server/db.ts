import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { config } from './config.ts';
import { isLocalizedJson, serializeLocalized, type Lang, type LocalizedText } from './i18n.ts';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadsDir, { recursive: true });
fs.mkdirSync(config.cvStorageDir, { recursive: true });
fs.mkdirSync(config.exportCacheDir, { recursive: true });

export const db = new Database(config.dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const loc = (en: string, id: string): string => JSON.stringify({ en, id });

export function initSchema(): void {
  db.exec(`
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
      years_experience TEXT NOT NULL DEFAULT '9+',
      projects_shipped TEXT NOT NULL DEFAULT '40+',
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
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Add certifications.notes column on older databases without recreating table.
  const certCols = db.prepare('PRAGMA table_info(certifications)').all() as Array<{ name: string }>;
  if (!certCols.some((c) => c.name === 'notes')) {
    db.exec(`ALTER TABLE certifications ADD COLUMN notes TEXT NOT NULL DEFAULT '{"en":"","id":""}'`);
  }

  migrateExistingContentToBilingual(config.defaultContentLang);
}

const DEFAULT_ID_TRANSLATIONS: Record<string, string> = {
  'Full-Stack Engineer & Product Designer': 'Insinyur Full-Stack & Desainer Produk',
  'Designing calm, resilient web systems with architectural clarity.':
    'Merancang sistem web yang tenang, tangguh, dan jelas secara arsitektural.',
  'I build minimalist, high-performance web applications where engineering rigor and quiet visual craft meet. Over the past nine years, I have led frontend architecture, API design, and design system foundations for financial, infrastructure, and editorial products across Europe.':
    'Saya membangun aplikasi web minimalis berkinerja tinggi yang memadukan ketelitian rekayasa dan kepekaan visual. Selama sembilan tahun terakhir, saya memimpin arsitektur frontend, desain API, dan fondasi sistem desain untuk produk keuangan, infrastruktur, dan editorial di Eropa.',
  'My approach favors durable abstractions, fast page loads, strict accessibility, and calm interfaces that respect the reader’s attention. Outside of client and product work, I write about web performance, typographic grids, and pragmatic full-stack security.':
    'Pendekatan saya mengutamakan abstraksi yang tahan lama, waktu muat cepat, aksesibilitas ketat, dan antarmuka yang menghargai perhatian pembaca. Di luar proyek produk, saya menulis tentang performa web, grid tipografi, dan keamanan full-stack pragmatis.',
  'Available for select advisory & engineering engagements in Q1 2027':
    'Tersedia untuk proyek konsultasi & rekayasa terpilih pada Q1 2027',
  'Marcus Osei — Full-Stack Engineer & Product Designer':
    'Marcus Osei — Insinyur Full-Stack & Desainer Produk',
  'Minimalist personal portfolio of Marcus Osei, crafting calm, high-performance web applications and design systems.':
    'Portofolio pribadi minimalis Marcus Osei, merancang aplikasi web berkinerja tinggi dan sistem desain.',
  Hero: 'Beranda',
  About: 'Tentang',
  Skills: 'Keahlian',
  Projects: 'Proyek',
  'Experience & Education': 'Pengalaman & Pendidikan',
  Certifications: 'Sertifikasi',
  Contact: 'Kontak',
  Frontend: 'Frontend',
  Backend: 'Backend',
  Infrastructure: 'Infrastruktur',
  Design: 'Desain',
  Expert: 'Ahli',
  Specialist: 'Spesialis',
  Advanced: 'Mahir',
  Core: 'Inti',
  Present: 'Sekarang',
  'Web Application': 'Aplikasi Web',
  'Design System': 'Sistem Desain',
  'Product Design': 'Desain Produk',
  'Real-time treasury and portfolio reconciliation workspace for independent investment teams.':
    'Ruang kerja rekonsiliasi kas dan portofolio waktu nyata untuk tim investasi independen.',
  'Global edge-routing visualizer and latency explorer for distributed cloud infrastructure.':
    'Visualisator rute edge global dan penjelajah latensi untuk infrastruktur cloud terdistribusi.',
  'Multi-brand design system, token compiler, and living typographic specimen catalog.':
    'Sistem desain multi-merek, kompilator token, dan katalog spesimen tipografi interaktif.',
  'Offline-first long-form reading and private annotation workspace for desktop and tablet.':
    'Ruang baca artikel panjang offline-first dan anotasi pribadi untuk desktop dan tablet.',
  'Principal Full-Stack Engineer': 'Principal Full-Stack Engineer',
  'Senior Frontend & Systems Engineer': 'Senior Frontend & Systems Engineer',
  'Product Engineer': 'Product Engineer',
  'M.Sc. Computer Science (Human-Computer Interaction)':
    'M.Sc. Ilmu Komputer (Interaksi Manusia-Komputer)',
  'B.Sc. Software Engineering': 'B.Sc. Rekayasa Perangkat Lunak',
};

function convertScalarToBilingual(raw: string, defaultLang: Lang): string {
  if (isLocalizedJson(raw)) return raw;
  const trimmed = raw || '';
  if (defaultLang === 'en' && DEFAULT_ID_TRANSLATIONS[trimmed]) {
    return serializeLocalized({ en: trimmed, id: DEFAULT_ID_TRANSLATIONS[trimmed] });
  }
  const obj: LocalizedText =
    defaultLang === 'id' ? { en: '', id: trimmed } : { en: trimmed, id: '' };
  return serializeLocalized(obj);
}

export function migrateExistingContentToBilingual(defaultLang: Lang = 'en'): number {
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
    { table: 'experiences', pk: 'id', columns: ['role', 'description', 'end_date'] },
    { table: 'certifications', pk: 'id', columns: ['title', 'notes'] },
  ];

  const tx = db.transaction(() => {
    for (const spec of tables) {
      const rows = db
        .prepare(`SELECT ${spec.pk}, ${spec.columns.join(', ')} FROM ${spec.table}`)
        .all() as Array<Record<string, unknown>>;

      for (const row of rows) {
        const updates: string[] = [];
        const values: unknown[] = [];

        for (const col of spec.columns) {
          const val = typeof row[col] === 'string' ? (row[col] as string) : '';
          if (!isLocalizedJson(val)) {
            updates.push(`${col} = ?`);
            values.push(convertScalarToBilingual(val, defaultLang));
            migratedCells += 1;
          }
        }

        if (updates.length > 0) {
          values.push(row[spec.pk]);
          db.prepare(`UPDATE ${spec.table} SET ${updates.join(', ')} WHERE ${spec.pk} = ?`).run(
            ...values
          );
        }
      }
    }

    // Move legacy profile.cv_url file from /uploads into private /storage/cv/ as EN CV.
    const legacy = db
      .prepare('SELECT cv_url, cv_filename FROM profile WHERE id = 1')
      .get() as { cv_url: string; cv_filename: string } | undefined;
    const hasEnCv = db.prepare("SELECT lang FROM cv_files WHERE lang = 'en'").get();

    if (legacy?.cv_url && legacy.cv_url.startsWith('/uploads/') && !hasEnCv) {
      const base = path.basename(legacy.cv_url);
      const oldPath = path.resolve(config.uploadsDir, base);
      if (oldPath.startsWith(config.uploadsDir + path.sep) && fs.existsSync(oldPath)) {
        const stat = fs.statSync(oldPath);
        const newPath = path.resolve(config.cvStorageDir, base);
        if (newPath.startsWith(config.cvStorageDir + path.sep)) {
          fs.renameSync(oldPath, newPath);
          db.prepare(
            `INSERT INTO cv_files (lang, stored_filename, original_filename, size_bytes, mime_type)
             VALUES ('en', ?, ?, ?, 'application/pdf')`
          ).run(base, legacy.cv_filename || 'resume-en.pdf', stat.size);
          db.prepare("UPDATE profile SET cv_url = '', cv_filename = '' WHERE id = 1").run();
        }
      }
    }
  });

  tx();
  return migratedCells;
}

export function seedDefaultContent(force = false): void {
  const existingProfile = db.prepare('SELECT id FROM profile WHERE id = 1').get();
  if (existingProfile && !force) {
    return;
  }

  const runSeed = db.transaction(() => {
    if (force) {
      db.exec(`
        DELETE FROM profile;
        DELETE FROM seo_settings;
        DELETE FROM sections;
        DELETE FROM skills;
        DELETE FROM projects;
        DELETE FROM experiences;
        DELETE FROM certifications;
        DELETE FROM social_links;
      `);
    }

    db.prepare(`
      INSERT OR REPLACE INTO profile (
        id, name, headline, tagline, bio, secondary_bio, location, email,
        availability, years_experience, projects_shipped, photo_url, cv_url, cv_filename
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '')
    `).run(
      'Marcus Osei',
      loc(
        'Full-Stack Engineer & Product Designer',
        'Insinyur Full-Stack & Desainer Produk'
      ),
      loc(
        'Designing calm, resilient web systems with architectural clarity.',
        'Merancang sistem web yang tenang, tangguh, dan jelas secara arsitektural.'
      ),
      loc(
        'I build minimalist, high-performance web applications where engineering rigor and quiet visual craft meet. Over the past nine years, I have led frontend architecture, API design, and design system foundations for financial, infrastructure, and editorial products across Europe.',
        'Saya membangun aplikasi web minimalis berkinerja tinggi yang memadukan ketelitian rekayasa dan kepekaan visual. Selama sembilan tahun terakhir, saya memimpin arsitektur frontend, desain API, dan fondasi sistem desain untuk produk keuangan, infrastruktur, dan editorial di Eropa.'
      ),
      loc(
        'My approach favors durable abstractions, fast page loads, strict accessibility, and calm interfaces that respect the reader’s attention. Outside of client and product work, I write about web performance, typographic grids, and pragmatic full-stack security.',
        'Pendekatan saya mengutamakan abstraksi yang tahan lama, waktu muat cepat, aksesibilitas ketat, dan antarmuka yang menghargai perhatian pembaca. Di luar proyek produk, saya menulis tentang performa web, grid tipografi, dan keamanan full-stack pragmatis.'
      ),
      'Amsterdam, Netherlands',
      'hello@marcusosei.studio',
      loc(
        'Available for select advisory & engineering engagements in Q1 2027',
        'Tersedia untuk proyek konsultasi & rekayasa terpilih pada Q1 2027'
      ),
      '9+',
      '42',
      '/src/assets/images/hero_portrait_1796464728793.jpg'
    );

    db.prepare(`
      INSERT OR REPLACE INTO seo_settings (id, title, description, og_image_url)
      VALUES (1, ?, ?, ?)
    `).run(
      loc(
        'Marcus Osei — Full-Stack Engineer & Product Designer',
        'Marcus Osei — Insinyur Full-Stack & Desainer Produk'
      ),
      loc(
        'Minimalist personal portfolio of Marcus Osei, crafting calm, high-performance web applications and design systems.',
        'Portofolio pribadi minimalis Marcus Osei, merancang aplikasi web berkinerja tinggi dan sistem desain.'
      ),
      '/src/assets/images/project_ledger_1796464730513.jpg'
    );

    const defaultSections = [
      { id: 'hero', label: loc('Hero', 'Beranda'), visible: 1, sort_order: 0 },
      { id: 'about', label: loc('About', 'Tentang'), visible: 1, sort_order: 1 },
      { id: 'skills', label: loc('Skills', 'Keahlian'), visible: 1, sort_order: 2 },
      { id: 'projects', label: loc('Projects', 'Proyek'), visible: 1, sort_order: 3 },
      {
        id: 'experience',
        label: loc('Experience & Education', 'Pengalaman & Pendidikan'),
        visible: 1,
        sort_order: 4,
      },
      {
        id: 'certifications',
        label: loc('Certifications', 'Sertifikasi'),
        visible: 1,
        sort_order: 5,
      },
      { id: 'contact', label: loc('Contact', 'Kontak'), visible: 1, sort_order: 6 },
    ];
    const insertSection = db.prepare(
      'INSERT OR REPLACE INTO sections (id, label, visible, sort_order) VALUES (?, ?, ?, ?)'
    );
    for (const s of defaultSections) {
      insertSection.run(s.id, s.label, s.visible, s.sort_order);
    }

    const defaultSkills = [
      { name: 'TypeScript', cat: ['Frontend', 'Frontend'], lvl: ['Expert', 'Ahli'], icon: 'Code2' },
      { name: 'React & Vite', cat: ['Frontend', 'Frontend'], lvl: ['Expert', 'Ahli'], icon: 'Layers' },
      { name: 'CSS Architecture & Tailwind', cat: ['Frontend', 'Frontend'], lvl: ['Expert', 'Ahli'], icon: 'Layout' },
      { name: 'Accessibility (WCAG AA)', cat: ['Frontend', 'Frontend'], lvl: ['Specialist', 'Spesialis'], icon: 'Eye' },
      { name: 'Node.js & Express', cat: ['Backend', 'Backend'], lvl: ['Expert', 'Ahli'], icon: 'Server' },
      { name: 'PostgreSQL & SQLite', cat: ['Backend', 'Backend'], lvl: ['Advanced', 'Mahir'], icon: 'Database' },
      { name: 'REST & API Security', cat: ['Backend', 'Backend'], lvl: ['Expert', 'Ahli'], icon: 'ShieldCheck' },
      { name: 'Docker & Linux Ops', cat: ['Infrastructure', 'Infrastruktur'], lvl: ['Advanced', 'Mahir'], icon: 'Terminal' },
      { name: 'CI/CD & Observability', cat: ['Infrastructure', 'Infrastruktur'], lvl: ['Advanced', 'Mahir'], icon: 'Activity' },
      { name: 'Design Systems', cat: ['Design', 'Desain'], lvl: ['Expert', 'Ahli'], icon: 'Compass' },
      { name: 'Editorial Typography', cat: ['Design', 'Desain'], lvl: ['Advanced', 'Mahir'], icon: 'Type' },
      { name: 'Interaction Design', cat: ['Design', 'Desain'], lvl: ['Advanced', 'Mahir'], icon: 'Sliders' },
    ];
    const insertSkill = db.prepare(
      'INSERT INTO skills (name, category, level, icon, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    defaultSkills.forEach((sk, idx) => {
      insertSkill.run(sk.name, loc(sk.cat[0], sk.cat[1]), loc(sk.lvl[0], sk.lvl[1]), sk.icon, idx);
    });

    const defaultProjects = [
      {
        title: loc('Kestrel Ledger', 'Kestrel Ledger'),
        summary: loc(
          'Real-time treasury and portfolio reconciliation workspace for independent investment teams.',
          'Ruang kerja rekonsiliasi kas dan portofolio waktu nyata untuk tim investasi independen.'
        ),
        description: loc(
          'Architected the full-stack application from schema to interface. Features double-entry reconciliation, sub-50ms keyboard navigation, deterministic audit logs, and an accessible reporting suite built without third-party UI frameworks.',
          'Merancang arsitektur aplikasi full-stack dari skema basis data hingga antarmuka. Dilengkapi rekonsiliasi pembukuan berpasangan, navigasi papan ketik di bawah 50ms, log audit deterministik, dan laporan yang aksesibel tanpa kerangka UI pihak ketiga.'
        ),
        category: loc('Web Application', 'Aplikasi Web'),
        tech_tags: JSON.stringify(['TypeScript', 'React', 'Node.js', 'PostgreSQL']),
        thumbnail_url: '/src/assets/images/project_ledger_1796464730513.jpg',
        live_url: 'https://example.com/kestrel-ledger',
        repo_url: 'https://github.com/example/kestrel-ledger',
        year: '2026',
        featured: 1,
      },
      {
        title: loc('Meridian Atlas', 'Meridian Atlas'),
        summary: loc(
          'Global edge-routing visualizer and latency explorer for distributed cloud infrastructure.',
          'Visualisator rute edge global dan penjelajah latensi untuk infrastruktur cloud terdistribusi.'
        ),
        description: loc(
          'Built an interactive topology canvas and streaming ingestion service handling 180k health probes per minute. Gives platform engineers clear visibility into regional failover paths without noisy dashboard clutter.',
          'Membangun kanvas topologi interaktif dan layanan aliran data yang memproses 180 ribu pengecekan kesehatan per menit. Memberi insinyur platform visibilitas jelas terhadap jalur failover regional tanpa kebisingan visual.'
        ),
        category: loc('Infrastructure', 'Infrastruktur'),
        tech_tags: JSON.stringify(['TypeScript', 'React', 'WebSockets', 'Docker']),
        thumbnail_url: '/src/assets/images/project_atlas_1796464730655.jpg',
        live_url: 'https://example.com/meridian-atlas',
        repo_url: 'https://github.com/example/meridian-atlas',
        year: '2025',
        featured: 1,
      },
      {
        title: loc('Atelier Type & Tokens', 'Atelier Type & Tokens'),
        summary: loc(
          'Multi-brand design system, token compiler, and living typographic specimen catalog.',
          'Sistem desain multi-merek, kompilator token, dan katalog spesimen tipografi interaktif.'
        ),
        description: loc(
          'Unified 64 accessible primitives across four European publishing properties. Created a zero-dependency CSS variable compiler, strict contrast regression tests, and an interactive documentation site achieving 100 across Lighthouse categories.',
          'Menyatukan 64 komponen dasar yang aksesibel untuk empat media penerbitan Eropa. Membuat kompilator variabel CSS tanpa dependensi, uji regresi kontras ketat, dan situs dokumentasi interaktif dengan skor Lighthouse sempurna.'
        ),
        category: loc('Design System', 'Sistem Desain'),
        tech_tags: JSON.stringify(['TypeScript', 'CSS', 'Tailwind', 'Vite']),
        thumbnail_url: '/src/assets/images/project_atelier_1796464732782.jpg',
        live_url: 'https://example.com/atelier-tokens',
        repo_url: 'https://github.com/example/atelier-tokens',
        year: '2025',
        featured: 0,
      },
      {
        title: loc('Quietude Reader', 'Quietude Reader'),
        summary: loc(
          'Offline-first long-form reading and private annotation workspace for desktop and tablet.',
          'Ruang baca artikel panjang offline-first dan anotasi pribadi untuk desktop dan tablet.'
        ),
        description: loc(
          'Designed and engineered a distraction-free essay reader with local-first SQLite synchronization, end-to-end encrypted backups, typographic rhythm controls, and instant full-text search across thousands of archived articles.',
          'Merancang dan membangun pembaca esai bebas gangguan dengan sinkronisasi SQLite lokal, pencadangan terenkripsi ujung-ke-ujung, kontrol ritme tipografi, dan pencarian teks lengkap instan.'
        ),
        category: loc('Product Design', 'Desain Produk'),
        tech_tags: JSON.stringify(['React', 'SQLite', 'Node.js', 'Tailwind']),
        thumbnail_url: '/src/assets/images/project_pulse_1796464733339.jpg',
        live_url: 'https://example.com/quietude-reader',
        repo_url: 'https://github.com/example/quietude-reader',
        year: '2024',
        featured: 0,
      },
    ];
    const insertProject = db.prepare(`
      INSERT INTO projects (
        title, summary, description, category, tech_tags, thumbnail_url,
        live_url, repo_url, year, featured, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    defaultProjects.forEach((p, idx) => {
      insertProject.run(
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
        idx
      );
    });

    const defaultExperiences = [
      {
        type: 'experience',
        role: loc('Principal Full-Stack Engineer', 'Principal Full-Stack Engineer'),
        organization: 'Nordic Clearing Labs',
        location: 'Amsterdam, NL',
        start_date: '2023',
        end_date: loc('Present', 'Sekarang'),
        description: loc(
          'Leading web architecture and product design across institutional settlement tools. Reduced p95 API latency by 48% and established a shared WCAG AA component foundation adopted by 26 engineers.',
          'Memimpin arsitektur web dan desain produk untuk perangkat penyelesaian institusional. Menurunkan latensi API p95 sebesar 48% dan membangun fondasi komponen WCAG AA yang dipakai 26 insinyur.'
        ),
      },
      {
        type: 'experience',
        role: loc('Senior Frontend & Systems Engineer', 'Senior Frontend & Systems Engineer'),
        organization: 'Veldhoven Digital Press',
        location: 'Rotterdam, NL',
        start_date: '2020',
        end_date: loc('2023', '2023'),
        description: loc(
          'Designed and built the subscriber reading platform and internal editorial CMS serving 1.4M monthly readers. Led migration to TypeScript and Vite, cutting build times by 72%.',
          'Merancang dan membangun platform baca pelanggan serta CMS editorial internal yang melayani 1,4 juta pembaca bulanan. Memimpin migrasi ke TypeScript dan Vite sehingga memangkas waktu build 72%.'
        ),
      },
      {
        type: 'experience',
        role: loc('Product Engineer', 'Product Engineer'),
        organization: 'Kora Studio',
        location: 'Berlin, DE',
        start_date: '2017',
        end_date: loc('2020', '2020'),
        description: loc(
          'Partnered directly with founders to ship custom web applications, API backends, and interactive brand systems for climate, fintech, and architecture clients.',
          'Bekerja langsung bersama para pendiri untuk meluncurkan aplikasi web khusus, backend API, dan sistem merek interaktif bagi klien iklim, fintech, dan arsitektur.'
        ),
      },
      {
        type: 'education',
        role: loc(
          'M.Sc. Computer Science (Human-Computer Interaction)',
          'M.Sc. Ilmu Komputer (Interaksi Manusia-Komputer)'
        ),
        organization: 'Delft University of Technology',
        location: 'Delft, NL',
        start_date: '2015',
        end_date: loc('2017', '2017'),
        description: loc(
          'Thesis focused on perceptual legibility, keyboard-driven navigation efficiency, and low-latency state synchronization in browser-based tools.',
          'Tesis berfokus pada keterbacaan perseptual, efisiensi navigasi papan ketik, dan sinkronisasi status latensi rendah pada aplikasi berbasis peramban.'
        ),
      },
      {
        type: 'education',
        role: loc('B.Sc. Software Engineering', 'B.Sc. Rekayasa Perangkat Lunak'),
        organization: 'University of Twente',
        location: 'Enschede, NL',
        start_date: '2012',
        end_date: loc('2015', '2015'),
        description: loc(
          'Graduated cum laude. Coursework in distributed systems, database internals, information security, and interaction design.',
          'Lulus dengan predikat cum laude. Mendalami sistem terdistribusi, internal basis data, keamanan informasi, dan desain interaksi.'
        ),
      },
    ];
    const insertExp = db.prepare(`
      INSERT INTO experiences (
        type, role, organization, location, start_date, end_date, description, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    defaultExperiences.forEach((e, idx) => {
      insertExp.run(e.type, e.role, e.organization, e.location, e.start_date, e.end_date, e.description, idx);
    });

    const defaultCerts = [
      {
        title: loc(
          'AWS Certified Solutions Architect — Professional',
          'AWS Certified Solutions Architect — Profesional'
        ),
        issuer: 'Amazon Web Services',
        issue_date: '2025',
        credential_id: 'AWS-SAP-904182',
        credential_url: 'https://example.com/cert/aws-sap',
        notes: loc(
          'Multi-region failover, cost governance, and secure VPC design.',
          'Failover multi-wilayah, tata kelola biaya, dan arsitektur VPC aman.'
        ),
      },
      {
        title: loc(
          'Certified Web Accessibility Specialist (WAS)',
          'Spesialis Aksesibilitas Web Tersertifikasi (WAS)'
        ),
        issuer: 'IAAP',
        issue_date: '2024',
        credential_id: 'IAAP-WAS-44109',
        credential_url: 'https://example.com/cert/iaap-was',
        notes: loc(
          'WCAG 2.2 AA auditing, ARIA patterns, and assistive tech testing.',
          'Audit WCAG 2.2 AA, pola ARIA, dan pengujian teknologi bantu.'
        ),
      },
      {
        title: loc(
          'Linux Foundation Certified System Administrator',
          'Administrator Sistem Tersertifikasi Linux Foundation'
        ),
        issuer: 'The Linux Foundation',
        issue_date: '2023',
        credential_id: 'LFCS-23-77821',
        credential_url: 'https://example.com/cert/lfcs',
        notes: loc(
          'Networking, hardening, systemd services, and container operations.',
          'Jaringan, penguatan keamanan, layanan systemd, dan operasional kontainer.'
        ),
      },
    ];
    const insertCert = db.prepare(`
      INSERT INTO certifications (title, issuer, issue_date, credential_id, credential_url, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    defaultCerts.forEach((c, idx) => {
      insertCert.run(c.title, c.issuer, c.issue_date, c.credential_id, c.credential_url, c.notes, idx);
    });

    const defaultSocials = [
      { platform: 'GitHub', label: 'github.com/marcusosei', url: 'https://github.com/example', icon: 'Github' },
      { platform: 'LinkedIn', label: 'linkedin.com/in/marcusosei', url: 'https://linkedin.com/in/example', icon: 'Linkedin' },
      { platform: 'Email', label: 'hello@marcusosei.studio', url: 'mailto:hello@marcusosei.studio', icon: 'Mail' },
      { platform: 'Website', label: 'notes.marcusosei.studio', url: 'https://example.com', icon: 'Globe' },
    ];
    const insertSocial = db.prepare(`
      INSERT INTO social_links (platform, label, url, icon, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    defaultSocials.forEach((s, idx) => {
      insertSocial.run(s.platform, s.label, s.url, s.icon, idx);
    });

    const messageCount = (db.prepare('SELECT COUNT(*) as c FROM messages').get() as { c: number }).c;
    if (messageCount === 0) {
      db.prepare(`
        INSERT INTO messages (name, email, subject, body, is_read)
        VALUES (?, ?, ?, ?, 0)
      `).run(
        'Elena Lindholm',
        'elena@vermeerpress.eu',
        'Design system architecture advisory',
        'Hello Marcus, we admired your work on Atelier Type & Tokens. We are planning a ground-up rebuild of our editorial platform early next year and would love to discuss a short advisory engagement.'
      );
    }

    db.prepare(`
      INSERT OR REPLACE INTO site_meta (key, value) VALUES ('last_published_at', datetime('now'))
    `).run();
  });

  runSeed();
  invalidateExportCache();
}

export function invalidateExportCache(): void {
  try {
    if (!fs.existsSync(config.exportCacheDir)) return;
    for (const entry of fs.readdirSync(config.exportCacheDir)) {
      const target = path.resolve(config.exportCacheDir, entry);
      if (target.startsWith(config.exportCacheDir + path.sep) && fs.statSync(target).isFile()) {
        fs.unlinkSync(target);
      }
    }
  } catch {
    // Ignore cache cleanup failures
  }
}

export function touchPublishedAt(): string {
  const now = new Date().toISOString();
  db.prepare(`INSERT OR REPLACE INTO site_meta (key, value) VALUES ('last_published_at', ?)`).run(now);
  invalidateExportCache();
  return now;
}

export function getPublishedAt(): string {
  const row = db.prepare(`SELECT value FROM site_meta WHERE key = 'last_published_at'`).get() as
    | { value: string }
    | undefined;
  return row?.value || new Date().toISOString();
}
