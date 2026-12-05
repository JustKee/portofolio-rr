const ALLOWED_URL_PATTERN = /^(https?:\/\/|mailto:|\/uploads\/|\/src\/assets\/)/i;

/**
 * Returns a sanitized URL safe for use in href/src attributes,
 * blocking javascript:, data:, vbscript:, and other untrusted schemes.
 */
export function safeUrl(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  return ALLOWED_URL_PATTERN.test(trimmed) ? trimmed : '';
}

export function isExternalUrl(value?: string | null): boolean {
  if (!value) return false;
  return /^https?:\/\//i.test(value.trim());
}
