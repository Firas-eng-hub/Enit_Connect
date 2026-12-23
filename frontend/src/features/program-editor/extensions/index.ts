import { mergeAttributes, Node, type Extensions } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { config } from '@/app/config/env';
import { resolvePictureSrc } from '@/shared/lib/media';
import { AttachmentView } from './AttachmentView';

/*
 * Blocks and marks of a programs topic. Adding one here also needs the allowlist in
 * Backend/utils/rich-content.js and the reader in features/programs/ui/RichContent.tsx.
 */

/** The address to store: uploads without the API's host, other pictures only over https. */
const storedAddress = (src: string | null): string | null => {
  if (!src) return null;
  const path = config.apiUrl && src.startsWith(config.apiUrl) ? src.slice(config.apiUrl.length) : src;
  return path.startsWith('/uploads/') || path.startsWith('https://') ? path : null;
};

const dataAttribute = (name: string, fallback: string | null = null) => ({
  default: fallback,
  parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`) ?? fallback,
  renderHTML: (attributes: Record<string, unknown>) => (attributes[name] ? { [`data-${name}`]: attributes[name] } : {}),
});

const Picture = Image.extend({
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => storedAddress(element.getAttribute('src')),
        renderHTML: (attributes) => ({ src: resolvePictureSrc(attributes.src) }),
      },
      alt: { default: null },
      size: dataAttribute('size'),
      align: dataAttribute('align'),
    };
  },
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs: (element) => (storedAddress(element.getAttribute('src')) ? null : false) }];
  },
});

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return { tone: dataAttribute('tone', 'info') };
  },
  parseHTML() {
    return [{ tag: 'div.callout' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ class: 'callout' }, HTMLAttributes), 0];
  },
});

const Attachment = Node.create({
  name: 'attachment',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      url: dataAttribute('url'),
      name: dataAttribute('name'),
      size: {
        ...dataAttribute('size'),
        parseHTML: (element: HTMLElement) => Number(element.getAttribute('data-size')) || null,
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-attachment][data-url]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ 'data-attachment': '' }, HTMLAttributes)];
  },
  addNodeView() {
    return ReactNodeViewRenderer(AttachmentView);
  },
});

export const buildExtensions = (placeholder: string): Extensions => [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    link: { openOnClick: false, defaultProtocol: 'https', protocols: ['mailto', 'tel'] },
  }),
  TextStyleKit.configure({ fontFamily: false, lineHeight: false }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TableKit.configure({ table: { resizable: true } }),
  Placeholder.configure({ placeholder }),
  Picture,
  Callout,
  Attachment,
];

/** Pages copied from Word or the web start at h1 and go down to h6; topics use h2 to h4. */
export const adaptPastedHeadings = (html: string) =>
  html.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[56]\b/gi, '<$1h4');
