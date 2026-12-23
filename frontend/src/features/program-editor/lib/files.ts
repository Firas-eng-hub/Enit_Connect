import { validateFile } from '@/shared/lib/utils';

export const MAX_FILE_MB = 10;

const IMAGES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

const DOCUMENTS: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
};

const ALL = { ...IMAGES, ...DOCUMENTS };
const acceptList = (types: Record<string, string>) => Object.keys(types).map((extension) => `.${extension}`).join(',');

export const IMAGE_ACCEPT = acceptList(IMAGES);
export const FILE_ACCEPT = acceptList(ALL);

export const isImage = (file: File) => file.type.startsWith('image/');

/** Checks a file and gives it a type when the computer didn't (Word files without Office installed). */
export function prepareFile(file: File, kind: 'image' | 'any'): { file: File } | { error: string } {
  const types = kind === 'image' ? IMAGES : ALL;
  const type = types[file.name.split('.').pop()?.toLowerCase() ?? ''];
  const typed = !file.type && type ? new File([file], file.name, { type }) : file;
  const error = validateFile(typed, {
    maxSizeMB: MAX_FILE_MB,
    allowedMimeTypes: [...Object.values(types), 'application/x-zip-compressed'],
    allowedExtensions: Object.keys(types),
  });
  return error ? { error } : { file: typed };
}
