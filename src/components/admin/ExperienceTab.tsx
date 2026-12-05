import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import type { ExperienceItem } from '../../types/portfolio';
import { LocalizedInput, missingLangBadge } from './LocalizedInput';

interface ExperienceTabProps {
  experiences: ExperienceItem[];
  onChange: (items: ExperienceItem[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_EXP: Omit<ExperienceItem, 'id' | 'sort_order'> = {
  type: 'experience',
  role: { en: '', id: '' },
  organization: '',
  location: '',
  start_date: '',
  end_date: { en: 'Present', id: 'Sekarang' },
  description: { en: '', id: '' },
};

export function ExperienceTab({ experiences, onChange, onToast }: ExperienceTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_EXP);
  const [saving, setSaving] = useState(false);

  const startEdit = (item: ExperienceItem) => {
    setEditingId(item.id);
    setForm({
      type: item.type,
      role: item.role,
      organization: item.organization,
      location: item.location,
      start_date: item.start_date,
      end_date: item.end_date,
      description: item.description,
    });
  };

  const reset = () => {
    setEditingId(null);
    setForm(EMPTY_EXP);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId !== null) {
        const res = await adminApi.updateExperience(editingId, form);
        onChange(
          experiences.map((x) => (x.id === editingId ? res.experience : x)),
          res.last_published_at
        );
        onToast('success', 'Entry updated.');
      } else {
        const res = await adminApi.createExperience(form);
        onChange([...experiences, res.experience], res.last_published_at);
        onToast('success', 'Entry added.');
      }
      reset();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: ExperienceItem) => {
    try {
      const res = await adminApi.deleteExperience(item.id);
      onChange(
        experiences.filter((x) => x.id !== item.id),
        res.last_published_at
      );
      if (editingId === item.id) reset();
      onToast('success', `Removed "${item.role.en || item.role.id}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete entry.');
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 05</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          Experience &amp; Education
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Manage your work history and academic degrees in English and Indonesian.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
            {editingId !== null ? 'Edit entry' : 'Add entry'}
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
            <label htmlFor="ex-type" className={labelClass}>
              Type
            </label>
            <select
              id="ex-type"
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as 'experience' | 'education' })
              }
              className={inputClass}
            >
              <option value="experience">Experience</option>
              <option value="education">Education</option>
            </select>
          </div>
          <div>
            <label htmlFor="ex-org" className={labelClass}>
              {form.type === 'education' ? 'Institution *' : 'Organization *'}
            </label>
            <input
              id="ex-org"
              type="text"
              required
              maxLength={140}
              value={form.organization}
              onChange={(e) => setForm({ ...form, organization: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="ex-loc" className={labelClass}>
              Location
            </label>
            <input
              id="ex-loc"
              type="text"
              maxLength={100}
              placeholder="Amsterdam, NL"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="ex-start" className={labelClass}>
              Start *
            </label>
            <input
              id="ex-start"
              type="text"
              required
              maxLength={32}
              placeholder="2023"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <LocalizedInput
          idPrefix="ex-role"
          label={form.type === 'education' ? 'Degree / Program' : 'Role / Title'}
          required
          maxLength={140}
          value={form.role}
          onChange={(role) => setForm({ ...form, role })}
        />

        <LocalizedInput
          idPrefix="ex-end"
          label="End Date"
          required
          maxLength={32}
          value={form.end_date}
          onChange={(end_date) => setForm({ ...form, end_date })}
          placeholderEn="Present"
          placeholderId="Sekarang"
        />

        <LocalizedInput
          idPrefix="ex-desc"
          label="Description"
          multiline
          rows={3}
          maxLength={1500}
          value={form.description}
          onChange={(description) => setForm({ ...form, description })}
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>{saving ? 'Saving...' : editingId !== null ? 'Update entry' : 'Add entry'}</span>
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {experiences.length} entr{experiences.length === 1 ? 'y' : 'ies'}
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {experiences.map((item) => {
            const role = item.role.en || item.role.id;
            const endDate = item.end_date.en || item.end_date.id;
            const missing =
              missingLangBadge(item.role) ||
              missingLangBadge(item.end_date) ||
              missingLangBadge(item.description);
            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-[var(--bg)]"
              >
                <div className="min-w-0">
                  <p className="font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
                    {item.type} · {item.start_date} — {endDate}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text)]">{role}</p>
                    {missing && (
                      <span className="rounded-[2px] bg-[#FFD400] px-1 py-0.5 font-mono-index text-[9px] font-semibold uppercase text-[#0A0A0A]">
                        {missing} EMPTY
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {item.organization}
                    {item.location ? ` · ${item.location}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    aria-label={`Edit ${role}`}
                    className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={`Delete ${role}`}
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
