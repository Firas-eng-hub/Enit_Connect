import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { AttachmentCard } from '@/features/programs';

export function AttachmentView({ node }: NodeViewProps) {
  const { url, name, size } = node.attrs;
  return (
    <NodeViewWrapper data-attachment="">
      <AttachmentCard url={url ?? ''} name={name ?? ''} size={size ?? undefined} />
    </NodeViewWrapper>
  );
}
