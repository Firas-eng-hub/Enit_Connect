import { useState, type ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';

/** Changes the selected picture or file in place, so it stays selected while a name is typed. */
const setSelectedAttribute = (editor: Editor, name: string, value: unknown) =>
  editor.commands.command(({ tr, state }) => {
    if (!(state.selection instanceof NodeSelection)) return false;
    tr.setNodeAttribute(state.selection.from, name, value);
    return true;
  });

function Tool({ children, active, danger, onClick }: { children: ReactNode; active?: boolean; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'h-7 rounded-md px-2 text-sm font-medium text-body hover:bg-neutral-200 hover:text-ink',
        active && 'bg-primary-100 text-ink hover:bg-primary-100',
        danger && 'text-danger-600 hover:bg-danger-50 hover:text-danger-700'
      )}
    >
      {children}
    </button>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="mt-2 flex flex-wrap items-center gap-1 rounded-md bg-canvas px-2 py-1.5">
    {children}
  </div>
);

interface NameFieldProps {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  required?: boolean;
  onChange: (value: string) => void;
}

/** Keeps what is typed, and passes it on unless a required name would become empty. */
function NameField({ id, label, value, maxLength, required, onChange }: NameFieldProps) {
  const [text, setText] = useState(value);
  return (
    <label htmlFor={id} className="flex min-w-0 flex-1 basis-64 items-center gap-2 text-sm text-body">
      <span className="flex-shrink-0">{label}</span>
      <input
        id={id}
        value={text}
        maxLength={maxLength}
        dir="auto"
        onChange={(event) => {
          setText(event.target.value);
          if (event.target.value.trim() || !required) onChange(event.target.value);
        }}
        className="h-7 w-full min-w-0 rounded-md border border-neutral-300 bg-surface px-2 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-gold/40"
      />
    </label>
  );
}

/** Options for the table, box, picture or file the cursor is on. */
export function BlockTools({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      const node = selection instanceof NodeSelection ? selection.node : null;
      return {
        table: current.isActive('table'),
        callout: current.isActive('callout'),
        selected: node && ['image', 'attachment'].includes(node.type.name) ? node.type.name : null,
        position: selection.from,
        attrs: node?.attrs ?? null,
      };
    },
  });
  const run = () => editor.chain().focus();
  const label = (key: string) => t(`programEditor.block.${key}`);
  const remove = <Tool danger onClick={() => run().deleteSelection().run()}>{label('remove')}</Tool>;

  if (state.selected === 'image') {
    const set = (name: string, value: string | null) => setSelectedAttribute(editor, name, value);
    return (
      <Row label={label('image')}>
        {([null, 'small', 'medium', 'full'] as const).map((size) => (
          <Tool key={size ?? 'original'} active={(state.attrs?.size ?? null) === size} onClick={() => set('size', size)}>
            {label(`size_${size ?? 'original'}`)}
          </Tool>
        ))}
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        {(['start', 'center', 'end'] as const).map((align) => (
          <Tool key={align} active={(state.attrs?.align ?? 'start') === align} onClick={() => set('align', align)}>
            {label(`align_${align}`)}
          </Tool>
        ))}
        <NameField
          key={state.position}
          id="image-description"
          label={label('alt')}
          value={state.attrs?.alt ?? ''}
          maxLength={300}
          onChange={(value) => set('alt', value)}
        />
        {remove}
      </Row>
    );
  }

  if (state.selected === 'attachment') {
    return (
      <Row label={label('file')}>
        <NameField
          key={state.position}
          id="file-name"
          label={label('fileName')}
          value={state.attrs?.name ?? ''}
          maxLength={200}
          required
          onChange={(value) => setSelectedAttribute(editor, 'name', value)}
        />
        {remove}
      </Row>
    );
  }

  return (
    <>
      {state.callout && (
        <Row label={label('box')}>
          <Tool onClick={() => run().lift('callout').run()}>{label('unwrap')}</Tool>
          <Tool danger onClick={() => run().deleteNode('callout').run()}>{label('removeBox')}</Tool>
        </Row>
      )}
      {state.table && (
        <Row label={label('table')}>
          <Tool onClick={() => run().addRowAfter().run()}>{label('addRow')}</Tool>
          <Tool onClick={() => run().addColumnAfter().run()}>{label('addColumn')}</Tool>
          <Tool onClick={() => run().deleteRow().run()}>{label('deleteRow')}</Tool>
          <Tool onClick={() => run().deleteColumn().run()}>{label('deleteColumn')}</Tool>
          <Tool onClick={() => run().toggleHeaderRow().run()}>{label('headerRow')}</Tool>
          <Tool onClick={() => run().mergeOrSplit().run()}>{label('merge')}</Tool>
          <Tool danger onClick={() => run().deleteTable().run()}>{label('deleteTable')}</Tool>
        </Row>
      )}
    </>
  );
}
