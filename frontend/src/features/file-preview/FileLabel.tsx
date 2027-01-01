import type { ReactNode } from 'react';
import { FileImage, FileText } from 'lucide-react';
import { extensionOf, type StoredFile } from '@/entities/document';
import { formatFileSize, joinParts } from '@/shared/lib/utils';
import { UserText } from '@/shared/ui/UserText';

/** Name, type and size of a file, with room for one more detail and a line below. */
export function FileLabel({ file, detail, children }: { file: StoredFile; detail?: string; children?: ReactNode }) {
  const extension = extensionOf(file);
  // The size is isolated (U+2066, U+2069) so Arabic pages keep the number before its unit.
  const Icon = ['png', 'jpg', 'jpeg'].includes(extension) ? FileImage : FileText;
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" aria-hidden="true" />
      <div className="min-w-0">
        <UserText as="p" className="break-words font-medium text-ink">{file.title}</UserText>
        <p className="text-sm text-muted-foreground">
          {joinParts([extension.toUpperCase(), file.sizeBytes ? `\u2066${formatFileSize(file.sizeBytes)}\u2069` : null, detail])}
        </p>
        {children}
      </div>
    </div>
  );
}
