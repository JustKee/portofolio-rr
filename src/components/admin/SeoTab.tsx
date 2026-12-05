import { Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import type { SeoSettings } from '../../types/portfolio';
import { SafeImage } from '../SafeImage';
import { LocalizedInput } from './LocalizedInput';

interface SeoTabProps {
  seo: SeoSettings;
  onUpdated: (seo: SeoSettings, publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function SeoTab({ seo, onUpdated, onToast }: SeoTabProps) {
  const [form, setForm] = useState({
    title: seo.title,
    description: seo.description,
    og_image_url: seo.og_image_url,
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm({
      title: seo.title,
      description: seo.description,
      og_image_url: seo.og_image_url,
    });
  }, [seo]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await adminApi.uploadImage(file);
      setForm((prev) => ({ ...prev, og_image_url: uploaded.url }));
      onToast('success', 'Open Graph image uploaded. Save SEO settings to publish.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminApi.updateSeo(form);
      onUpdated(res.seo, res.last_published_at);
      onToast('success', 'SEO settings saved and published.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save SEO settings.');
    } finally {
      setSaving(false);
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 08</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          SEO &amp; Sharing
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Updates document title and meta description per active language. Admin routes always emit a noindex header.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <LocalizedInput
          idPrefix="seo-title"
          label="Page Title"
          required
          showCount
          maxLength={120}
          value={form.title}
          onChange={(title) => setForm({ ...form, title })}
        />

        <LocalizedInput
          idPrefix="seo-desc"
          label="Meta Description"
          required
          multiline
          rows={3}
          showCount
          maxLength={320}
          value={form.description}
          onChange={(description) => setForm({ ...form, description })}
        />

        <div>
          <p className={labelClass}>Open Graph Image</p>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="aspect-[16/9] w-44 shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
              <SafeImage
                src={form.og_image_url}
                alt="Open Graph preview"
                fallbackLabel="OG Image"
                grayscale={false}
                containerClassName="h-full w-full"
              />
            </div>
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-9 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 text-xs font-medium text-[var(--text)] hover:border-[#FFD400] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{uploading ? 'Uploading...' : 'Upload share image'}</span>
              </button>
              <p className="text-xs text-[var(--text-muted)]">
                Recommended 1200×630 JPEG, PNG, or WebP (max 5 MB).
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--border)] pt-4">
          <p className={labelClass}>Snippet Preview (EN / ID)</p>
          <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-mono-index text-[10px] uppercase text-[var(--text-muted)]">EN</p>
              <p className="mt-1 font-display truncate text-sm font-bold text-[var(--text)]">
                {form.title.en || form.title.id}
              </p>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                {form.description.en || form.description.id}
              </p>
            </div>
            <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-mono-index text-[10px] uppercase text-[var(--text-muted)]">ID</p>
              <p className="mt-1 font-display truncate text-sm font-bold text-[var(--text)]">
                {form.title.id || form.title.en}
              </p>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                {form.description.id || form.description.en}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center rounded-[2px] bg-[#FFD400] px-5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save SEO settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
