import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import { getLucideIcon, SOCIAL_ICON_OPTIONS } from '../../lib/icons';
import type { SocialLink } from '../../types/portfolio';

interface SocialsTabProps {
  socials: SocialLink[];
  onChange: (items: SocialLink[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_SOCIAL = {
  platform: '',
  label: '',
  url: '',
  icon: 'Globe',
};

export function SocialsTab({ socials, onChange, onToast }: SocialsTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_SOCIAL);
  const [saving, setSaving] = useState(false);

  const startEdit = (item: SocialLink) => {
    setEditingId(item.id);
    setForm({
      platform: item.platform,
      label: item.label,
      url: item.url,
      icon: item.icon,
    });
  };

  const reset = () => {
    setEditingId(null);
    setForm(EMPTY_SOCIAL);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId !== null) {
        const res = await adminApi.updateSocial(editingId, form);
        onChange(
          socials.map((s) => (s.id === editingId ? res.social : s)),
          res.last_published_at
        );
        onToast('success', 'Social link updated.');
      } else {
        const res = await adminApi.createSocial(form);
        onChange([...socials, res.social], res.last_published_at);
        onToast('success', 'Social link added.');
      }
      reset();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save link.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: SocialLink) => {
    try {
      const res = await adminApi.deleteSocial(item.id);
      onChange(
        socials.filter((s) => s.id !== item.id),
        res.last_published_at
      );
      if (editingId === item.id) reset();
      onToast('success', `Removed "${item.platform}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete link.');
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 07</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          Social Links
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Shown in the Contact section directory. Supports https:// and mailto: links.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
            {editingId !== null ? 'Edit link' : 'Add link'}
          </h3>
          {editingId !== null && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="so-platform" className={labelClass}>
              Platform
            </label>
            <input
              id="so-platform"
              type="text"
              required
              maxLength={50}
              placeholder="GitHub"
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="so-label" className={labelClass}>
              Label
            </label>
            <input
              id="so-label"
              type="text"
              required
              maxLength={120}
              placeholder="github.com/username"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="so-url" className={labelClass}>
              URL
            </label>
            <input
              id="so-url"
              type="text"
              required
              maxLength={500}
              placeholder="https://... or mailto:..."
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="so-icon" className={labelClass}>
              Icon
            </label>
            <select
              id="so-icon"
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
              className={inputClass}
            >
              {SOCIAL_ICON_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>{saving ? 'Saving...' : editingId !== null ? 'Update link' : 'Add link'}</span>
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {socials.length} link{socials.length === 1 ? '' : 's'}
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {socials.map((item) => {
            const Icon = getLucideIcon(item.icon);
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[var(--bg)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text)]">{item.platform}</p>
                    <p className="truncate font-mono-index text-[11px] text-[var(--text-muted)]">
                      {item.label}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    aria-label={`Edit ${item.platform}`}
                    className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={`Delete ${item.platform}`}
                    className="rounded-[2px] p-1.5 text-[#E5484D] hover:bg-[#E5484D] hover:text-[#0A0A0A]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
