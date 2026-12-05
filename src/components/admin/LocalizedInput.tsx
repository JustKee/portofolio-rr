import { AlertTriangle } from 'lucide-react';
import type { LocalizedText } from '../../types/portfolio';

interface LocalizedInputProps {
  idPrefix: string;
  label: string;
  value: LocalizedText;
  onChange: (next: LocalizedText) => void;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  placeholderEn?: string;
  placeholderId?: string;
  showCount?: boolean;
}

export function missingLangBadge(value: LocalizedText): 'EN' | 'ID' | null {
  const hasEn = value.en.trim().length > 0;
  const hasId = value.id.trim().length > 0;
  if (hasEn && !hasId) return 'ID';
  if (hasId && !hasEn) return 'EN';
  return null;
}

export function LocalizedInput({
  idPrefix,
  label,
  value,
  onChange,
  multiline = false,
  rows = 3,
  maxLength,
  required = false,
  placeholderEn,
  placeholderId,
  showCount = false,
}: LocalizedInputProps) {
  const missing = missingLangBadge(value);
  const inputBase =
    'mt-1 block w-full rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[#FFD400] focus:outline-none';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-index text-[11px] tracking-widest uppercase text-[var(--text-muted)]">
          {label}
          {required ? ' *' : ''}
        </span>
        {missing && (
          <span
            title={`${missing} translation is empty; visitors will see the other language as fallback.`}
            className="inline-flex items-center gap-1 rounded-[2px] bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-semibold tracking-wider uppercase text-[#0A0A0A]"
          >
            <AlertTriangle className="h-3 w-3" strokeWidth={2.2} />
            <span>{missing} EMPTY</span>
          </span>
        )}
      </div>

      <div className="mt-1.5 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor={`${idPrefix}-en`}
              className="font-mono-index text-[10px] font-semibold tracking-wider uppercase text-[var(--text-muted)]"
            >
              EN · English
            </label>
            {showCount && maxLength && (
              <span className="font-mono-index text-[10px] text-[var(--text-muted)] tabular-nums">
                {value.en.length}/{maxLength}
              </span>
            )}
          </div>
          {multiline ? (
            <textarea
              id={`${idPrefix}-en`}
              rows={rows}
              maxLength={maxLength}
              required={required && !value.id.trim()}
              placeholder={placeholderEn}
              value={value.en}
              onChange={(e) => onChange({ ...value, en: e.target.value })}
              className={`${inputBase} resize-y leading-relaxed`}
            />
          ) : (
            <input
              id={`${idPrefix}-en`}
              type="text"
              maxLength={maxLength}
              required={required && !value.id.trim()}
              placeholder={placeholderEn}
              value={value.en}
              onChange={(e) => onChange({ ...value, en: e.target.value })}
              className={`${inputBase} min-h-[40px]`}
            />
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor={`${idPrefix}-id`}
              className="font-mono-index text-[10px] font-semibold tracking-wider uppercase text-[var(--text-muted)]"
            >
              ID · Indonesia
            </label>
            {showCount && maxLength && (
              <span className="font-mono-index text-[10px] text-[var(--text-muted)] tabular-nums">
                {value.id.length}/{maxLength}
              </span>
            )}
          </div>
          {multiline ? (
            <textarea
              id={`${idPrefix}-id`}
              rows={rows}
              maxLength={maxLength}
              required={required && !value.en.trim()}
              placeholder={placeholderId}
              value={value.id}
              onChange={(e) => onChange({ ...value, id: e.target.value })}
              className={`${inputBase} resize-y leading-relaxed`}
            />
          ) : (
            <input
              id={`${idPrefix}-id`}
              type="text"
              maxLength={maxLength}
              required={required && !value.en.trim()}
              placeholder={placeholderId}
              value={value.id}
              onChange={(e) => onChange({ ...value, id: e.target.value })}
              className={`${inputBase} min-h-[40px]`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
