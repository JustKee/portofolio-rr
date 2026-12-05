export type Lang = 'en' | 'id';

export interface LocalizedText {
  en: string;
  id: string;
}

export interface CvFileMeta {
  lang: Lang;
  original_filename: string;
  size_bytes: number;
  uploaded_at: string;
  download_count?: number;
}

export interface CvFilesMap {
  en: CvFileMeta | null;
  id: CvFileMeta | null;
}

export type SectionId =
  | 'hero'
  | 'about'
  | 'skills'
  | 'projects'
  | 'experience'
  | 'certifications'
  | 'contact';

export interface Profile {
  id: number;
  name: string;
  headline: LocalizedText;
  tagline: LocalizedText;
  bio: LocalizedText;
  secondary_bio: LocalizedText;
  location: string;
  email: string;
  availability: LocalizedText;
  years_experience: string;
  projects_shipped: string;
  photo_url: string;
  updated_at?: string;
}

export interface SeoSettings {
  id: number;
  title: LocalizedText;
  description: LocalizedText;
  og_image_url: string;
  updated_at?: string;
}

export interface SectionConfig {
  id: SectionId;
  label: LocalizedText;
  visible: boolean;
  sort_order: number;
}

export interface Skill {
  id: number;
  name: string;
  category: LocalizedText;
  level: LocalizedText;
  icon: string;
  sort_order: number;
}

export interface Project {
  id: number;
  title: LocalizedText;
  summary: LocalizedText;
  description: LocalizedText;
  category: LocalizedText;
  tech_tags: string[];
  thumbnail_url: string;
  live_url: string;
  repo_url: string;
  year: string;
  featured: boolean;
  sort_order: number;
}

export interface ExperienceItem {
  id: number;
  type: 'experience' | 'education';
  role: LocalizedText;
  organization: string;
  location: string;
  start_date: string;
  end_date: LocalizedText;
  description: LocalizedText;
  sort_order: number;
}

export interface Certification {
  id: number;
  title: LocalizedText;
  issuer: string;
  issue_date: string;
  credential_id: string;
  credential_url: string;
  notes: LocalizedText;
  sort_order: number;
}

export interface SocialLink {
  id: number;
  platform: string;
  label: string;
  url: string;
  icon: string;
  sort_order: number;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface PortfolioData {
  profile: Profile;
  seo: SeoSettings;
  sections: SectionConfig[];
  skills: Skill[];
  projects: Project[];
  experiences: ExperienceItem[];
  certifications: Certification[];
  social_links: SocialLink[];
  cv_files: CvFilesMap;
  max_cv_size_mb?: number;
  last_published_at: string;
  unread_messages?: number;
}

export interface AdminAuthStatus {
  configured: boolean;
  source: 'env' | 'db' | 'none';
  envHashInvalid?: boolean;
  authenticated: boolean;
  username: string | null;
  expiresAt: number | null;
  csrfToken: string;
}
