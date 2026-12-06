-- ============================================================================
-- Fresh Graduate Personal Portfolio — MySQL Schema & Sample Seed
-- Compatible with Laragon, XAMPP, MySQL 8+, and MariaDB 10.4+ (phpMyAdmin)
-- ============================================================================
-- How to import:
--   1. Start MySQL in Laragon or XAMPP.
--   2. Open phpMyAdmin (http://localhost/phpmyadmin) -> Import -> choose this file.
--   3. Or via CLI: mysql -u root < database/portfolio_mysql.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `portfolio_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `portfolio_db`;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` INT PRIMARY KEY,
  `username` VARCHAR(64) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` VARCHAR(40) NOT NULL,
  `updated_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `profile` (
  `id` INT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `headline` TEXT NOT NULL,
  `tagline` TEXT NOT NULL,
  `bio` MEDIUMTEXT NOT NULL,
  `secondary_bio` MEDIUMTEXT NOT NULL,
  `location` VARCHAR(120) NOT NULL DEFAULT '',
  `email` VARCHAR(160) NOT NULL DEFAULT '',
  `availability` TEXT NOT NULL,
  `years_experience` VARCHAR(40) NOT NULL DEFAULT '3.82 / 4.0',
  `projects_shipped` VARCHAR(40) NOT NULL DEFAULT '6',
  `photo_url` VARCHAR(500) NOT NULL DEFAULT '',
  `cv_url` VARCHAR(500) NOT NULL DEFAULT '',
  `cv_filename` VARCHAR(255) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_settings` (
  `id` INT PRIMARY KEY,
  `title` TEXT NOT NULL,
  `description` TEXT NOT NULL,
  `og_image_url` VARCHAR(500) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sections` (
  `id` VARCHAR(40) PRIMARY KEY,
  `label` TEXT NOT NULL,
  `visible` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `skills` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `category` TEXT NOT NULL,
  `level` TEXT NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'Code2',
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `projects` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` TEXT NOT NULL,
  `summary` TEXT NOT NULL,
  `description` MEDIUMTEXT NOT NULL,
  `category` TEXT NOT NULL,
  `tech_tags` TEXT NOT NULL,
  `thumbnail_url` VARCHAR(500) NOT NULL DEFAULT '',
  `live_url` VARCHAR(500) NOT NULL DEFAULT '',
  `repo_url` VARCHAR(500) NOT NULL DEFAULT '',
  `year` VARCHAR(20) NOT NULL DEFAULT '2026',
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `experiences` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `type` VARCHAR(20) NOT NULL,
  `role` TEXT NOT NULL,
  `organization` VARCHAR(160) NOT NULL,
  `location` VARCHAR(120) NOT NULL DEFAULT '',
  `start_date` VARCHAR(40) NOT NULL,
  `end_date` TEXT NOT NULL,
  `description` MEDIUMTEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `certifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` TEXT NOT NULL,
  `issuer` VARCHAR(140) NOT NULL,
  `issue_date` VARCHAR(40) NOT NULL,
  `credential_id` VARCHAR(100) NOT NULL DEFAULT '',
  `credential_url` VARCHAR(500) NOT NULL DEFAULT '',
  `notes` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_links` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `platform` VARCHAR(80) NOT NULL,
  `label` VARCHAR(160) NOT NULL,
  `url` VARCHAR(500) NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'Globe',
  `sort_order` INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `messages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `subject` VARCHAR(200) NOT NULL DEFAULT '',
  `body` MEDIUMTEXT NOT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cv_files` (
  `lang` VARCHAR(5) PRIMARY KEY,
  `stored_filename` VARCHAR(255) NOT NULL,
  `original_filename` VARCHAR(255) NOT NULL,
  `size_bytes` INT NOT NULL,
  `mime_type` VARCHAR(80) NOT NULL DEFAULT 'application/pdf',
  `download_count` INT NOT NULL DEFAULT 0,
  `uploaded_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `site_meta` (
  `key` VARCHAR(80) PRIMARY KEY,
  `value` TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note: Sample fresh-graduate data is also inserted automatically when you run
-- `npm run dev` or `npm run seed`. No admin account is pre-seeded here for
-- security — visit your ADMIN_PATH URL (default: /x-7f3k2-panel) to claim it!

INSERT IGNORE INTO `profile` (
  `id`, `name`, `headline`, `tagline`, `bio`, `secondary_bio`, `location`, `email`,
  `availability`, `years_experience`, `projects_shipped`, `photo_url`, `cv_url`, `cv_filename`, `updated_at`
) VALUES (
  1,
  'Raka Pratama',
  '{"en":"Junior Full-Stack Developer · Fresh Graduate","id":"Junior Full-Stack Developer · Fresh Graduate"}',
  '{"en":"Computer Science graduate building clean, fast, and practical web applications with React, Node.js, and MySQL.","id":"Lulusan Ilmu Komputer yang membangun aplikasi web rapi, cepat, dan fungsional dengan React, Node.js, dan MySQL."}',
  '{"en":"I recently graduated with a B.Sc. in Computer Science (2026), focusing on modern web development and relational databases. Through my final thesis, internship, and campus organization projects, I enjoy turning everyday problems into simple, maintainable interfaces and clean REST APIs.","id":"Saya baru lulus dari jurusan Ilmu Komputer (2026) dengan fokus pada pengembangan web modern dan basis data relasional. Melalui skripsi, magang, dan proyek organisasi kampus, saya terbiasa mengubah masalah sehari-hari menjadi antarmuka yang sederhana dan REST API yang rapi."}',
  '{"en":"I am eager to join an engineering team where I can contribute from day one, learn good code review habits, and grow across frontend and backend fundamentals.","id":"Saya siap bergabung dengan tim engineering untuk berkontribusi sejak hari pertama, belajar praktik code review yang baik, serta berkembang di fondasi frontend dan backend."}',
  'Bandung, Indonesia',
  'raka.pratama@example.com',
  '{"en":"Open to full-time, internship & freelance roles","id":"Terbuka untuk posisi full-time, magang & freelance"}',
  '3.82 / 4.0',
  '6',
  '/src/assets/images/hero_portrait_1796464728793.jpg',
  '',
  '',
  '2026-01-01T00:00:00.000Z'
);

INSERT IGNORE INTO `seo_settings` (`id`, `title`, `description`, `og_image_url`, `updated_at`) VALUES (
  1,
  '{"en":"Raka Pratama — Junior Web Developer Portfolio","id":"Raka Pratama — Portofolio Junior Web Developer"}',
  '{"en":"Fresh graduate portfolio of Raka Pratama showcasing web projects, technical skills, internship experience, and education.","id":"Portofolio fresh graduate Raka Pratama berisi proyek web, keahlian teknis, pengalaman magang, dan pendidikan."}',
  '/src/assets/images/project_ledger_1796464730513.jpg',
  '2026-01-01T00:00:00.000Z'
);

INSERT IGNORE INTO `sections` (`id`, `label`, `visible`, `sort_order`) VALUES
  ('hero', '{"en":"Home","id":"Beranda"}', 1, 0),
  ('about', '{"en":"About","id":"Tentang"}', 1, 1),
  ('projects', '{"en":"Projects","id":"Proyek"}', 1, 2),
  ('skills', '{"en":"Skills","id":"Keahlian"}', 1, 3),
  ('experience', '{"en":"Education & Exp","id":"Pendidikan & Pengalaman"}', 1, 4),
  ('certifications', '{"en":"Certificates","id":"Sertifikat"}', 1, 5),
  ('contact', '{"en":"Contact","id":"Kontak"}', 1, 6);

INSERT IGNORE INTO `site_meta` (`key`, `value`) VALUES
  ('last_published_at', '2026-01-01T00:00:00.000Z');
