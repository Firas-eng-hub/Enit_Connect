import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  EMPTY_DOC,
  isEmptyContent,
  textDirection,
  useDeletePage,
  useDraftPage,
  useSavePage,
  useUnpublishPage,
  type DraftPage,
  type RichDoc,
} from '@/entities/program';
import { ProgramArticle } from '@/features/programs';
import { formatDateTime, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { Dropdown, DropdownItem } from '@/shared/ui/Dropdown';
import { PageState } from '@/shared/ui/PageState';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/Tabs';
import { useToastHelpers } from '@/shared/ui/Toast';
import { adaptPastedHeadings, buildExtensions } from '../extensions';
import { useFileInsert } from '../model/useFileInsert';
import { DISCARD, useUnsavedGuard } from '../model/useUnsavedGuard';
import { StatusBadge } from './StatusBadge';
import { Toolbar } from './Toolbar';
import '@/features/programs/rich-content.css';
import '../editor.css';

type Tab = 'write' | 'preview';

/** The editor always keeps an empty last line to type on; readers don't need it. */
const withoutLastBlank = (doc: RichDoc): RichDoc => {
  const content = [...(doc.content ?? [])];
  while (content.length && content.at(-1)!.type === 'paragraph' && !content.at(-1)!.content?.length) content.pop();
  return { ...doc, content };
};

function OpenPage({ page }: { page: DraftPage }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const savePage = useSavePage(page.id);
  const unpublish = useUnpublishPage(page.id);
  const deletePage = useDeletePage();
  const { uploading, insertFiles } = useFileInsert();

  const [title, setTitle] = useState(page.title);
  const [titleMissing, setTitleMissing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>('write');
  const [preview, setPreview] = useState<RichDoc>(EMPTY_DOC);
  const titleRef = useRef<HTMLInputElement>(null);
  // Counts edits, so typing during a save is not marked as saved.
  const edits = useRef(0);
  const touch = () => {
    edits.current += 1;
    setDirty(true);
  };
  useUnsavedGuard(dirty);

  const editor = useEditor({
    extensions: buildExtensions(t('programEditor.placeholder')),
    content: page.content.content?.length ? page.content : '',
    onUpdate: touch,
    editorProps: {
      attributes: ({ doc }) => ({
        class: 'rich-content',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': t('programEditor.contentLabel'),
        dir: textDirection(doc.textBetween(0, Math.min(doc.content.size, 2000), ' ')),
      }),
      transformPastedHTML: adaptPastedHeadings,
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        // Word also puts a picture of the copied text on the clipboard; prefer the text itself.
        if (!files.length || event.clipboardData?.getData('text/html')) return false;
        void insertFiles(editor, files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (moved || !files.length) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (at) editor.commands.setTextSelection(at.pos);
        void insertFiles(editor, files);
        return true;
      },
    },
  });

  const save = async (publish: boolean) => {
    const cleanTitle = title.trim();
    const content = withoutLastBlank(editor.getJSON() as RichDoc);
    if (!cleanTitle) {
      setTab('write');
      setTitleMissing(true);
      titleRef.current?.focus();
      return;
    }
    if (publish && isEmptyContent(content)) {
      toast.error(t('programEditor.emptyPage'));
      return;
    }
    const version = edits.current;
    try {
      await savePage.mutateAsync({ title: cleanTitle, content, publish });
      if (edits.current === version) setDirty(false);
      if (publish) toast.success(t('programEditor.published'));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('programEditor.saveFailed')));
    }
  };

  // Ctrl+S / Cmd+S saves the draft, wherever the cursor is on this page.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void saveRef.current(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const hide = async () => {
    const ok = await confirm({
      title: t('programEditor.unpublish.title'),
      description: t('programEditor.unpublish.body'),
      confirmLabel: t('programEditor.unpublish.action'),
    });
    if (!ok) return;
    unpublish.mutate(undefined, {
      onSuccess: () => toast.success(t('programEditor.unpublish.done')),
      onError: (err) => toast.error(getApiErrorMessage(err, t('programEditor.saveFailed'))),
    });
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('programEditor.deleteTopic.title', { title: page.title }),
      description: t('programEditor.deleteTopic.body'),
      confirmLabel: t('programEditor.deleteTopic.action'),
    });
    if (!ok) return;
    try {
      await deletePage.mutateAsync(page.id);
      navigate('/user/programs-editor', DISCARD);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('programEditor.saveFailed')));
    }
  };

  const openTab = (value: string) => {
    if (value === 'preview') setPreview(withoutLastBlank(editor.getJSON() as RichDoc));
    setTab(value as Tab);
  };
  const saving = savePage.isPending;
  const publishing = saving && !!savePage.variables?.publish;

  return (
    <div>
      {/* Stays in view while writing: a long topic can be saved or published from anywhere. */}
      <div className="z-20 bg-canvas md:sticky md:top-[var(--topbar-height)] md:-mt-2 md:pt-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-3">
          <Tabs value={tab} onValueChange={openTab}>
            <TabsList className="gap-5 border-b-0">
              <TabsTrigger value="write" className="mb-0 py-1.5">{t('programEditor.write')}</TabsTrigger>
              <TabsTrigger value="preview" className="mb-0 py-1.5">{t('programEditor.preview')}</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground" aria-live="polite">
            <StatusBadge status={page.status} />
            <span>
              {dirty ? t('programEditor.unsaved') : t('programEditor.savedAt', { date: formatDateTime(page.updatedAt) })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" disabled={!dirty || saving} isLoading={saving && !publishing} onClick={() => save(false)}>
              {t('programEditor.saveDraft')}
            </Button>
            <Button
              size="sm"
              disabled={saving || !!uploading || (page.status === 'published' && !dirty)}
              isLoading={publishing}
              onClick={() => save(true)}
            >
              {t(page.status === 'draft' ? 'programEditor.publish' : 'programEditor.publishChanges')}
            </Button>
            <Dropdown
              trigger={
                <Button size="sm" variant="secondary" aria-label={t('programEditor.topicActions')}>
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </Button>
              }
            >
              {page.status !== 'draft' && <DropdownItem onClick={hide}>{t('programEditor.unpublish.action')}</DropdownItem>}
              <DropdownItem danger onClick={remove}>
                {t('programEditor.deleteTopic.action')}
              </DropdownItem>
            </Dropdown>
          </div>
        </div>
        <div hidden={tab !== 'write'} className="rounded-t-lg border border-line bg-surface px-3 py-2">
          <Toolbar editor={editor} uploading={uploading} onFiles={(files, kind) => insertFiles(editor, files, kind)} />
        </div>
      </div>

      {/* Hidden rather than removed during the preview, so undo history and cursor survive it. */}
      <div role="tabpanel" hidden={tab !== 'write'} className="program-editor rounded-b-lg border border-t-0 border-line bg-surface">
        <div className="px-5 py-6 sm:px-8">
          <input
            ref={titleRef}
            value={title}
            maxLength={160}
            dir="auto"
            aria-label={t('programEditor.titleLabel')}
            aria-invalid={titleMissing}
            placeholder={t('programEditor.titleLabel')}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleMissing(false);
              touch();
            }}
            className="w-full border-0 bg-transparent p-0 text-2xl font-semibold text-ink placeholder:text-neutral-400 focus:outline-none focus-visible:shadow-none focus-visible:outline-none md:text-3xl"
          />
          {titleMissing && (
            <p role="alert" className="mt-1.5 text-sm text-danger-600">
              {t('programEditor.titleMissing')}
            </p>
          )}
          <div className="mt-6">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {tab === 'preview' && (
        <div role="tabpanel">
          <p className="mb-3 text-sm text-muted-foreground">
            {t(dirty || page.status !== 'published' ? 'programEditor.previewPrivate' : 'programEditor.previewLive')}
          </p>
          <ProgramArticle title={title.trim() || t('programEditor.untitled')} content={preview} publishedAt={new Date().toISOString()} />
        </div>
      )}
    </div>
  );
}

export function PageEditor({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useDraftPage(pageId);
  return (
    <PageState loading={isPending} error={isError ? t('programEditor.topicFailed') : null} onRetry={refetch}>
      {data && <OpenPage page={data} />}
    </PageState>
  );
}
