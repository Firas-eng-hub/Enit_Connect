import { useState } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useCreatePage, useDeleteProgram, useReorder, type DraftProgram } from '@/entities/program';
import { cn, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { Dropdown, DropdownItem } from '@/shared/ui/Dropdown';
import { useToastHelpers } from '@/shared/ui/Toast';
import { DISCARD } from '../model/useUnsavedGuard';
import { ProgramDialog } from './ProgramForm';
import { StatusBadge } from './StatusBadge';

const EDITOR_PATH = '/user/programs-editor';

/** The ids with one entry moved up or down, or null at the end of the list. */
const moved = (items: { id: string }[], id: string, step: -1 | 1): string[] | null => {
  const ids = items.map((item) => item.id);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
};

function MoveButton({ icon: Icon, label, disabled, onClick }: { icon: typeof ArrowUp; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-1 text-neutral-500 hover:bg-neutral-200 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

interface ProgramTreeProps {
  programs: DraftProgram[];
  activePageId: string | null;
}

/** Every program with its topics: open, add, order, and edit program details. */
export function ProgramTree({ programs, activePageId }: ProgramTreeProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const createPage = useCreatePage();
  const deleteProgram = useDeleteProgram();
  const reorder = useReorder();
  const [form, setForm] = useState<DraftProgram | null | undefined>(undefined);
  const showError = (err: unknown) => toast.error(getApiErrorMessage(err, t('programEditor.saveFailed')));

  const open = (pageId: string) => navigate(`${EDITOR_PATH}?page=${pageId}`);
  const reorderTo = (ids: string[] | null, programId?: string) => {
    if (ids) reorder.mutate({ programId, ids }, { onError: showError });
  };

  const addTopic = (programId: string) =>
    createPage.mutate({ programId, title: t('programEditor.untitled') }, { onSuccess: (page) => open(page.id), onError: showError });

  const removeProgram = async (program: DraftProgram) => {
    const ok = await confirm({
      title: t('programEditor.deleteProgram.title', { name: program.name }),
      description: t('programEditor.deleteProgram.body', { count: program.pages.length }),
      confirmLabel: t('programEditor.deleteProgram.action'),
    });
    if (!ok) return;
    try {
      await deleteProgram.mutateAsync(program.id);
      if (program.pages.some((page) => page.id === activePageId)) navigate(EDITOR_PATH, DISCARD);
    } catch (err) {
      showError(err);
    }
  };

  return (
    <div className="space-y-5">
      {programs.map((program, index) => (
        <section key={program.id} aria-label={program.name}>
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 flex-shrink-0 rounded-sm" style={{ backgroundColor: program.color }} aria-hidden="true" />
            <h2 className="min-w-0 flex-1 break-words text-sm font-semibold md:text-sm" dir="auto">
              {program.name}
            </h2>
            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label={t('programEditor.programActions', { name: program.name })}
                  className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-200 hover:text-ink"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              }
            >
              <DropdownItem icon={<Pencil className="h-4 w-4" />} onClick={() => setForm(program)}>
                {t('programEditor.program.edit')}
              </DropdownItem>
              <DropdownItem
                icon={<ArrowUp className="h-4 w-4" />}
                disabled={index === 0}
                onClick={() => reorderTo(moved(programs, program.id, -1))}
              >
                {t('programEditor.moveUp')}
              </DropdownItem>
              <DropdownItem
                icon={<ArrowDown className="h-4 w-4" />}
                disabled={index === programs.length - 1}
                onClick={() => reorderTo(moved(programs, program.id, 1))}
              >
                {t('programEditor.moveDown')}
              </DropdownItem>
              <DropdownItem danger icon={<Trash2 className="h-4 w-4" />} onClick={() => removeProgram(program)}>
                {t('programEditor.deleteProgram.action')}
              </DropdownItem>
            </Dropdown>
          </div>

          <ul className="mt-1.5 space-y-0.5">
            {program.pages.map((page, position) => {
              const active = page.id === activePageId;
              return (
                <li key={page.id} className={cn('group flex items-center gap-1 rounded-md pe-1', active ? 'bg-primary-100' : 'hover:bg-surface')}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => open(page.id)}
                    className="min-w-0 flex-1 px-3 py-2 text-start"
                  >
                    <span className="block break-words text-sm font-medium text-ink">
                      <bdi>{page.title}</bdi>
                    </span>
                    <span className="mt-1 block">
                      <StatusBadge status={page.status} />
                    </span>
                  </button>
                  {program.pages.length > 1 && (
                    <span className={cn('flex flex-col', !active && 'opacity-0 focus-within:opacity-100 group-hover:opacity-100')}>
                      <MoveButton
                        icon={ArrowUp}
                        label={t('programEditor.moveTopicUp', { title: page.title })}
                        disabled={position === 0}
                        onClick={() => reorderTo(moved(program.pages, page.id, -1), program.id)}
                      />
                      <MoveButton
                        icon={ArrowDown}
                        label={t('programEditor.moveTopicDown', { title: page.title })}
                        disabled={position === program.pages.length - 1}
                        onClick={() => reorderTo(moved(program.pages, page.id, 1), program.id)}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <Button
            size="sm"
            variant="ghost"
            className="mt-1"
            disabled={createPage.isPending}
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => addTopic(program.id)}
            aria-label={t('programEditor.addTopicTo', { name: program.name })}
          >
            {t('programEditor.addTopic')}
          </Button>
        </section>
      ))}

      <Button variant="secondary" size="sm" className="w-full" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setForm(null)}>
        {t('programEditor.program.new')}
      </Button>
      <ProgramDialog program={form} onClose={() => setForm(undefined)} onSaved={() => setForm(undefined)} />
    </div>
  );
}
