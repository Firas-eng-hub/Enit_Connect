import type { ReactNode } from 'react';
import { File, FileArchive, FileSpreadsheet, FileText, Presentation, type LucideIcon } from 'lucide-react';
import { formatFileSize } from '@/shared/lib/utils';
import { fileExtension } from '../lib';

const ICONS: Record<string, LucideIcon> = {
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  ppt: Presentation,
  pptx: Presentation,
  zip: FileArchive,
};

export interface AttachmentCardProps {
  url: string;
  name: string;
  size?: number;
  actions?: ReactNode;
}

/** A file inside a topic. The editor shows it without actions. */
export function AttachmentCard({ url, name, size, actions }: AttachmentCardProps) {
  const extension = fileExtension(url);
  const Icon = ICONS[extension] ?? File;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-line bg-surface px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
        <Icon className="h-5 w-5 flex-shrink-0 text-neutral-500" aria-hidden="true" />
        <div className="min-w-0">
          <div className="break-words text-sm font-medium text-ink" dir="auto">
            {name}
          </div>
          <div className="text-xs text-muted-foreground">
            {[extension.toUpperCase(), size ? formatFileSize(size) : null].filter(Boolean).join(', ')}
          </div>
        </div>
      </div>
      {actions && <div className="flex flex-shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
