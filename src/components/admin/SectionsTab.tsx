import { AlertTriangle, ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../lib/api';
import type { Lang, SectionConfig } from '../../types/portfolio';
import { missingLangBadge } from './LocalizedInput';

interface SectionsTabProps {
  sections: SectionConfig[];
  onChange: (sections: SectionConfig[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function SectionsTab({ sections, onChange, onToast }: SectionsTabProps) {
  const [draft, setDraft] = useState<SectionConfig[]>(sections);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft([...sections].sort((a, b) => a.sort_order - b.sort_order));
  }, [sections]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= draft.length || from === to) return;
    const copy = [...draft];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    setDraft(copy.map((s, idx) => ({ ...s, sort_order: idx })));
  };

  const toggleVisible = (index: number) => {
    setDraft((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, visible: !s.visible } : s))
    );
  };

  const updateLabel = (index: number, lang: Lang, text: string) => {
    setDraft((prev) =>
      prev.map((s, idx) =>
        idx === index ? { ...s, label: { ...s.label, [lang]: text } } : s
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const normalized = draft.map((s, idx) => {
        const en = s.label.en.trim();
        const id = s.label.id.trim();
        return {
          ...s,
          label: {
            en: en || (!id ? s.id : ''),
            id,
          },
          sort_order: idx,
        };
      });
      const res = await adminApi.updateSections(normalized);
      onChange(res.sections, res.last_published_at);
      onToast('success', 'Section order and visibility published.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update sections.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="section-kicker">CMS / 02</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
            Sections &amp; Order
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Drag rows to reorder. Hidden sections are omitted from the public page and PDF/Slide exports.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex h-9 items-center rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save layout'}
        </button>
      </div>

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {draft.filter((s) => s.visible).length} / {draft.length} visible
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {draft.map((section, index) => {
            const missing = missingLangBadge(section.label);
            const displayLabel = section.label.en || section.label.id || section.id;
            return (
              <li
                key={section.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== index) {
                    move(dragIndex, index);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors sm:px-5 ${
                  dragIndex === index ? 'bg-[var(--bg)] opacity-70' : 'hover:bg-[var(--bg)]'
                } ${!section.visible ? 'opacity-55' : ''}`}
              >
                <span
                  aria-hidden="true"
                  title="Drag to reorder"
                  className="cursor-grab text-[var(--text-muted)] hover:text-[var(--text)] active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4" strokeWidth={1.75} />
                </span>

                <span className="font-mono-index w-6 shrink-0 text-xs text-[var(--text-muted)]">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-index shrink-0 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      EN
                    </span>
                    <input
                      aria-label={`English label for ${section.id}`}
                      type="text"
                      maxLength={60}
                      value={section.label.en}
                      onChange={(e) => updateLabel(index, 'en', e.target.value)}
                      className="w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] focus:border-[#FFD400] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-index shrink-0 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      ID
                    </span>
                    <input
                      aria-label={`Indonesian label for ${section.id}`}
                      type="text"
                      maxLength={60}
                      value={section.label.id}
                      onChange={(e) => updateLabel(index, 'id', e.target.value)}
                      className="w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] focus:border-[#FFD400] focus:outline-none"
                    />
                  </div>
                </div>

                {missing && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-semibold uppercase text-[#0A0A0A]">
                    <AlertTriangle className="h-3 w-3" strokeWidth={2.2} />
                    <span>{missing}</span>
                  </span>
                )}

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleVisible(index)}
                    aria-pressed={section.visible}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[2px] border px-3 text-xs font-medium transition-colors ${
                      section.visible
                        ? 'border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text)] hover:border-[#FFD400]'
                        : 'border-[var(--border)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {section.visible ? (
                      <>
                        <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Visible</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Hidden</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                    aria-label={`Move ${displayLabel} up`}
                    className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={index === draft.length - 1}
                    onClick={() => move(index, index + 1)}
                    aria-label={`Move ${displayLabel} down`}
                    className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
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
