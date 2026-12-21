import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '@/shared/lib/utils';

type Tag = 'span' | 'p' | 'blockquote';

/**
 * Text written by people. It may run the other way than the interface (an English title on an
 * Arabic page): its own direction decides punctuation and where it is cut, the page decides the side.
 */
export function UserText({ as: Element = 'span', className, ...props }: { as?: Tag } & ComponentPropsWithoutRef<'span'>) {
  return <Element dir="auto" className={cn('ltr:text-left rtl:text-right', className)} {...props} />;
}
