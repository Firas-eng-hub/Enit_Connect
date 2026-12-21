import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import { RAIL, type RailStage } from '../model';

interface StageRailProps {
  counts: Record<RailStage, number>;
  total: number;
  value: RailStage | null;
  onChange: (stage: RailStage | null) => void;
}

/** The applicants' route from left to right, with how many stand at each station. Filters the list. */
export function StageRail({ counts, total, value, onChange }: StageRailProps) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('pipeline.filter')} className="overflow-x-auto rounded-lg border border-line bg-surface">
      <div className="flex min-w-[44rem]">
        {([null, ...RAIL] as const).map((stage) => {
          const count = stage ? counts[stage] : total;
          const selected = value === stage;
          return (
            <button
              key={stage ?? 'all'}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(stage)}
              className={cn(
                'relative flex-1 px-4 pb-3 pt-3.5 text-start hover:bg-canvas focus-visible:z-10',
                (stage === null || stage === 'closed') && 'flex-none w-28',
                stage === 'pending' && 'border-s border-line',
                stage === 'closed' && 'border-s border-line',
                selected && 'bg-canvas'
              )}
            >
              <span className={cn('block text-2xl font-semibold tabular-nums', count ? 'text-ink' : 'text-neutral-400')}>{count}</span>
              <span className={cn('mt-0.5 block text-sm', selected ? 'font-medium text-ink' : 'text-body')}>
                {stage ? t(`pipeline.stages.${stage}`) : t('pipeline.everyone')}
              </span>
              <span aria-hidden="true" className={cn('absolute inset-x-0 bottom-0 h-[3px]', selected && 'bg-gold')} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
