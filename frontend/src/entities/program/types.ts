import type { RichDoc } from './richContent';

export interface PublishedPageSummary {
  id: string;
  title: string;
  publishedAt: string;
}

export interface PublishedPage extends PublishedPageSummary {
  programId: string;
  content: RichDoc;
}

/** draft: never shown to students. changed: shown, but the draft has newer edits. */
export type PageStatus = 'draft' | 'published' | 'changed';

export interface DraftPageSummary {
  id: string;
  title: string;
  status: PageStatus;
  updatedAt: string;
  publishedAt: string | null;
}

export interface DraftPage extends DraftPageSummary {
  programId: string;
  content: RichDoc;
}

export interface ProgramInfo {
  id: string;
  name: string;
  summary: string | null;
  /** #rrggbb */
  color: string;
  /** "/uploads/…" */
  cover: string | null;
}

export interface Program extends ProgramInfo {
  pages: PublishedPageSummary[];
}

export interface DraftProgram extends ProgramInfo {
  pages: DraftPageSummary[];
}

export type ProgramInput = Omit<ProgramInfo, 'id'>;

export interface PageInput {
  title: string;
  content: RichDoc;
  publish?: boolean;
}
