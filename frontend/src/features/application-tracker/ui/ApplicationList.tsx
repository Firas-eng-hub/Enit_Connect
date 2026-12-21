import { useTranslation } from 'react-i18next';
import { isClosed, needsStudent, upcomingInterview, type StudentApplication } from '@/entities/application';
import { daysBetween, formatRelativeDay, formatTime, formatWeekday } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { companyName, groupApplications } from '../model/summary';
import { CompanyMark } from './CompanyMark';
import { UserText } from '@/shared/ui/UserText';

interface ApplicationListProps {
  applications: StudentApplication[];
  now: number;
  activeId: string | null;
  onSelect: (id: string) => void;
}

function useRowNote(now: number) {
  const { t } = useTranslation();
  return (application: StudentApplication) => {
    if (needsStudent(application)) return t('applications.row.pickTime');
    const slot = upcomingInterview(application, now)?.chosenSlot;
    if (slot) return `${formatWeekday(slot)}, ${formatTime(slot)}`;
    const last = application.events.at(-1)?.at ?? application.updatedAt;
    const quiet = daysBetween(last, now);
    return isClosed(application.status) || application.status === 'accepted' || quiet < 7
      ? formatRelativeDay(last, now)
      : t('applications.row.quiet', { count: quiet });
  };
}

export function ApplicationList({ applications, now, activeId, onSelect }: ApplicationListProps) {
  const { t } = useTranslation();
  const note = useRowNote(now);

  return (
    <div className="space-y-6">
      {groupApplications(applications).map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`}>
          <h2 id={`group-${group.key}`} className="mb-2 flex items-baseline gap-2 text-base md:text-base">
            {t(`applications.groups.${group.key}`)}
            <span className="text-sm font-normal tabular-nums text-muted-foreground">{group.applications.length}</span>
          </h2>
          <ul className="overflow-hidden rounded-lg border border-line bg-surface">
            {group.applications.map((application) => {
              const name = companyName(application, t('applications.theCompany'));
              const active = application.id === activeId;
              const closed = isClosed(application.status);
              return (
                <li key={application.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onSelect(application.id)}
                    aria-current={active || undefined}
                    className={cn(
                      'relative flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-canvas focus-visible:z-10',
                      active && 'bg-canvas'
                    )}
                  >
                    {active && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-gold" />}
                    <CompanyMark name={name} logo={application.company?.logo} className={closed ? 'opacity-60' : undefined} />
                    <span className="min-w-0 flex-1">
                      <UserText className={cn('block truncate font-medium', closed ? 'text-body' : 'text-ink')}>
                        {application.offer.title}
                      </UserText>
                      <UserText className="block truncate text-sm text-muted-foreground">{name}</UserText>
                    </span>
                    <span className="shrink-0 text-end text-sm">
                      <span className={cn('block', closed ? 'text-muted-foreground' : 'font-medium text-ink')}>
                        {t(`applications.stages.${application.status}`)}
                      </span>
                      <span className={cn('block', group.key === 'yourTurn' ? 'font-medium text-gold-700' : 'text-muted-foreground')}>
                        {note(application)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
