import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { contentDirection, type RichDoc, type RichMark, type RichNode } from '@/entities/program';
import { resolvePictureSrc } from '@/shared/lib/media';
import { Attachment } from './Attachment';
import '../rich-content.css';

/**
 * Shows a stored topic. Builds React elements from the JSON (no HTML strings), so nothing in the
 * content can run as code. Block and mark names match Backend/utils/rich-content.js.
 */

const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

const string = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
const number = (value: unknown) => (typeof value === 'number' ? value : undefined);

function withMark(children: ReactNode, mark: RichMark): ReactNode {
  switch (mark.type) {
    case 'bold':
      return <strong>{children}</strong>;
    case 'italic':
      return <em>{children}</em>;
    case 'underline':
      return <u>{children}</u>;
    case 'strike':
      return <s>{children}</s>;
    case 'code':
      return <code>{children}</code>;
    case 'textStyle': {
      const style: CSSProperties = {
        color: string(mark.attrs?.color),
        backgroundColor: string(mark.attrs?.backgroundColor),
        fontSize: string(mark.attrs?.fontSize),
      };
      return <span style={style}>{children}</span>;
    }
    case 'link': {
      const href = string(mark.attrs?.href);
      if (!href || !SAFE_LINK.test(href)) return children;
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    }
    default:
      return children;
  }
}

const renderChildren = (node: RichNode): ReactNode =>
  node.content?.map((child, index) => <Fragment key={index}>{renderNode(child)}</Fragment>);

const textAlign = (node: RichNode): CSSProperties | undefined => {
  const align = string(node.attrs?.textAlign);
  return align ? { textAlign: align as CSSProperties['textAlign'] } : undefined;
};

/** Column widths set by dragging in the editor, read from the first row. */
function columnWidths(table: RichNode): (number | undefined)[] | null {
  const widths = (table.content?.[0]?.content ?? []).flatMap((cell) => {
    const own: unknown[] = Array.isArray(cell.attrs?.colwidth) ? cell.attrs.colwidth : [];
    return Array.from({ length: number(cell.attrs?.colspan) ?? 1 }, (_, i) => number(own[i]));
  });
  return widths.some(Boolean) ? widths : null;
}

function renderTable(node: RichNode) {
  const widths = columnWidths(node);
  return (
    <div className="tableWrapper">
      <table>
        {widths && (
          <colgroup>
            {widths.map((width, index) => (
              <col key={index} style={width ? { width } : undefined} />
            ))}
          </colgroup>
        )}
        <tbody>{renderChildren(node)}</tbody>
      </table>
    </div>
  );
}

function renderNode(node: RichNode): ReactNode {
  switch (node.type) {
    case 'text':
      return (node.marks ?? []).reduceRight<ReactNode>(withMark, node.text);
    case 'paragraph':
      return <p style={textAlign(node)}>{renderChildren(node)}</p>;
    case 'heading': {
      const level = number(node.attrs?.level);
      // The topic's own title is the h2 of the page.
      const Heading = level === 3 ? 'h3' : level === 4 ? 'h4' : 'h2';
      return <Heading style={textAlign(node)}>{renderChildren(node)}</Heading>;
    }
    case 'bulletList':
      return <ul>{renderChildren(node)}</ul>;
    case 'orderedList':
      return <ol start={number(node.attrs?.start)}>{renderChildren(node)}</ol>;
    case 'listItem':
      return <li>{renderChildren(node)}</li>;
    case 'blockquote':
      return <blockquote>{renderChildren(node)}</blockquote>;
    case 'codeBlock':
      return (
        <pre>
          <code>{renderChildren(node)}</code>
        </pre>
      );
    case 'horizontalRule':
      return <hr />;
    case 'hardBreak':
      return <br />;
    case 'callout':
      return (
        <div className="callout" data-tone={string(node.attrs?.tone)}>
          {renderChildren(node)}
        </div>
      );
    case 'image':
      return (
        <img
          src={resolvePictureSrc(string(node.attrs?.src)) ?? undefined}
          alt={string(node.attrs?.alt) ?? ''}
          data-size={string(node.attrs?.size)}
          data-align={string(node.attrs?.align)}
          loading="lazy"
        />
      );
    case 'attachment': {
      const url = string(node.attrs?.url);
      if (!url) return null;
      return <Attachment url={url} name={string(node.attrs?.name) ?? url} size={number(node.attrs?.size)} />;
    }
    case 'table':
      return renderTable(node);
    case 'tableRow':
      return <tr>{renderChildren(node)}</tr>;
    case 'tableHeader':
    case 'tableCell': {
      const Cell = node.type === 'tableHeader' ? 'th' : 'td';
      return (
        <Cell colSpan={number(node.attrs?.colspan)} rowSpan={number(node.attrs?.rowspan)}>
          {renderChildren(node)}
        </Cell>
      );
    }
    default:
      return null;
  }
}

export function RichContent({ content }: { content: RichDoc }) {
  return (
    <div className="rich-content" dir={contentDirection(content)}>
      {renderChildren(content)}
    </div>
  );
}
