import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { CV_ACCEPT, canBeCv, checkFile, useUploadDocument, type StudentLibrary } from '@/entities/document';
import { uploadErrorMessage } from '@/features/student-documents/lib/uploadError';
import { formatFileSize } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Select } from '@/shared/ui/Select';

interface CvPickerProps {
  library: StudentLibrary;
  /** Id of the chosen document, '' for none. */
  value: string;
  onChange: (id: string) => void;
}

/** Choose a CV from "My documents" or upload one on the spot, which also keeps it there. */
export function CvPicker({ library, value, onChange }: CvPickerProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadDocument();
  const [error, setError] = useState<string | null>(null);
  const choices = library.items.filter((document) => canBeCv(document) && !document.quarantined);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reason = checkFile(file, library.limits.fileBytes, { cv: true });
    setError(reason);
    if (reason) return;
    upload.mutate(file, {
      onSuccess: (added) => (added.quarantined ? setError(t('applications.apply.cv_blocked')) : onChange(added.id)),
      onError: (err) => setError(uploadErrorMessage(err)),
    });
  };

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <Select
            id="apply-cv"
            label={t('applications.apply.cv')}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            options={[
              { value: '', label: t('applications.apply.noCv') },
              ...choices.map((document) => ({ value: document.id, label: document.title })),
            ]}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          className="h-10"
          onClick={() => input.current?.click()}
          isLoading={upload.isPending}
          leftIcon={<Upload className="h-4 w-4" />}
        >
          {t('applications.apply.uploadCv')}
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          accept={CV_ACCEPT}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            onFile(file);
          }}
        />
      </div>
      <p role={error ? 'alert' : undefined} className={error ? 'mt-1.5 text-sm text-danger-600' : 'mt-1.5 text-sm text-muted-foreground'}>
        {error ?? t('applications.apply.cvHint', { max: formatFileSize(library.limits.fileBytes) })}
      </p>
    </div>
  );
}
