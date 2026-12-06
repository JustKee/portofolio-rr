import { ArrowRight, FileText, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import type { Profile } from '../../types/portfolio';
import { SafeImage } from '../SafeImage';
import { LocalizedInput } from './LocalizedInput';

interface ProfileTabProps {
  profile: Profile;
  onUpdated: (profile: Profile, publishedAt: string) => void;
  onOpenResume: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ProfileTab({
  profile,
  onUpdated,
  onOpenResume,
  onToast,
}: ProfileTabProps) {
  const [form, setForm] = useState({
    name: profile.name,
    headline: profile.headline,
    tagline: profile.tagline,
    bio: profile.bio,
    secondary_bio: profile.secondary_bio,
    location: profile.location,
    email: profile.email,
    availability: profile.availability,
    years_experience: profile.years_experience,
    projects_shipped: profile.projects_shipped,
    photo_url: profile.photo_url,
  });
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm({
      name: profile.name,
      headline: profile.headline,
      tagline: profile.tagline,
      bio: profile.bio,
      secondary_bio: profile.secondary_bio,
      location: profile.location,
      email: profile.email,
      availability: profile.availability,
      years_experience: profile.years_experience,
      projects_shipped: profile.projects_shipped,
      photo_url: profile.photo_url,
    });
  }, [profile]);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await adminApi.uploadImage(file);
      const next = { ...form, photo_url: uploaded.url };
      setForm(next);
      const res = await adminApi.updateProfile(next);
      onUpdated(res.profile, res.last_published_at);
      onToast('success', 'Profile photo uploaded and saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminApi.updateProfile(form);
      onUpdated(res.profile, res.last_published_at);
      onToast('success', 'Profile details saved and published.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 01</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          Profile
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Edit identity, portrait, and bilingual EN/ID copy. If one language is empty, visitors see the other as fallback.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
            Portrait Photo
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            JPEG, PNG, or WebP up to 5 MB. Cropped 4:5, grayscale by default with color on hover.
          </p>
          <div className="mt-4 flex items-center gap-4">
            <div className="aspect-[4/5] w-16 shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
              <SafeImage
                src={form.photo_url}
                alt={form.name}
                fallbackLabel={form.name}
                variant="portrait"
                containerClassName="h-full w-full"
              />
            </div>
            <div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{uploadingPhoto ? 'Uploading...' : 'Upload photo'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} />
              <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
                Resume / CV Files
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
              Manage separate English and Indonesian PDF resumes with private storage, inline preview, and download counters.
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              onClick={onOpenResume}
              className="inline-flex h-9 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400]"
            >
              <span>Open Resume / CV</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="pf-name" className={labelClass}>
              Full Name *
            </label>
            <input
              id="pf-name"
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="pf-location" className={labelClass}>
              Location
            </label>
            <input
              id="pf-location"
              type="text"
              maxLength={120}
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="pf-email" className={labelClass}>
              Public Email
            </label>
            <input
              id="pf-email"
              type="email"
              maxLength={160}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pf-years" className={labelClass}>
              GPA / Highlight Stat
            </label>
            <input
              id="pf-years"
              type="text"
              maxLength={20}
              placeholder="3.82 / 4.0"
              value={form.years_experience}
              onChange={(e) => setForm({ ...form, years_experience: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="pf-shipped" className={labelClass}>
              Projects Count
            </label>
            <input
              id="pf-shipped"
              type="text"
              maxLength={20}
              placeholder="6"
              value={form.projects_shipped}
              onChange={(e) => setForm({ ...form, projects_shipped: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <LocalizedInput
          idPrefix="pf-headline"
          label="Role / Headline"
          required
          maxLength={160}
          value={form.headline}
          onChange={(headline) => setForm({ ...form, headline })}
          placeholderEn="Junior Full-Stack Developer · Fresh Graduate"
          placeholderId="Junior Full-Stack Developer · Fresh Graduate"
        />

        <LocalizedInput
          idPrefix="pf-tagline"
          label="Hero Tagline"
          maxLength={240}
          value={form.tagline}
          onChange={(tagline) => setForm({ ...form, tagline })}
        />

        <LocalizedInput
          idPrefix="pf-avail"
          label="Availability"
          maxLength={180}
          value={form.availability}
          onChange={(availability) => setForm({ ...form, availability })}
          placeholderEn="Open for entry-level & internship roles"
          placeholderId="Terbuka untuk posisi fresh graduate & magang"
        />

        <LocalizedInput
          idPrefix="pf-bio"
          label="Primary Bio"
          required
          multiline
          rows={4}
          maxLength={2000}
          value={form.bio}
          onChange={(bio) => setForm({ ...form, bio })}
        />

        <LocalizedInput
          idPrefix="pf-bio2"
          label="Secondary Bio Paragraph"
          multiline
          rows={3}
          maxLength={2000}
          value={form.secondary_bio}
          onChange={(secondary_bio) => setForm({ ...form, secondary_bio })}
        />

        <div className="flex justify-end border-t border-[var(--border)] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center rounded-[2px] bg-[#FFD400] px-5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
