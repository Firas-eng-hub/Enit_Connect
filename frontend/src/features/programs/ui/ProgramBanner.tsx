import type { ProgramInfo } from '@/entities/program';
import { resolvePictureSrc } from '@/shared/lib/media';
import { cn } from '@/shared/lib/utils';

interface ProgramBannerProps {
  program: Pick<ProgramInfo, 'color' | 'cover'>;
  /** A lower picture, for the top of a page. */
  slim?: boolean;
  className?: string;
}

/** The program's colour, with its cover picture when there is one. */
export function ProgramBanner({ program, slim, className }: ProgramBannerProps) {
  const cover = resolvePictureSrc(program.cover);
  return (
    <div className={className} aria-hidden="true">
      <div className="h-1.5" style={{ backgroundColor: program.color }} />
      {cover && <img src={cover} alt="" className={cn('aspect-[3/1] w-full object-cover', slim && 'max-h-44')} />}
    </div>
  );
}
