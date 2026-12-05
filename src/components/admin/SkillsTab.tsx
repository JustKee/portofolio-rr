import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import { getLucideIcon, SKILL_ICON_OPTIONS } from '../../lib/icons';
import type { LocalizedText, Skill } from '../../types/portfolio';
import { LocalizedInput, missingLangBadge } from './LocalizedInput';

interface SkillsTabProps {
  skills: Skill[];
  onChange: (skills: Skill[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_SKILL: {
  name: string;
  category: LocalizedText;
  level: LocalizedText;
  icon: string;
} = {
  name: '',
  category: { en: 'Frontend', id: 'Frontend' },
  level: { en: 'Advanced', id: 'Mahir' },
  icon: 'Code2',
};

export function SkillsTab({ skills, onChange, onToast }: SkillsTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_SKILL);
  const [saving, setSaving] = useState(false);

  const startEdit = (skill: Skill) => {
    setEditingId(skill.id);
    setForm({
      name: skill.name,
      category: skill.category,
      level: skill.level,
      icon: skill.icon,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_SKILL);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId !== null) {
        const res = await adminApi.updateSkill(editingId, form);
        onChange(
          skills.map((s) => (s.id === editingId ? res.skill : s)),
          res.last_published_at
        );
        onToast('success', `Updated "${res.skill.name}".`);
      } else {
        const res = await adminApi.createSkill(form);
        onChange([...skills, res.skill], res.last_published_at);
        onToast('success', `Added "${res.skill.name}".`);
      }
      resetForm();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save skill.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (skill: Skill) => {
    try {
      const res = await adminApi.deleteSkill(skill.id);
      onChange(
        skills.filter((s) => s.id !== skill.id),
        res.last_published_at
      );
      if (editingId === skill.id) resetForm();
      onToast('success', `Removed "${skill.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete skill.');
    }
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="section-kicker">CMS / 04</p>
        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
          Skills
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Grouped automatically by category in each language.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
            {editingId !== null ? 'Edit skill' : 'Add skill'}
          </h3>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sk-name" className={labelClass}>
              Name *
            </label>
            <input
              id="sk-name"
              type="text"
              required
              maxLength={80}
              placeholder="TypeScript"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="sk-icon" className={labelClass}>
              Icon
            </label>
            <select
              id="sk-icon"
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
              className={inputClass}
            >
              {SKILL_ICON_OPTIONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <LocalizedInput
          idPrefix="sk-cat"
          label="Category"
          required
          maxLength={60}
          value={form.category}
          onChange={(category) => setForm({ ...form, category })}
          placeholderEn="Frontend"
          placeholderId="Frontend"
        />

        <LocalizedInput
          idPrefix="sk-level"
          label="Level"
          maxLength={40}
          value={form.level}
          onChange={(level) => setForm({ ...form, level })}
          placeholderEn="Expert"
          placeholderId="Ahli"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>
              {saving ? 'Saving...' : editingId !== null ? 'Update skill' : 'Add skill'}
            </span>
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {skills.length} skill{skills.length === 1 ? '' : 's'}
        </div>
        {skills.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
            No skills added yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {skills.map((skill) => {
              const Icon = getLucideIcon(skill.icon);
              const missing =
                missingLangBadge(skill.category) || missingLangBadge(skill.level);
              const catDisplay = skill.category.en || skill.category.id;
              const lvlDisplay = skill.level.en || skill.level.id;
              return (
                <li
                  key={skill.id}
                  className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-[var(--bg)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-[var(--text)]">
                          {skill.name}
                        </p>
                        {missing && (
                          <span className="rounded-[2px] bg-[#FFD400] px-1 py-0.5 font-mono-index text-[9px] font-semibold uppercase text-[#0A0A0A]">
                            {missing} EMPTY
                          </span>
                        )}
                      </div>
                      <p className="font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
                        {catDisplay}
                        {lvlDisplay ? ` · ${lvlDisplay}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(skill)}
                      aria-label={`Edit ${skill.name}`}
                      className="rounded-[2px] p-2 text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(skill)}
                      aria-label={`Delete ${skill.name}`}
                      className="rounded-[2px] p-2 text-[#E5484D] hover:bg-[#E5484D] hover:text-[#0A0A0A]"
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
