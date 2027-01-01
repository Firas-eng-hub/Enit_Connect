import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { StudentApplication } from '@/entities/application';
import { DAY_MS, formatLongDay, formatTime } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { historyDays } from '../model/board';
import { companyName, pickHeadline } from '../model/summary';
import { BoardChart } from './BoardChart';

const GOLD_BUTTON =
  'inline-flex h-10 items-center justify-center rounded-md bg-gold px-4 text-sm font-semibold text-primary-950 hover:bg-gold-400';

interface TrackerBoardProps {
  applications: StudentApplication[];
  now: number;
  activeId: string | null;
  onSelect: (id: string) => void;
}

/** One application that visits every station, to show what the board will look like. */
function exampleApplication(now: number): StudentApplication {
  const at = (days: number) => new Date(now - days * DAY_MS).toISOString();
  const event = (status: 'pending' | 'reviewing' | 'shortlisted' | 'interview' | 'accepted', days: number) => ({
    type: 'status' as const, status, actor: 'company' as const, message: null, slot: null, at: at(days),
  });
  return {
    id: 'example', status: 'accepted', body: null,
    cv: null,
    portfolioUrl: null, appliedAt: at(30), updatedAt: at(3), interviews: [], mentorsAtCompany: 0,
    events: [event('pending', 30), event('reviewing', 24), event('shortlisted', 17), event('interview', 10), event('accepted', 3)],
    offer: { id: '', title: '', type: 'PFE', start: null, end: null },
    company: null,
  };
}

export function TrackerBoard({ applications, now, activeId, onSelect }: TrackerBoardProps) {
  const { t } = useTranslation();
  const span = historyDays(applications, now);
  const [days, setDays] = useState<number | null>(span > 120 ? 90 : null);
  const headline = useMemo(() => pickHeadline(applications, now), [applications, now]);
  const example = useMemo(() => [exampleApplication(now)], [now]);
  const isEmpty = headline.kind === 'empty';

  const company = 'application' in headline ? companyName(headline.application, t('applications.theCompany')) : '';
  const sentence = {
    chooseTime: () => t('applications.headline.chooseTime', { company }),
    interview: () =>
      headline.kind === 'interview'
        ? t('applications.headline.interview', { company, day: formatLongDay(headline.slot), time: formatTime(headline.slot) })
        : '',
    offer: () => t('applications.headline.offer', { company }),
    shortlisted: () => t('applications.headline.shortlisted', { company }),
    waiting: () => t('applications.headline.waiting', { count: headline.kind === 'waiting' ? headline.count : 0 }),
    allClosed: () => t('applications.headline.allClosed'),
    empty: () => t('applications.headline.empty'),
  }[headline.kind]();

  const ranges = [
    { value: 30, label: t('applications.board.month') },
    { value: 90, label: t('applications.board.quarter') },
    { value: null, label: t('applications.board.all') },
  ];

  return (
    <section className="trk-board overflow-hidden rounded-lg" aria-labelledby="tracker-headline">
      <div className="flex flex-col gap-4 px-4 pb-5 pt-5 sm:px-5 sm:pt-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-2xl">
          <h2 id="tracker-headline" className="text-2xl font-semibold leading-snug text-white md:text-3xl">
            {sentence}
          </h2>
          {isEmpty && <p className="mt-2 max-w-prose text-[#B7C7DA]">{t('applications.headline.emptyBody')}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {'application' in headline && (
            <button type="button" className={GOLD_BUTTON} onClick={() => onSelect(headline.application.id)}>
              {t(headline.kind === 'chooseTime' ? 'applications.headline.chooseTimeAction' : 'applications.headline.open')}
            </button>
          )}
          {(isEmpty || headline.kind === 'allClosed') && (
            <Link to="/user/offers" className={GOLD_BUTTON}>{t('applications.browseOffers')}</Link>
          )}
        </div>
      </div>

      <BoardChart
        key={String(days)}
        applications={isEmpty ? example : applications}
        now={now}
        days={isEmpty ? null : days}
        activeId={activeId}
        onSelect={onSelect}
        example={isEmpty}
      />

      {!isEmpty && span > 45 && (
        <div role="group" aria-label={t('applications.board.range')} className="flex justify-end gap-1 px-4 pb-3 sm:px-5">
          {ranges.map((range) => (
            <button
              key={String(range.value)}
              type="button"
              aria-pressed={days === range.value}
              onClick={() => setDays(range.value)}
              className={cn(
                'h-8 rounded px-2.5 text-sm',
                days === range.value ? 'bg-white/10 font-medium text-white' : 'text-[#9FB4CA] hover:text-white'
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
