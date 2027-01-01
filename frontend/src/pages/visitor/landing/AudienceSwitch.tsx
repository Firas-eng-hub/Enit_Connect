import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import type { Audience } from './audience';

const OPTIONS: Audience[] = ['student', 'company'];

/** Two way switch; the yellow thumb slides under the selected option. */
export function AudienceSwitch({ value, onChange }: { value: Audience; onChange: (next: Audience) => void }) {
  const { t, i18n } = useTranslation();
  const offset = (i18n.dir() === 'rtl' ? -100 : 100) * OPTIONS.indexOf(value);

  return (
    <div role="group" aria-label={t('landing.audience.label')} className="lp-switch">
      <span aria-hidden="true" className="lp-switch-thumb" style={{ transform: `translateX(${offset}%)` }} />
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn('lp-switch-option', value === option && 'is-active')}
        >
          {t(`landing.audience.${option}`)}
        </button>
      ))}
    </div>
  );
}
