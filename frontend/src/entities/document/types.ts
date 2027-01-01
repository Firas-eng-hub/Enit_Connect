/** A file kept on the server, as messages, applications and document lists describe it. */
export interface StoredFile {
  title: string;
  link: string;
  extension?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
}

/** One of the signed-in student's own files. */
export interface StudentDocument extends StoredFile {
  id: string;
  createdAt: string;
  updatedAt: string | null;
  /** Being checked by the virus scanner, or refused by it. Can't be sent. */
  quarantined: boolean;
}

export interface StudentLibrary {
  items: StudentDocument[];
  usage: { files: number; bytes: number };
  limits: { files: number; bytes: number; fileBytes: number };
}

/** A file admins publish for students, companies or both. */
export interface Resource extends StoredFile {
  id: string;
  description: string | null;
  createdAt: string;
}

export const AUDIENCES = ['students', 'companies', 'everyone', 'private'] as const;
export type Audience = (typeof AUDIENCES)[number];

export interface AdminResource extends Resource {
  accessLevel: Audience;
}

export interface NewResource {
  file: File;
  title: string;
  description: string;
  accessLevel: Audience;
}
