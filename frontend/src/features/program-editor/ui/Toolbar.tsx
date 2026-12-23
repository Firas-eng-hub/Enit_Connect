import { useRef, useState } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import {
  Baseline, Bold, Eraser, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Paperclip, Quote,
  Redo2, StickyNote, Strikethrough, Table, TextAlignCenter, TextAlignEnd, TextAlignStart, Underline, Undo2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CALLOUT_TONES, type CalloutTone } from '@/entities/program';
import { cn } from '@/shared/lib/utils';
import { FILE_ACCEPT, IMAGE_ACCEPT } from '../lib/files';
import { HIGHLIGHT_COLORS, TEXT_COLORS } from '../lib/palette';
import { ColorSwatches } from './ColorSwatches';
import { BlockTools } from './BlockTools';
import { LinkDialog } from './LinkDialog';
import { Popover } from './Popover';
import { ToolButton } from './ToolButton';

const HEADINGS = [2, 3, 4] as const;
const SIZES = { small: '0.875rem', large: '1.25rem', huge: '1.625rem' } as const;
const TONE_BACKGROUND: Record<CalloutTone, string> = {
  info: 'border-primary-200 bg-primary-50',
  success: 'border-success-200 bg-success-50',
  warning: 'border-warning-200 bg-warning-50',
  danger: 'border-danger-200 bg-danger-50',
};

const selectClass =
  'h-8 rounded-md border border-neutral-300 bg-surface px-2 text-sm text-ink hover:border-neutral-400 focus:border-ink focus:outline-none focus:ring-2 focus:ring-gold/40';

const Divider = () => <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />;

function useToolbarState(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const style = current.getAttributes('textStyle');
      return {
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
        heading: HEADINGS.find((level) => current.isActive('heading', { level })) ?? null,
        size: (style.fontSize as string | undefined) ?? '',
        color: (style.color as string | undefined) ?? null,
        highlight: (style.backgroundColor as string | undefined) ?? null,
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        underline: current.isActive('underline'),
        strike: current.isActive('strike'),
        bulletList: current.isActive('bulletList'),
        orderedList: current.isActive('orderedList'),
        blockquote: current.isActive('blockquote'),
        callout: current.isActive('callout'),
        table: current.isActive('table'),
        link: current.isActive('link'),
        left: current.isActive({ textAlign: 'left' }),
        center: current.isActive({ textAlign: 'center' }),
        right: current.isActive({ textAlign: 'right' }),
      };
    },
  });
}

interface ToolbarProps {
  editor: Editor;
  uploading: string | null;
  onFiles: (files: File[], kind: 'image' | 'any') => void;
}

