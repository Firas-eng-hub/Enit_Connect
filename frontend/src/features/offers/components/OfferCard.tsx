import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import type { StudentApplication } from '@/entities/application';
import { isClosed } from '@/entities/offer/lib';
import type { Offer } from '@/entities/offer/types';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { cn, formatDate } from '@/shared/lib/utils';
import { useOfferTypeLabel } from '../lib/useOfferTypeLabel';

interface OfferCardProps {
  offer: Offer;
  companyName?: string;
  companyLogo?: string;
  companySector?: string;
  onApply?: () => void;
  showApplyButton?: boolean;
  /** The offer a notification or a search result led to. */
  highlighted?: boolean;
  /** Set when the student already applied: the card links to it instead of offering to apply. */
  application?: StudentApplication;
}

export function OfferCard({
  offer,
  companyName,
  companyLogo,
  companySector,
  onApply,
  showApplyButton = true,
  application,
  highlighted = false,
}: OfferCardProps) {
  const { t } = useTranslation();
  const typeLabel = useOfferTypeLabel();
  const closed = isClosed(offer);

  return (
    <article
      id={`offer-${offer._id}`}
      className={cn('flex scroll-mt-24 flex-col rounded-lg border bg-surface p-5', highlighted ? 'border-gold ring-1 ring-gold' : 'border-line')}
    >
      <div className="flex items-center gap-3">
        {companyLogo ? (
          <img
            src={companyLogo}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-10 w-10 rounded-md border border-line object-contain"
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-canvas" aria-hidden="true">
            <Building2 className="h-5 w-5 text-neutral-400" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{companyName || t('home.unknownCompany')}</p>
          {companySector && <p className="truncate text-sm text-muted-foreground">{companySector}</p>}
        </div>
        <Badge variant="primary" size="sm">{typeLabel(offer.type)}</Badge>
      </div>

      <h3 className="mt-4 text-base">{offer.title}</h3>
      <p className="mt-1.5 text-sm text-body line-clamp-3">{offer.content}</p>

      {(offer.start || offer.end) && (
        <p className="mt-3 text-sm text-muted-foreground">
          {offer.start && <time dateTime={offer.start}>{formatDate(offer.start)}</time>}
          {offer.start && offer.end && ' – '}
          {offer.end && <time dateTime={offer.end}>{formatDate(offer.end)}</time>}
        </p>
      )}

      {offer.applyBy && (
        <p className={cn('mt-1 text-sm', closed ? 'text-muted-foreground' : 'font-medium text-ink')}>
          {closed ? t('offers.closed') : t('offers.applyBefore', { date: formatDate(offer.applyBy) })}
        </p>
      )}

      {showApplyButton && onApply && (!closed || application) && (
        <div className="mt-auto pt-5">
          {application ? (
            <Link
              to={`/user/applications?a=${application.id}`}
              className="flex h-9 w-full items-center justify-center rounded-md bg-canvas px-4 text-sm font-medium text-ink hover:bg-neutral-100"
            >
              {t('applications.apply.seeStatus', { status: t(`applications.stages.${application.status}`) })}
            </Link>
          ) : (
            <Button variant="secondary" onClick={onApply} className="w-full">
              {t('home.applyNow')}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
