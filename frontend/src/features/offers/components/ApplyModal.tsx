import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Offer } from '@/entities/offer/types';
import { apiErrorCode, useApply } from '@/entities/application';
import { Dialog } from '@/shared/ui/Dialog';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Textarea } from '@/shared/ui/Textarea';

const MAX_LENGTH = 10000;

interface ApplyModalProps {
  offer: Offer | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ApplyModal({ offer, isOpen, onClose }: ApplyModalProps) {
  const { t } = useTranslation();
  const [coverLetter, setCoverLetter] = useState('');
  const apply = useApply();

  const handleClose = () => {
    setCoverLetter('');
    apply.reset();
    onClose();
  };

  if (!offer) return null;
  const sent = apply.data;

  return (
    <Dialog
      open={isOpen}
      onClose={handleClose}
      title={sent ? t('home.applicationSent') : t('home.applyTo', { title: offer.title })}
      description={sent ? undefined : t('home.coverLetterSubtitle')}
      size="xl"
    >
      {sent ? (
        <div className="pb-6">
          <p className="text-body">{t('home.applicationSentDesc')}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={handleClose}>{t('common.close')}</Button>
            <Link
              to={`/user/applications?a=${sent.applicationId}`}
              className="inline-flex h-9 items-center rounded-md border border-ink bg-ink px-4 text-sm font-medium text-white hover:bg-primary-800"
            >
              {t('applications.apply.track')}
            </Link>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4 pb-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (coverLetter.trim()) apply.mutate({ offerId: offer._id, body: coverLetter.trim() });
          }}
        >
          {apply.isError && (
            <Alert variant="danger">
              {apiErrorCode(apply.error) === 'duplicate' ? t('applications.apply.duplicate') : t('offers.applyFailed')}
            </Alert>
          )}
          <Textarea
            id="apply-cover-letter"
            label={t('offers.coverLetter')}
            value={coverLetter}
            maxLength={MAX_LENGTH}
            onChange={(event) => setCoverLetter(event.target.value)}
            placeholder={t('home.coverLetterPlaceholder')}
            rows={8}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={handleClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={apply.isPending} disabled={!coverLetter.trim()}>
              {t('home.submitApplication')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