export function Toolbar({ editor, uploading, onFiles }: ToolbarProps) {
  const { t } = useTranslation();
  const state = useToolbarState(editor);
  const [linkOpen, setLinkOpen] = useState(false);
  const imageRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const run = () => editor.chain().focus();
  const label = (key: string) => t(`programEditor.tools.${key}`);

  const setAlign = (align: 'left' | 'center' | 'right') =>
    state[align] ? run().unsetTextAlign().run() : run().setTextAlign(align).run();

  const setTone = (tone: CalloutTone) =>
    state.callout ? run().updateAttributes('callout', { tone }).run() : run().wrapIn('callout', { tone }).run();

  const fileInput = (ref: typeof imageRef, accept: string, kind: 'image' | 'any') => (
    <input
      ref={ref}
      type="file"
      multiple
      hidden
      accept={accept}
      data-testid={`insert-${kind}`}
      onChange={(event) => {
        onFiles([...(event.target.files ?? [])], kind);
        event.target.value = '';
      }}
    />
  );

  return (
    <div>
      <div role="toolbar" aria-label={label('label')} className="flex flex-wrap items-center gap-0.5">
        <ToolButton icon={Undo2} label={label('undo')} disabled={!state.canUndo} onClick={() => run().undo().run()} className="rtl:-scale-x-100" />
        <ToolButton icon={Redo2} label={label('redo')} disabled={!state.canRedo} onClick={() => run().redo().run()} className="rtl:-scale-x-100" />
        <Divider />
        <select
          aria-label={label('textType')}
          className={selectClass}
          value={state.heading ?? 'text'}
          onChange={(event) => {
            const level = HEADINGS.find((entry) => String(entry) === event.target.value);
            if (level) run().setHeading({ level }).run();
            else run().setParagraph().run();
          }}
        >
          <option value="text">{label('text')}</option>
          {HEADINGS.map((level) => (
            <option key={level} value={level}>
              {label(`heading${level}`)}
            </option>
          ))}
        </select>
        <select
          aria-label={label('textSize')}
          className={cn(selectClass, 'ms-1')}
          value={state.size}
          onChange={(event) =>
            event.target.value ? run().setFontSize(event.target.value).run() : run().unsetFontSize().run()
          }
        >
          <option value="">{label('sizeNormal')}</option>
          <option value={SIZES.small}>{label('sizeSmall')}</option>
          <option value={SIZES.large}>{label('sizeLarge')}</option>
          <option value={SIZES.huge}>{label('sizeHuge')}</option>
          {state.size && !Object.values<string>(SIZES).includes(state.size) && <option value={state.size}>{state.size}</option>}
        </select>
        <Divider />
        <ToolButton icon={Bold} label={label('bold')} active={state.bold} onClick={() => run().toggleBold().run()} />
        <ToolButton icon={Italic} label={label('italic')} active={state.italic} onClick={() => run().toggleItalic().run()} />
        <ToolButton icon={Underline} label={label('underline')} active={state.underline} onClick={() => run().toggleUnderline().run()} />
        <ToolButton icon={Strikethrough} label={label('strike')} active={state.strike} onClick={() => run().toggleStrike().run()} />
        <Popover
          label={label('color')}
          trigger={({ open, toggle }) => (
            <ToolButton icon={Baseline} label={label('color')} bar={state.color ?? 'rgb(var(--body))'} aria-expanded={open} onClick={toggle} />
          )}
        >
          {(close) => (
            <>
              <ColorSwatches
                colors={TEXT_COLORS}
                value={state.color}
                onPick={(color) => {
                  run().setColor(color).run();
                  close();
                }}
                onCustom={(color) => editor.commands.setColor(color)}
              />
              <button
                type="button"
                className="mt-3 text-sm font-medium text-ink underline underline-offset-2 hover:no-underline"
                onClick={() => {
                  run().unsetColor().run();
                  close();
                }}
              >
                {label('noColor')}
              </button>
            </>
          )}
        </Popover>
        <Popover
          label={label('highlight')}
          trigger={({ open, toggle }) => (
            <ToolButton icon={Highlighter} label={label('highlight')} bar={state.highlight ?? 'transparent'} aria-expanded={open} onClick={toggle} />
          )}
        >
          {(close) => (
            <>
              <ColorSwatches
                colors={HIGHLIGHT_COLORS}
                value={state.highlight}
                onPick={(color) => {
                  run().setBackgroundColor(color).run();
                  close();
                }}
                onCustom={(color) => editor.commands.setBackgroundColor(color)}
              />
              <button
                type="button"
                className="mt-3 text-sm font-medium text-ink underline underline-offset-2 hover:no-underline"
                onClick={() => {
                  run().unsetBackgroundColor().run();
                  close();
                }}
              >
                {label('noHighlight')}
              </button>
            </>
          )}
        </Popover>
        <ToolButton icon={Eraser} label={label('clear')} onClick={() => run().unsetAllMarks().unsetTextAlign().run()} />
        <Divider />
        <ToolButton icon={TextAlignStart} label={label('left')} active={state.left} onClick={() => setAlign('left')} />
        <ToolButton icon={TextAlignCenter} label={label('center')} active={state.center} onClick={() => setAlign('center')} />
        <ToolButton icon={TextAlignEnd} label={label('right')} active={state.right} onClick={() => setAlign('right')} />
        <Divider />
        <ToolButton icon={List} label={label('bullets')} active={state.bulletList} onClick={() => run().toggleBulletList().run()} className="rtl:-scale-x-100" />
        <ToolButton icon={ListOrdered} label={label('numbers')} active={state.orderedList} onClick={() => run().toggleOrderedList().run()} />
        <ToolButton icon={Quote} label={label('quote')} active={state.blockquote} onClick={() => run().toggleBlockquote().run()} />
        <Popover
          label={label('box')}
          trigger={({ open, toggle }) => (
            <ToolButton icon={StickyNote} label={label('box')} active={state.callout} aria-expanded={open} onClick={toggle} />
          )}
        >
          {(close) => (
            <div className="flex w-44 flex-col gap-1.5">
              {CALLOUT_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  className={cn('rounded-md border px-3 py-1.5 text-start text-sm font-medium text-ink hover:brightness-95', TONE_BACKGROUND[tone])}
                  onClick={() => {
                    setTone(tone);
                    close();
                  }}
                >
                  {t(`programEditor.tones.${tone}`)}
                </button>
              ))}
            </div>
          )}
        </Popover>
        <Divider />
        <ToolButton icon={Link2} label={label('link')} active={state.link} onClick={() => setLinkOpen(true)} />
        <ToolButton icon={ImagePlus} label={label('image')} disabled={!!uploading} onClick={() => imageRef.current?.click()} />
        <ToolButton icon={Paperclip} label={label('file')} disabled={!!uploading} onClick={() => fileRef.current?.click()} />
        <ToolButton
          icon={Table}
          label={label('table')}
          disabled={state.table}
          onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        />
        <ToolButton icon={Minus} label={label('line')} onClick={() => run().setHorizontalRule().run()} />
        {fileInput(imageRef, IMAGE_ACCEPT, 'image')}
        {fileInput(fileRef, FILE_ACCEPT, 'any')}
      </div>
      <BlockTools editor={editor} />
      <p aria-live="polite" className={cn('text-sm text-muted-foreground', uploading && 'pt-2')}>
        {uploading && t('programEditor.uploading', { name: uploading })}
      </p>
      <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </div>
  );
}
