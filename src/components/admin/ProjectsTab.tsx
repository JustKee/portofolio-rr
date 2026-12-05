import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';
import type { LocalizedText, Project } from '../../types/portfolio';
import { SafeImage } from '../SafeImage';
import { LocalizedInput, missingLangBadge } from './LocalizedInput';

interface ProjectsTabProps {
  projects: Project[];
  onChange: (projects: Project[], publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

interface ProjectFormState {
  title: LocalizedText;
  summary: LocalizedText;
  description: LocalizedText;
  category: LocalizedText;
  techText: string;
  thumbnail_url: string;
  live_url: string;
  repo_url: string;
  year: string;
  featured: boolean;
}

const EMPTY_PROJECT: ProjectFormState = {
  title: { en: '', id: '' },
  summary: { en: '', id: '' },
  description: { en: '', id: '' },
  category: { en: 'Web Application', id: 'Aplikasi Web' },
  techText: '',
  thumbnail_url: '',
  live_url: '',
  repo_url: '',
  year: new Date().getFullYear().toString(),
  featured: false,
};

export function ProjectsTab({ projects, onChange, onToast }: ProjectsTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_PROJECT);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_PROJECT);
    setShowForm(true);
  };

  const openEdit = (p: Project) => {
    setEditingId(p.id);
    setForm({
      title: p.title,
      summary: p.summary,
      description: p.description,
      category: p.category,
      techText: p.tech_tags.join(', '),
      thumbnail_url: p.thumbnail_url,
      live_url: p.live_url,
      repo_url: p.repo_url,
      year: p.year,
      featured: p.featured,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_PROJECT);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await adminApi.uploadImage(file);
      setForm((prev) => ({ ...prev, thumbnail_url: uploaded.url }));
      onToast('success', 'Thumbnail uploaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const tech_tags = form.techText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    const payload = {
      title: form.title,
      summary: form.summary,
      description: form.description,
      category: form.category,
      tech_tags,
      thumbnail_url: form.thumbnail_url,
      live_url: form.live_url,
      repo_url: form.repo_url,
      year: form.year,
      featured: form.featured,
    };

    try {
      if (editingId !== null) {
        const res = await adminApi.updateProject(editingId, payload);
        onChange(
          projects.map((p) => (p.id === editingId ? res.project : p)),
          res.last_published_at
        );
        const label = res.project.title.en || res.project.title.id;
        onToast('success', `Updated "${label}".`);
      } else {
        const res = await adminApi.createProject(payload);
        onChange([...projects, res.project], res.last_published_at);
        const label = res.project.title.en || res.project.title.id;
        onToast('success', `Created "${label}".`);
      }
      closeForm();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project: Project) => {
    try {
      const res = await adminApi.deleteProject(project.id);
      onChange(
        projects.filter((p) => p.id !== project.id),
        res.last_published_at
      );
      if (editingId === project.id) closeForm();
      onToast('success', `Deleted "${project.title.en || project.title.id}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete project.');
    }
  };

  const commitOrder = async (next: Project[]) => {
    const prev = projects;
    onChange(next, new Date().toISOString());
    try {
      const res = await adminApi.reorderProjects(next.map((p) => p.id));
      onChange(res.projects, res.last_published_at);
      onToast('success', 'Project order updated.');
    } catch (err) {
      onChange(prev, new Date().toISOString());
      onToast('error', err instanceof Error ? err.message : 'Failed to reorder projects.');
    }
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= projects.length || from === to) return;
    const copy = [...projects];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    void commitOrder(copy);
  };

  const labelClass =
    'font-mono-index block text-[11px] tracking-widest uppercase text-[var(--text-muted)]';
  const inputClass =
    'mt-1.5 block min-h-[40px] w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  const previewTitle = form.title.en || form.title.id || 'Preview';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="section-kicker">CMS / 03</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
            Projects
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Drag rows or use arrow controls to reorder. Titles, categories, and copy support EN &amp; ID.
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>New project</span>
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="font-mono-index text-xs font-medium tracking-widest uppercase text-[var(--text)]">
              {editingId !== null ? 'Edit project' : 'Create project'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>

          <LocalizedInput
            idPrefix="pr-title"
            label="Title"
            required
            maxLength={120}
            value={form.title}
            onChange={(title) => setForm({ ...form, title })}
          />

          <LocalizedInput
            idPrefix="pr-cat"
            label="Category"
            required
            maxLength={60}
            value={form.category}
            onChange={(category) => setForm({ ...form, category })}
            placeholderEn="Web Application"
            placeholderId="Aplikasi Web"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="pr-tech" className={labelClass}>
                Tech Tags (comma separated)
              </label>
              <input
                id="pr-tech"
                type="text"
                placeholder="TypeScript, React, Node.js"
                value={form.techText}
                onChange={(e) => setForm({ ...form, techText: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="pr-year" className={labelClass}>
                Year
              </label>
              <input
                id="pr-year"
                type="text"
                maxLength={16}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <LocalizedInput
            idPrefix="pr-summary"
            label="Summary"
            required
            maxLength={300}
            value={form.summary}
            onChange={(summary) => setForm({ ...form, summary })}
          />

          <LocalizedInput
            idPrefix="pr-desc"
            label="Case Study Description"
            multiline
            rows={4}
            maxLength={3000}
            value={form.description}
            onChange={(description) => setForm({ ...form, description })}
          />

          <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className={labelClass}>Thumbnail (4:3)</p>
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="aspect-[4/3] w-32 shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
                <SafeImage
                  src={form.thumbnail_url}
                  alt={previewTitle}
                  fallbackLabel={previewTitle}
                  containerClassName="h-full w-full"
                />
              </div>
              <div className="space-y-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text)] hover:border-[#FFD400] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{uploading ? 'Uploading...' : 'Upload image'}</span>
                </button>
                <p className="text-xs text-[var(--text-muted)]">JPEG, PNG, or WebP up to 5 MB.</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pr-live" className={labelClass}>
                Live URL
              </label>
              <input
                id="pr-live"
                type="url"
                placeholder="https://..."
                value={form.live_url}
                onChange={(e) => setForm({ ...form, live_url: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="pr-repo" className={labelClass}>
                Repository URL
              </label>
              <input
                id="pr-repo"
                type="url"
                placeholder="https://github.com/..."
                value={form.repo_url}
                onChange={(e) => setForm({ ...form, repo_url: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              onClick={closeForm}
              className="h-9 rounded-[2px] border border-[var(--border)] px-4 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-[2px] bg-[#FFD400] px-5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingId !== null ? 'Update project' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
          {projects.length} project{projects.length === 1 ? '' : 's'}
        </div>
        {projects.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[var(--text-muted)]">
            No projects yet. Click &ldquo;New project&rdquo; to add one.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {projects.map((project, index) => {
              const title = project.title.en || project.title.id;
              const category = project.category.en || project.category.id;
              const missing =
                missingLangBadge(project.title) ||
                missingLangBadge(project.category) ||
                missingLangBadge(project.summary) ||
                missingLangBadge(project.description);
              return (
                <li
                  key={project.id}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== index) {
                      moveItem(dragIndex, index);
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`group flex items-center gap-4 px-4 py-3.5 transition-colors sm:px-5 ${
                    dragIndex === index
                      ? 'bg-[var(--bg)] opacity-70'
                      : 'hover:bg-[var(--bg)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    title="Drag to reorder"
                    className="cursor-grab text-[var(--text-muted)] hover:text-[var(--text)] active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4" strokeWidth={1.75} />
                  </span>

                  <div className="hidden aspect-[4/3] w-16 shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--bg)] sm:block">
                    <SafeImage
                      src={project.thumbnail_url}
                      alt={title}
                      fallbackLabel={title}
                      containerClassName="h-full w-full"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">{title}</p>
                      {missing && (
                        <span className="shrink-0 rounded-[2px] bg-[#FFD400] px-1 py-0.5 font-mono-index text-[9px] font-semibold uppercase text-[#0A0A0A]">
                          {missing} EMPTY
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono-index text-[11px] text-[var(--text-muted)]">
                      {category} · {project.year}
                      {project.tech_tags.length > 0
                        ? ` · ${project.tech_tags.slice(0, 3).join(', ')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveItem(index, index - 1)}
                      aria-label={`Move ${title} up`}
                      className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      disabled={index === projects.length - 1}
                      onClick={() => moveItem(index, index + 1)}
                      aria-label={`Move ${title} down`}
                      className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(project)}
                      aria-label={`Edit ${title}`}
                      className="rounded-[2px] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(project)}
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
