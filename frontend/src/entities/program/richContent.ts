/** The rich text of a topic: a TipTap JSON document. The API stores only what this describes. */
export interface RichMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: RichMark[];
  content?: RichNode[];
}

export type RichDoc = RichNode;

export const EMPTY_DOC: RichDoc = { type: 'doc', content: [] };

export const CALLOUT_TONES = ['info', 'success', 'warning', 'danger'] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];

const STANDALONE = new Set(['image', 'attachment', 'horizontalRule', 'table']);

/** True when there is nothing a reader could see. */
export const isEmptyContent = (node: RichNode): boolean =>
  !node.text?.trim() && !STANDALONE.has(node.type ?? '') && (node.content ?? []).every(isEmptyContent);

const LETTER = /\p{L}/u;
const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** Direction of the first word: pages follow the language they are written in, not the interface's. */
export const textDirection = (text: string): 'ltr' | 'rtl' => (RTL_LETTER.test(text.match(LETTER)?.[0] ?? '') ? 'rtl' : 'ltr');

const firstWords = (node: RichNode): string => {
  if (node.text && LETTER.test(node.text)) return node.text;
  for (const child of node.content ?? []) {
    const found = firstWords(child);
    if (found) return found;
  }
  return '';
};

export const contentDirection = (node: RichNode) => textDirection(firstWords(node));
