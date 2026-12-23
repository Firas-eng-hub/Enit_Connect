import { useCallback, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { useTranslation } from 'react-i18next';
import { programApi } from '@/entities/program';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { useToastHelpers } from '@/shared/ui/Toast';
import { isImage, prepareFile } from '../lib/files';

/** Uploads files one after the other and puts each at the cursor: pictures as pictures, the rest as files. */
export function useFileInsert() {
  const { t } = useTranslation();
  const { error: showError } = useToastHelpers();
  const [uploading, setUploading] = useState<string | null>(null);

  const insertFiles = useCallback(
    async (editor: Editor, files: File[], kind: 'image' | 'any' = 'any') => {
      for (const candidate of files) {
        const prepared = prepareFile(candidate, kind);
        if ('error' in prepared) {
          showError(`${candidate.name}: ${prepared.error}`);
          continue;
        }
        const { file } = prepared;
        setUploading(file.name);
        try {
          const { url, size } = await programApi.uploadFile(file);
          if (editor.isDestroyed) return;
          const block = isImage(file)
            ? { type: 'image', attrs: { src: url } }
            : { type: 'attachment', attrs: { url, name: file.name, size } };
          // The empty line keeps the cursor out of the file, so typing goes on below it.
          editor.chain().focus().insertContent([block, { type: 'paragraph' }]).run();
        } catch (err) {
          showError(`${file.name}: ${getApiErrorMessage(err, t('programEditor.uploadFailed'))}`);
        } finally {
          setUploading(null);
        }
      }
    },
    [showError, t]
  );

  return { uploading, insertFiles };
}
