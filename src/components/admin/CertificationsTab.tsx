import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import type { Certification } from '../../types/portfolio';
import { LocalizedInput, missingLangBadge } from './LocalizedInput';

interface CertificationsTabProps {
  certifications: Certification[];
  onChange: (items: Certification[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_CERT: Omit<Certification, 'id' | 'sort_order'> = {
  title: { en: '', id: '' },
  issuer: '',
  issue_date: '',
  credential_id: '',
  credential_url: '',
  notes: { en: '', id: '' },
};

export function CertificationsTab({
  certifications,
  onChange,
  onToast,
}: CertificationsTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_CERT);
  const [saving, setSaving] = useState(false);

  const startEdit = (item: Certification) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      issuer: item.issuer,
      issue_date: item.issue_date,
      credential_id: item.credential_id,
      credential_url: item.credential_url,
      notes: item.notes ?? { en: '', id: '' },
    });
  };

  const reset = () => {
    setEditingId(null);
    setForm(EMPTY_CERT);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId !== null) {
        const res = await adminApi.updateCertification(editingId, form);
        onChange(
          certifications.map((c) => (c.id === editingId ? res.certification : c)),
          res.last_published_at
        );
        onToast('success', 'Certification updated.');
      } else {
        const res = await adminApi.createCertification(form);
        onChange([...certifications, res.certification], res.last_published_at);
        onToast('success', 'Certification added.');
      }
      reset();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save certification.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Certification) => {
    try {
      const res = await adminApi.deleteCertification(item.id);
      onChange(
        certifications.filter((c) => c.id !== item.id),
        res.last_published_at
      );
      if (editingId === item.id) reset();
      onToast('success', `Removed "${item.title.en || item.title.id}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete certification.');
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 06</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          Certifications
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Verified credentials, issuing bodies, notes, and verification links.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
            {editingId !== null ? 'Edit certification' : 'Add certification'}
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

        <LocalizedInput
          idPrefix="ce-title"
          label="Title"
          required
          maxLength={160}
          value={form.title}
          onChange={(title) => setForm({ ...form, title })}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ce-issuer" className={labelClass}>
              Issuer *
            </label>
            <input
              id="ce-issuer"
              type="text"
              required
              maxLength={120}
              value={form.issuer}
              onChange={(e) => setForm({ ...form, issuer: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="ce-date" className={labelClass}>
              Year / Date *
            </label>
            <input
              id="ce-date"
              type="text"
              required
              maxLength={32}
              placeholder="2025"
              value={form.issue_date}
              onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="ce-id" className={labelClass}>
              Credential ID
            </label>
            <input
              id="ce-id"
              type="text"
              maxLength={80}
              value={form.credential_id}
              onChange={(e) => setForm({ ...form, credential_id: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="ce-url" className={labelClass}>
              Verification URL
            </label>
            <input
              id="ce-url"
              type="url"
              placeholder="https://..."
              value={form.credential_url}
              onChange={(e) => setForm({ ...form, credential_url: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <LocalizedInput
          idPrefix="ce-notes"
          label="Notes (optional)"
          multiline
          rows={2}
          maxLength={400}
          value={form.notes}
          onChange={(notes) => setForm({ ...form, notes })}
          placeholderEn="Focus area, renewal note, or distinction"
          placeholderId="Bidang fokus, catatan pembaruan, atau predikat"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>
              {saving ? 'Saving...' : editingId !== null ? 'Update' : 'Add certification'}
            </span>
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {certifications.length} certification{certifications.length === 1 ? '' : 's'}
        </div>
        {certifications.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
            No certifications added yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {certifications.map((cert) => {
              const title = cert.title.en || cert.title.id;
              const missing =
                missingLangBadge(cert.title) ||
                missingLangBadge(cert.notes ?? { en: '', id: '' });
              return (
                <li
                  key={cert.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[var(--bg)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">{title}</p>
                      {missing && (
                        <span className="shrink-0 rounded-[2px] bg-[#FFD400] px-1 py-0.5 font-mono-index text-[9px] font-semibold uppercase text-[#0A0A0A]">
                          {missing} EMPTY
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono-index text-[11px] text-[var(--text-muted)]">
                      {cert.issuer} · {cert.issue_date}
                      {cert.credential_id ? ` · ${cert.credential_id}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(cert)}
                      aria-label={`Edit ${title}`}
                      className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(cert)}
                      aria-label={`Delete ${title}`}
                      className="rounded-[2px] p-1.5 text-[#E5484D] hover:bg-[#E5484D] hover:text-[#0A0A0A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
