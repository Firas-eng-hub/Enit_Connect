import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { resolvePictureSrc } from '@/shared/lib/media';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { useToastHelpers } from '@/shared/ui/Toast';
import { fileExtension } from '../lib';
import { AttachmentCard } from './AttachmentCard';

/** A file students can download, and read on the spot when it is a PDF. */
export function Attachment({ url, name, size }: { url: string; name: string; size?: number }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [busy, setBusy] = useState<'open' | 'download' | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const extension = fileExtension(url);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  // Uploads are served sandboxed, which stops browsers from showing a PDF at its own address.
  const load = async (action: 'open' | 'download') => {
    setBusy(action);
    try {
      const response = await httpClient.get<Blob>(resolvePictureSrc(url) ?? url, { responseType: 'blob' });
      const address = URL.createObjectURL(response.data);
      if (action === 'open') {
        setPreview(address);
        return;
      }
      const link = document.createElement('a');
      link.href = address;
      link.download = name.toLowerCase().endsWith(`.${extension}`) ? name : `${name}.${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(address), 10_000);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('programs.fileFailed')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <AttachmentCard
        url={url}
        name={name}
        size={size}
        actions={
          <>
            {extension === 'pdf' && (
              <Button
                size="sm"
                variant="secondary"
                isLoading={busy === 'open'}
                onClick={() => load('open')}
                aria-label={t('programs.openNamed', { name })}
              >
                {t('programs.openFile')}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              isLoading={busy === 'download'}
              onClick={() => load('download')}
              aria-label={t('programs.downloadNamed', { name })}
            >
              {t('programs.downloadFile')}
            </Button>
          </>
        }
      />
      <Dialog open={!!preview} onClose={() => setPreview(null)} title={name} size="full">
        {preview && (
          <div className="pb-6">
            <iframe src={preview} title={name} className="h-[72vh] w-full rounded-md border border-line" />
          </div>
        )}
      </Dialog>
    </>
  );
}
