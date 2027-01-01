import { resolvePictureSrc } from '@/shared/lib/media';
import { validateFile } from '@/shared/lib/utils';
import type { StoredFile, StudentDocument } from './types';

const EXTENSIONS = ['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg'];
const CV_EXTENSIONS = ['pdf', 'doc', 'docx'];
const MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
];
const MB = 1024 * 1024;

const toAccept = (extensions: string[]) => extensions.map((extension) => `.${extension}`).join(',');
export const DOCUMENT_ACCEPT = toAccept(EXTENSIONS);
export const CV_ACCEPT = toAccept(CV_EXTENSIONS);

/** The reason a file can't be uploaded, translated, or null when it can. */
export const checkFile = (file: File, maxBytes: number, { cv = false } = {}): string | null =>
  validateFile(file, {
    maxSizeMB: maxBytes / MB,
    allowedMimeTypes: cv ? MIME_TYPES.slice(0, 3) : MIME_TYPES,
    allowedExtensions: cv ? CV_EXTENSIONS : EXTENSIONS,
  });

export const canBeCv = (document: StudentDocument) => CV_EXTENSIONS.includes(extensionOf(document));

export const looksLikeCv = (document: Pick<StoredFile, 'title'>) => /cv|resume|résumé|curriculum/i.test(document.title);

/** Address the browser can load the file from, or null when there is none. */
export const fileUrl = (file: Pick<StoredFile, 'link'>) => resolvePictureSrc(file.link);

export const extensionOf = (file: Pick<StoredFile, 'extension' | 'link'>): string => {
  const given = (file.extension || '').trim().toLowerCase().replace(/^\./, '');
  if (given) return given;
  return /\.([a-z0-9]+)$/i.exec((file.link || '').split('?')[0])?.[1].toLowerCase() ?? '';
};

/** Stored files have random names, so a download is named after its title. */
export const downloadName = (file: StoredFile) => {
  const extension = extensionOf(file);
  return !extension || file.title.toLowerCase().endsWith(`.${extension}`) ? file.title : `${file.title}.${extension}`;
};
