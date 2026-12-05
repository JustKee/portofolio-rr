# Personal Portfolio & Hidden Admin CMS

Minimalist, bilingual (EN / ID) personal portfolio built with React (Vite), Express, and SQLite (`better-sqlite3`). Visitors see a read-only single-page portfolio with instant language switching, server-generated PDF and PowerPoint slide exports, and per-language CV downloads; the owner manages all content, section ordering, visibility, private CV uploads, SEO fields, and contact inbox via a hidden secret URL (`ADMIN_PATH`).

## Design Palette
- `--black: #0A0A0A` — Main dark background, admin sidebar
- `--ink: #141414` — Alternating dark sections, dark cards
- `--white: #FAFAFA` — Primary text on dark, light mode base
- `--gray: #8A8A8A` — Secondary text on dark, rules, dividers
- `--yellow: #FFD400` — Single accent (CTAs, active state, hero marker, hover highlights)
- `--danger: #E5484D` — Destructive admin actions only

## Folder Structure
```
/
├── server.ts                        # Unified Express server (API + Vite dev / prod static dist)
├── server/
│   ├── config.ts                    # Environment variables & path configuration
│   ├── i18n.ts                      # Bilingual { en, id } parsing, serialization & fallback helpers
│   ├── db.ts                        # SQLite schema, auto-migration & EN/ID default seed data
│   ├── export.ts                    # Server-side PDF (pdfkit) & PPTX (pptxgenjs) generation + disk cache
│   ├── middleware.ts                # JWT httpOnly cookie auth, CSRF, rate limiters & login lockout
│   ├── upload.ts                    # Multer MIME, size & magic-byte validation (/uploads & /storage/cv)
│   ├── validation.ts                # Zod schemas for bilingual payloads & URL sanitization
│   └── routes.ts                    # Public & protected admin REST API routes
├── scripts/
│   ├── seed.ts                      # Standalone database & admin seed script
│   └── migrate-bilingual.ts         # Standalone idempotent single-language -> { en, id } migration
├── src/
│   ├── main.tsx                     # React entry with BrowserRouter
│   ├── App.tsx                      # Root routes (ThemeProvider + I18nProvider)
│   ├── index.css                    # Tailwind v4 + strict palette CSS variables
│   ├── locales/
│   │   ├── en.json                  # English static UI copy
│   │   └── id.json                  # Indonesian static UI copy
│   ├── types/portfolio.ts           # Shared TypeScript interfaces (LocalizedText, CvFileMeta)
│   ├── lib/
│   │   ├── api.ts                   # Typed fetch/XHR client (cookies, CSRF, upload progress, export blobs)
│   │   ├── i18n.tsx                 # I18nProvider, detection (?lang > localStorage > navigator), Intl helpers
│   │   ├── icons.tsx                # Lucide icon mapper
│   │   ├── theme.tsx                # Light/dark theme provider
│   │   └── url.ts                   # Safe URL helper
│   ├── components/
│   │   ├── SafeImage.tsx            # Resilient image with monochrome fallback
│   │   ├── SkeletonLoader.tsx       # Page-load skeleton
│   │   ├── Toast.tsx                # Accessible toast notifications
│   │   ├── public/                  # Navbar, ExportMenu, Hero, About, Skills, Projects, Experience, Certifications, Contact, Footer, PortfolioRenderer
│   │   └── admin/                   # AdminLogin, AdminDashboard, LocalizedInput, ResumeTab, ProfileTab, SectionsTab, ProjectsTab, SkillsTab, ExperienceTab, CertificationsTab, SocialsTab, SeoTab, InboxTab
│   └── pages/
│       ├── PublicPortfolio.tsx
│       ├── AdminGate.tsx
│       └── NotFound.tsx
├── data/                            # Auto-created SQLite database (portfolio.db) & export-cache/
├── storage/cv/                      # Private randomized PDF resumes (not exposed statically)
├── uploads/                         # Auto-created uploaded public images
├── .env.example
├── index.html
├── metadata.json
└── package.json
```

