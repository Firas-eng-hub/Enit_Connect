import axios from 'axios';
import i18next from 'i18next';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility function to merge Tailwind classes
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Locale for date formatting follows the active UI language (set on <html lang>
// by app/i18n). Tunisian Arabic locale keeps Latin digits.
export function displayLocale(): string {
  const lang = typeof document !== 'undefined' ? document.documentElement.lang : '';
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'ar') return 'ar-TN';
  return 'en-GB';
}

/** "3rd CS 1, class of 2027, Tunis": the parts that are known, with the comma of the active language. */
export function joinParts(parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(displayLocale().startsWith('ar') ? '، ' : ', ');
}

// Format date for display
export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString(displayLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// Format date with time
export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString(displayLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Format file size for display.
// Note: bigint columns (e.g. size_bytes) arrive from the API as strings, so
// coerce defensively and fall back to '—' for non-numeric/invalid input.
export function formatFileSize(bytes: number | string | null | undefined): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = typeof bytes === 'number' ? bytes : Number(bytes);
  if (!Number.isFinite(size)) return '—';
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

type FileValidationOptions = {
  maxSizeMB: number;
  allowedMimeTypes?: string[];
  allowedExtensions?: string[];
  label?: string;
};

// Validate files before upload to improve UX
export function validateFile(file: File, options: FileValidationOptions): string | null {
  const {
    maxSizeMB,
    allowedMimeTypes = [],
    allowedExtensions = [],
    label = 'file',
  } = options;

  if (maxSizeMB && file.size > maxSizeMB * 1024 * 1024) {
    return i18next.t('errors.fileTooLarge', { max: maxSizeMB, kind: label });
  }

  if (allowedMimeTypes.length && !allowedMimeTypes.includes(file.type)) {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext && allowedExtensions.includes(ext)) {
      return null;
    }
    return i18next.t('errors.fileType', { types: allowedExtensions.join(', ') || '—', kind: label });
  }

  return null;
}

// Map API errors to friendly messages
export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const message = (err.response?.data as { message?: string } | undefined)?.message;

    if (status === 413) return i18next.t('errors.http413');
    if (status === 415) return i18next.t('errors.http415');
    if (status === 401 || status === 403) return i18next.t('errors.http401');
    if (status && status >= 500) return i18next.t('errors.http500');

    return message || fallback;
  }

  return fallback;
}

// Truncate text with ellipsis
export function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  return text.slice(0, length) + '...';
}

// Get initials from name
export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}
