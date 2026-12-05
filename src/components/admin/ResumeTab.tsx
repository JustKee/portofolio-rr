import { Download, Eye, FileText, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { adminApi } from '../../lib/api';
import { formatFileSize } from '../../lib/i18n';
import type { CvFileMeta, CvFilesMap, Lang } from '../../types/portfolio';

interface ResumeTabProps {
  cvFiles: CvFilesMap;
  maxSizeMb: number;
  onChange: (cvFiles: CvFilesMap, publishedAt: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const SLOTS: Array<{ lang: Lang; title: string; subtitle: string; badge: string }> = [
  {
    lang: 'en',
    title: 'English CV',
    subtitle: 'Served when visitors browse in English (or as fallback if Indonesian is empty).',
    badge: 'EN',
  },
  {
    lang: 'id',
    title: 'Indonesian CV',
    subtitle: 'Served when visitors browse in Indonesian (or as fallback if English is empty).',
    badge: 'ID',
  },
];

function formatUploadDate(raw: string): string {
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function ResumeTab({ cvFiles, maxSizeMb, onChange, onToast }: ResumeTabProps) {
  const [uploadingLang, setUploadingLang] = useState<Lang | null>(null);
  const [progress, setProgress] = useState<Record<Lang, number>>({ en: 0, id: 0 });
  const [dragOverLang, setDragOverLang] = useState<Lang | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Lang | null>(null);
  const [previewLang, setPreviewLang] = useState<Lang | null>(null);
  const [deletingLang, setDeletingLang] = useState<Lang | null>(null);

  const enInputRef = useRef<HTMLInputElement>(null);
  const idInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!previewLang) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewLang(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewLang]);

  const validateAndUpload = async (lang: Lang, file: File) => {
    const isPdfName = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === 'application/pdf' || file.type === '';
    if (!isPdfName || !isPdfMime) {
      onToast('error', 'Only PDF files (.pdf) are allowed.');
      return;
    }
    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      onToast('error', `File exceeds the ${maxSizeMb} MB limit.`);
      return;
    }

    setUploadingLang(lang);
    setProgress((prev) => ({ ...prev, [lang]: 0 }));
    try {
      const res = await adminApi.uploadCv(lang, file, (pct) => {
        setProgress((prev) => ({ ...prev, [lang]: pct }));
      });
      onChange(res.cv_files, res.last_published_at);
      setConfirmDelete(null);
      onToast('success', `${lang.toUpperCase()} CV "${file.name}" uploaded.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'CV upload failed.');
    } finally {
      setUploadingLang(null);
      setProgress((prev) => ({ ...prev, [lang]: 0 }));
      const ref = lang === 'en' ? enInputRef : idInputRef;
      if (ref.current) ref.current.value = '';
    }
  };

  const handleFileChange = (lang: Lang) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void validateAndUpload(lang, file);
  };

  const handleDrop = (lang: Lang) => (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverLang(null);
    const file = e.dataTransfer.files?.[0];
    if (file) void validateAndUpload(lang, file);
  };

  const handleDelete = async (lang: Lang) => {
    setDeletingLang(lang);
    try {
      const res = await adminApi.deleteCv(lang);
      onChange(res.cv_files, res.last_published_at);
      setConfirmDelete(null);
      if (previewLang === lang) setPreviewLang(null);
      onToast('success', `${lang.toUpperCase()} CV removed.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete CV.');
    } finally {
      setDeletingLang(null);
    }
  };

  const renderCard = (slot: (typeof SLOTS)[number], meta: CvFileMeta | null) => {
    const isUploading = uploadingLang === slot.lang;
    const isDeleting = deletingLang === slot.lang;
    const isDragOver = dragOverLang === slot.lang;
    const pct = progress[slot.lang];
    const inputRef = slot.lang === 'en' ? enInputRef : idInputRef;

    return (
      <div
        key={slot.lang}
        className="flex flex-col justify-between rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div>
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-[2px] bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-semibold uppercase text-[#0A0A0A]">
                  {slot.badge}
                </span>
                <h3 className="font-display text-lg font-bold tracking-tight text-[var(--text)]">
                  {slot.title}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {slot.subtitle}
              </p>
            </div>
            <span className="font-mono-index shrink-0 text-[10px] uppercase text-[var(--text-muted)]">
              {meta ? 'ACTIVE' : 'EMPTY'}
            </span>
          </div>

          {meta ? (
            <div className="mt-4 rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex items-start gap-3">
                <FileText
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text)]"
                  strokeWidth={1.6}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono-index text-xs font-medium text-[var(--text)]">
                    {meta.original_filename}
                  </p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 text-xs">
                    <div>
                      <dt className="font-mono-index text-[10px] uppercase text-[var(--text-muted)]">
                        Size
                      </dt>
                      <dd className="mt-0.5 font-mono-index text-[11px] text-[var(--text)] tabular-nums">
                        {formatFileSize(meta.size_bytes, 'en')}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono-index text-[10px] uppercase text-[var(--text-muted)]">
                        Downloads
                      </dt>
                      <dd className="mt-0.5 font-mono-index text-[11px] text-[var(--text)] tabular-nums">
                        {meta.download_count ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono-index text-[10px] uppercase text-[var(--text-muted)]">
                        Uploaded
                      </dt>
                      <dd className="mt-0.5 truncate font-mono-index text-[11px] text-[var(--text)]">
                        {formatUploadDate(meta.uploaded_at)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => setPreviewLang(slot.lang)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400]"
                >
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Preview</span>
                </button>
                <a
                  href={`/api/cv?lang=${slot.lang}`}
                  download
                  className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  disabled={isUploading || isDeleting}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[#FFD400] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Replace</span>
                </button>

                {confirmDelete === slot.lang ? (
                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleDelete(slot.lang)}
                      className="inline-flex h-8 items-center rounded-[2px] bg-[#E5484D] px-2.5 text-[11px] font-semibold uppercase text-[#FAFAFA] hover:opacity-90 disabled:opacity-60"
                    >
                      {isDeleting ? 'Removing...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="inline-flex h-8 items-center rounded-[2px] border border-[var(--border)] px-2 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUploading || isDeleting}
                    onClick={() => setConfirmDelete(slot.lang)}
                    aria-label={`Delete ${slot.title}`}
                    className="ml-auto inline-flex h-8 items-center gap-1 rounded-[2px] border border-[#E5484D]/40 px-2.5 text-xs font-medium text-[#E5484D] transition-colors hover:bg-[#E5484D] hover:text-[#FAFAFA] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverLang(slot.lang);
            }}
            onDragLeave={() => setDragOverLang((cur) => (cur === slot.lang ? null : cur))}
            onDrop={handleDrop(slot.lang)}
            className={`mt-4 rounded-[2px] border border-dashed p-6 text-center transition-colors ${
              isDragOver
                ? 'border-[#FFD400] bg-[var(--bg)]'
                : 'border-[var(--border-strong)] bg-[var(--bg)]/60 hover:border-[#FFD400]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange(slot.lang)}
              className="hidden"
            />
            <Upload
              className="mx-auto h-5 w-5 text-[var(--text-muted)]"
              strokeWidth={1.6}
            />
            <p className="mt-2 text-xs font-medium text-[var(--text)]">
              {meta ? 'Drop a new PDF here to replace' : 'Drop PDF file here, or browse'}
            </p>
            <p className="mt-1 font-mono-index text-[10px] uppercase text-[var(--text-muted)]">
              PDF only · max {maxSizeMb} MB · magic-byte verified
            </p>
            <button
              type="button"
              disabled={isUploading || isDeleting}
              onClick={() => inputRef.current?.click()}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <span>{isUploading ? `Uploading ${pct}%` : meta ? 'Choose replacement' : 'Select PDF'}</span>
            </button>

            {isUploading && (
              <div className="mt-4" aria-live="polite">
                <div className="h-1.5 w-full overflow-hidden bg-[var(--border)]">
                  <div
                    className="h-full bg-[#FFD400] transition-all duration-100"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1 font-mono-index text-[10px] text-[var(--text-muted)] tabular-nums">
                  {pct}%
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const hasAny = Boolean(cvFiles.en || cvFiles.id);
  const previewMeta = previewLang ? cvFiles[previewLang] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="section-kicker">CMS / CV</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
            Resume / CV
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Stored privately on disk with randomized filenames. The public Download CV buttons show automatically when at least one PDF is uploaded.
          </p>
        </div>
        <span className="font-mono-index text-xs uppercase text-[var(--text-muted)]">
          PUBLIC BUTTON: {hasAny ? 'VISIBLE' : 'HIDDEN'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {SLOTS.map((slot) => renderCard(slot, cvFiles[slot.lang]))}
      </div>

      {previewLang && previewMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewMeta.original_filename}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/90 p-4 sm:p-6"
          onClick={() => setPreviewLang(null)}
        >
          <div
            className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] px-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="rounded-[2px] bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-semibold uppercase text-[#0A0A0A]">
                  {previewLang.toUpperCase()}
                </span>
                <p className="truncate font-mono-index text-xs text-[var(--text)]">
                  {previewMeta.original_filename}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLang(null)}
                aria-label="Close PDF preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text)] hover:border-[#FFD400]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <iframe
              src={`/api/admin/cv/${previewLang}/preview?t=${encodeURIComponent(previewMeta.uploaded_at)}`}
              title={previewMeta.original_filename}
              className="h-full w-full flex-1 bg-[#141414]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