## Setup & Deployment

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` and set your values:
   - `PORT=3000`
   - `ADMIN_PATH=/x-7f3k2-panel` (secret slug — never linked on the public site)
   - `ADMIN_USERNAME=admin`
   - `ADMIN_PASSWORD_HASH=` (bcrypt hash; generate with `npx tsx -e "import bcrypt from 'bcryptjs'; console.log(bcrypt.hashSync(process.argv[1], 12))" "your-strong-password"`)
   - `JWT_SECRET=` (optional strong random secret for persistent sessions across restarts)
   - `DEFAULT_CONTENT_LANG=en` (`en` or `id` — target language when migrating legacy single-language rows)
   - `MAX_CV_SIZE_MB=5` (maximum allowed CV PDF upload size in MB)
   - `CORS_ORIGINS=` (comma-separated allowed origins in production)
   - `APP_URL=` (public site URL for `sitemap.xml` and `robots.txt`)

3. **Migrate existing single-language database (runs automatically on server boot too)**
   ```bash
   npm run migrate:bilingual
   # Or specify the source language explicitly:
   npm run migrate:bilingual -- --default-lang=id
   ```

4. **Seed database (optional — auto-seeds EN/ID sample content on first boot)**
   ```bash
   npm run seed
   npm run seed -- --force
   ```

5. **Run in development / build for production**
   ```bash
   npm run dev
   npm run build && npm start
   ```

## REST API Endpoints

### Public (Read-only + Contact)
- `GET /api/portfolio` — Visible sections, bilingual `{ en, id }` content, and `cv_files` metadata (without download counts)
- `GET /api/export/pdf?lang=en|id` — Rate-limited, disk-cached A4 PDF portfolio download
- `GET /api/export/slides?lang=en|id` — Rate-limited, disk-cached 16:9 `.pptx` slide deck download
- `GET /api/cv?lang=en|id` — Stream private CV PDF with language fallback and download counter increment
- `POST /api/contact` — Submit contact message (rate-limited, honeypot + Zod validated)
- `GET /api/route-check?path=...` — Timing-safe check against `ADMIN_PATH`
- `GET /robots.txt` — Excludes `/api/` and never mentions `ADMIN_PATH`
- `GET /sitemap.xml` — Public root URL only

### Admin Auth (`/api/admin/auth/*`, `X-Robots-Tag: noindex, nofollow`)
- `GET /api/admin/auth/csrf` — Issue CSRF double-submit token cookie & header value
- `GET /api/admin/auth/status` — Check whether admin is configured & authenticated
- `POST /api/admin/auth/setup` — One-time first-run owner account creation
- `POST /api/admin/auth/login` — Sign in with bcrypt verification, rate limit, and lockout
- `POST /api/admin/auth/logout` — Clear httpOnly JWT session cookie

### Admin Protected (JWT `httpOnly` Cookie + CSRF `X-CSRF-Token` Header)
- `GET /api/admin/portfolio` — Full snapshot including hidden sections, unread count & CV download stats
- `POST /api/admin/publish` — Update published timestamp & invalidate export cache
- `PUT /api/admin/profile` — Update profile fields (bilingual)
- `PUT /api/admin/seo` — Update bilingual title, description, and OG image
- `PUT /api/admin/sections` — Update bilingual section labels, visibility, and sort order
- `POST /api/admin/skills`, `PUT /api/admin/skills/:id`, `DELETE /api/admin/skills/:id`
- `POST /api/admin/projects`, `PUT /api/admin/projects/:id`, `DELETE /api/admin/projects/:id`, `PUT /api/admin/projects/reorder`
- `POST /api/admin/experiences`, `PUT /api/admin/experiences/:id`, `DELETE /api/admin/experiences/:id`
- `POST /api/admin/certifications`, `PUT /api/admin/certifications/:id`, `DELETE /api/admin/certifications/:id`
- `POST /api/admin/socials`, `PUT /api/admin/socials/:id`, `DELETE /api/admin/socials/:id`
- `GET /api/admin/messages`, `PATCH /api/admin/messages/:id`, `DELETE /api/admin/messages/:id`
- `POST /api/admin/upload/image` — Validate & store public JPEG/PNG/WebP image
- `GET /api/admin/cv` — List EN/ID CV metadata with download counts
- `GET /api/admin/cv/:lang/preview` — Inline authenticated PDF preview stream
- `POST /api/admin/cv/:lang` — Upload or replace EN/ID PDF CV (private UUID storage, `%PDF-` magic-byte check)
- `DELETE /api/admin/cv/:lang` — Delete EN/ID PDF CV from DB & private disk
