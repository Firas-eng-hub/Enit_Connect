import i18next from 'i18next';

export type DocumentItem = {
  id: string;
  _id?: string;
  title: string;
  description?: string | null;
  tags: string[];
  type: string;
  accessLevel?: string | null;
  pinned?: boolean;
  lastOpenedAt?: string | null;
  version?: number;
  link?: string | null;
  thumbnailUrl?: string | null;
  extension?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  size?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  emplacement?: string | null;
  scanStatus?: string | null;
  scanCheckedAt?: string | null;
  scanError?: string | null;
  quarantined?: boolean;
};

export type UploadItem = {
  id: string;
  file: File;
  progress: number;
  status: 'queued' | 'uploading' | 'paused' | 'error' | 'done';
  error?: string;
  controller?: AbortController;
};

export type DocumentRequest = {
  id: string;
  title: string;
  message?: string | null;
  status: string;
  due_date?: string | null;
  created_at?: string | null;
  requester_id?: string | null;
  requester_type?: string | null;
};

export type DocumentVersion = {
  id: string;
  version: number;
  link: string;
  extension?: string | null;
  sizeBytes?: number | null;
  createdAt?: string | null;
};

export const DOCUMENT_MAX_MB = 10;
export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
];
export const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg'];

export const ROOT_EMPLACEMENT = 'root';

export const getDocId = (doc: DocumentItem) => doc.id || doc._id || '';

export const isPreviewable = (doc: DocumentItem) => {
  const ext = (doc.extension || '').toLowerCase();
  return ['pdf', 'png', 'jpg', 'jpeg'].includes(ext) || Boolean(doc.mimeType?.startsWith('image/'));
};

export const formatTags = (tags: string[]) => tags.join(', ');

export const parseTags = (value: string) =>
  value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

export type FolderNode = {
  name: string;
  path: string;
  children: FolderNode[];
};

export const buildFolderTree = (folders: DocumentItem[]): FolderNode => {
  const root: FolderNode = { name: i18next.t('documents.root'), path: ROOT_EMPLACEMENT, children: [] };

  folders.forEach((folder) => {
    // Build the full path for this folder
    const parentPath = folder.emplacement || ROOT_EMPLACEMENT;
    const fullPath = parentPath === ROOT_EMPLACEMENT 
      ? folder.title 
      : `${parentPath}/${folder.title}`;

    // Split into segments, filtering out 'root' since it's our root node
    const segments = fullPath.split('/').filter((s) => s && s !== ROOT_EMPLACEMENT);
    let current = root;

    segments.forEach((segment, index) => {
      const nodePath = segments.slice(0, index + 1).join('/');
      let child = current.children.find((node) => node.path === nodePath);
      if (!child) {
        child = {
          name: segment,
          path: nodePath,
          children: [],
        };
        current.children.push(child);
      }
      current = child;
    });
  });

  return root;
};

export const flattenFolderTree = (node: FolderNode, depth = 0): Array<{ node: FolderNode; depth: number }> => {
  const items: Array<{ node: FolderNode; depth: number }> = [{ node, depth }];
  node.children.forEach((child) => {
    items.push(...flattenFolderTree(child, depth + 1));
  });
  return items;
};
