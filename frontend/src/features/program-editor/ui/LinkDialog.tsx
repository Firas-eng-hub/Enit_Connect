import { useState, type FormEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/Button';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';
import { normalizeLink } from '../lib/links';

function LinkForm({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const current = editor.getAttributes('link').href as string | undefined;
  const needsText = editor.state.selection.empty && !current;
  const [address, setAddress] = useState(current ?? '');
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const href = normalizeLink(address);
    if (!href) {
      setInvalid(true);
      return;
    }
    onClose();
    const chain = editor.chain().focus();
    if (needsText) {
      chain.insertContent({ type: 'text', text: text.trim() || address.trim(), marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      chain.extendMarkRange('link').setLink({ href }).run();
    }
  };

  return (
    <form noValidate onSubmit={submit}>
      <div className="space-y-4">
        <Input
          id="link-address"
          label={t('programEditor.link.address')}
          placeholder="www.daad.de"
          value={address}
          autoFocus
          dir="ltr"
          onChange={(event) => {
            setAddress(event.target.value);
            setInvalid(false);
          }}
          error={invalid ? t('programEditor.link.invalid') : undefined}
        />
        {needsText && (
          <Input
            id="link-text"
            label={t('programEditor.link.text')}
            value={text}
            dir="auto"
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </div>
      <DialogFooter>
        {current && (
          <Button
            type="button"
            variant="ghost"
            className="me-auto"
            onClick={() => {
              onClose();
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
            }}
          >
            {t('programEditor.link.remove')}
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit">{t('programEditor.link.save')}</Button>
      </DialogFooter>
    </form>
  );
}

export function LinkDialog({ editor, open, onClose }: { editor: Editor; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} title={t('programEditor.link.title')}>
      <LinkForm editor={editor} onClose={onClose} />
    </Dialog>
  );
}
