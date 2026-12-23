import { useRef, useState, type FormEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  programApi,
  useCreateProgram,
  useUpdateProgram,
  type DraftProgram,
  type ProgramInfo,
  type ProgramInput,
} from '@/entities/program';
import { ProgramBanner } from '@/features/programs';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';
import { Textarea } from '@/shared/ui/Textarea';
import { useToastHelpers } from '@/shared/ui/Toast';
import { IMAGE_ACCEPT, prepareFile } from '../lib/files';
import { TEXT_COLORS } from '../lib/palette';
import { ColorSwatches } from './ColorSwatches';

interface ProgramFormProps {
  program: DraftProgram | null;
  onClose: () => void;
  onSaved: (program: ProgramInfo) => void;
}

function ProgramForm({ program, onClose, onSaved }: ProgramFormProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const create = useCreateProgram();
  const update = useUpdateProgram();
  const coverRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<ProgramInput>({
    name: program?.name ?? '',
    summary: program?.summary ?? '',
    color: program?.color ?? TEXT_COLORS[0].value,
    cover: program?.cover ?? null,
  });
  const [nameMissing, setNameMissing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (change: Partial<ProgramInput>) => setDraft((value) => ({ ...value, ...change }));

  const uploadCover = async (candidate?: File) => {
    if (!candidate) return;
    const prepared = prepareFile(candidate, 'image');
    if ('error' in prepared) {
      toast.error(prepared.error);
      return;
    }
    setUploading(true);
    try {
      const { url } = await programApi.uploadFile(prepared.file);
      set({ cover: url });
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('programEditor.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setNameMissing(true);
      return;
    }
    try {
      onSaved(program ? await update.mutateAsync({ id: program.id, ...draft }) : await create.mutateAsync(draft));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('programEditor.saveFailed')));
    }
  };

  return (
    <form noValidate onSubmit={submit}>
      <div className="space-y-5">
        <Input
          id="program-name"
          label={t('programEditor.program.name')}
          value={draft.name}
          maxLength={120}
          dir="auto"
          autoFocus
          onChange={(event) => {
            set({ name: event.target.value });
            setNameMissing(false);
          }}
          error={nameMissing ? t('programEditor.program.nameMissing') : undefined}
        />
        <Textarea
          id="program-summary"
          label={t('programEditor.program.summary')}
          value={draft.summary ?? ''}
          maxLength={400}
          rows={3}
          dir="auto"
          onChange={(event) => set({ summary: event.target.value })}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{t('programEditor.program.color')}</legend>
          <ColorSwatches colors={TEXT_COLORS} value={draft.color} onPick={(color) => set({ color })} onCustom={(color) => set({ color })} />
        </fieldset>
        <div>
          <div className="mb-2 text-sm font-medium text-ink">{t('programEditor.program.cover')}</div>
          <ProgramBanner program={draft} className="overflow-hidden rounded-md border border-line" />
          <div className="mt-2 flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              isLoading={uploading}
              leftIcon={<ImagePlus className="h-4 w-4" />}
              onClick={() => coverRef.current?.click()}
            >
              {t(draft.cover ? 'programEditor.program.changeCover' : 'programEditor.program.addCover')}
            </Button>
            {draft.cover && (
              <Button type="button" size="sm" variant="ghost" onClick={() => set({ cover: null })}>
                {t('programEditor.program.removeCover')}
              </Button>
            )}
          </div>
          <input
            ref={coverRef}
            type="file"
            hidden
            accept={IMAGE_ACCEPT}
            data-testid="program-cover"
            onChange={(event) => {
              void uploadCover(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={uploading} isLoading={create.isPending || update.isPending}>
          {t(program ? 'common.saveChanges' : 'programEditor.program.add')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Name, summary, colour and cover of a program. `undefined` = closed, `null` = a new program. */
export function ProgramDialog({ program, ...props }: Omit<ProgramFormProps, 'program'> & { program?: DraftProgram | null }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={program !== undefined}
      onClose={props.onClose}
      title={t(program ? 'programEditor.program.editTitle' : 'programEditor.program.newTitle')}
      description={t('programEditor.program.liveHint')}
      size="lg"
    >
      {program !== undefined && <ProgramForm program={program} {...props} />}
    </Dialog>
  );
}
