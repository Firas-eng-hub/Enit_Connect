/**
 * Rich text of the programs section: a TipTap/ProseMirror JSON document.
 * It is rebuilt from an allowlist before it is stored, so only known blocks, known attributes and
 * safe addresses can reach a reader. Must stay in step with the editor's extensions
 * (frontend/src/features/program-editor/extensions) and the reader (features/programs/ui/RichContent).
 */
const UPLOAD_PATH = /^\/uploads\/program-[0-9a-f-]{36}\.[a-z]{3,4}$/;
const UPLOAD_NAMES = /program-[0-9a-f-]{36}\.[a-z]{3,4}/g;
const COLOR = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|#[0-9a-f]{8}|rgba?\([\d\s.,%/]{5,40}\))$/i;
const FONT_SIZE = /^(\d{1,2}(?:\.\d{1,4})?)(px|pt|rem|em)$/;
const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const MAX_DEPTH = 40;
const MAX_NODES = 20000;

class RichContentError extends Error {}

const text = (max) => (value) => (typeof value === "string" && value ? value.slice(0, max) : undefined);
const oneOf = (...allowed) => (value) => (allowed.includes(value) ? value : undefined);
const matching = (pattern) => (value) => (typeof value === "string" && pattern.test(value) ? value : undefined);
const integer = (min, max) => (value) => (Number.isInteger(value) && value >= min && value <= max ? value : undefined);

const parseUrl = (value) => {
  try {
    return typeof value === "string" && value.length <= 2000 ? new URL(value) : null;
  } catch {
    return null;
  }
};
const href = (value) => (LINK_PROTOCOLS.has(parseUrl(value)?.protocol) ? value : undefined);
const imageSource = (value) =>
  matching(UPLOAD_PATH)(value) || (parseUrl(value)?.protocol === "https:" ? value : undefined);
const fontSize = (value) => {
  const [, amount, unit] = FONT_SIZE.exec(value) || [];
  if (!amount) return undefined;
  const px = Number(amount) * { px: 1, pt: 4 / 3, rem: 16, em: 16 }[unit];
  return px >= 8 && px <= 72 ? value : undefined;
};
const columnWidths = (value) =>
  Array.isArray(value) && value.length <= 50 && value.every((width) => width === null || integer(0, 5000)(width) !== undefined)
    ? value
    : undefined;

const align = oneOf("left", "center", "right", "justify");
const cell = { colspan: integer(1, 50), rowspan: integer(1, 500), colwidth: columnWidths };

// Allowed attributes per block. "required" attributes make the block meaningless when invalid.
const NODES = {
  paragraph: { attrs: { textAlign: align } },
  heading: { attrs: { textAlign: align, level: oneOf(2, 3, 4) }, required: ["level"] },
  bulletList: {},
  orderedList: { attrs: { start: integer(0, 9999) } },
  listItem: {},
  blockquote: {},
  codeBlock: {},
  horizontalRule: {},
  hardBreak: {},
  callout: { attrs: { tone: oneOf("info", "success", "warning", "danger") }, required: ["tone"] },
  image: {
    attrs: {
      src: imageSource,
      alt: text(300),
      size: oneOf("small", "medium", "full"),
      align: oneOf("start", "center", "end"),
    },
    required: ["src"],
  },
  attachment: {
    attrs: { url: matching(UPLOAD_PATH), name: text(200), size: integer(0, 1e9) },
    required: ["url", "name"],
  },
  table: {},
  tableRow: {},
  tableHeader: { attrs: cell },
  tableCell: { attrs: cell },
};

const MARKS = {
  bold: {},
  italic: {},
  underline: {},
  strike: {},
  code: {},
  link: { attrs: { href }, required: ["href"] },
  textStyle: { attrs: { color: matching(COLOR), backgroundColor: matching(COLOR), fontSize } },
};

/** Keeps the allowed attributes. Returns null when a required one is missing or unsafe. */
const cleanAttrs = ({ attrs: rules = {}, required = [] }, attrs) => {
  const clean = {};
  for (const [name, check] of Object.entries(rules)) {
    const value = check(attrs?.[name]);
    if (value !== undefined) clean[name] = value;
  }
  return required.every((name) => name in clean) ? clean : null;
};

const withAttrs = (type, attrs) => (Object.keys(attrs).length ? { type, attrs } : { type });
const known = (rules, type) => typeof type === "string" && Object.prototype.hasOwnProperty.call(rules, type);

const cleanMarks = (marks) =>
  (Array.isArray(marks) ? marks : []).flatMap((mark) => {
    if (!known(MARKS, mark?.type)) return [];
    const attrs = cleanAttrs(MARKS[mark.type], mark.attrs);
    return attrs ? [withAttrs(mark.type, attrs)] : [];
  });

/** Takes the JSON text sent by the editor and returns a safe document. Throws RichContentError. */
const parseRichContent = (json) => {
  let input;
  try {
    input = JSON.parse(json);
  } catch {
    throw new RichContentError("Page content is not valid.");
  }
  if (input?.type !== "doc") throw new RichContentError("Page content is not valid.");

  let count = 0;
  const cleanNode = (node, depth) => {
    count += 1;
    if (depth > MAX_DEPTH || count > MAX_NODES) throw new RichContentError("Page content is too long.");
    if (node?.type === "text") {
      if (typeof node.text !== "string" || !node.text) return [];
      const marks = cleanMarks(node.marks);
      return [{ type: "text", text: node.text, ...(marks.length && { marks }) }];
    }
    // Refuse rather than drop, so nothing the editor wrote disappears without a word.
    if (!known(NODES, node?.type)) throw new RichContentError("Page content has an unsupported block.");
    const attrs = cleanAttrs(NODES[node.type], node.attrs);
    if (!attrs) return [];
    const content = cleanChildren(node, depth);
    return [{ ...withAttrs(node.type, attrs), ...(content.length && { content }) }];
  };
  const cleanChildren = (node, depth) =>
    (Array.isArray(node.content) ? node.content : []).flatMap((child) => cleanNode(child, depth + 1));

  return { type: "doc", content: cleanChildren(input, 0) };
};

/** File names of the uploads a stored value points to. */
const listUploads = (...values) => [
  ...new Set(values.flatMap((value) => (value ? JSON.stringify(value).match(UPLOAD_NAMES) || [] : []))),
];

module.exports = { parseRichContent, listUploads, RichContentError, UPLOAD_PATH };
