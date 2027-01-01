import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Offer } from '@/entities/offer/types';
import { apiErrorCode, useApply, useMyApplications } from '@/entities/application';
import { canBeCv, looksLikeCv, useMyDocuments } from '@/entities/document';
import { Dialog } from '@/shared/ui/Dialog';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Textarea } from '@/shared/ui/Textarea';
import { parsePortfolioUrl } from '../lib/portfolio';
import { CvPicker } from './CvPicker';

const MAX_LENGTH = 10000;
const KNOWN_ERRORS = ['duplicate', 'closed', 'cv_missing', 'cv_format', 'cv_blocked'];

interface ApplyModalProps {
  offer: Offer | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ApplyModal({ offer, isOpen, onClose }: ApplyModalProps) {
  const { t } = useTranslation();
  const [coverLetter, setCoverLetter] = useState('');
  // null until the student changes them: the form then suggests their CV and their last portfolio.
  const [chosenCv, setChosenCv] = useState<string | null>(null);
  const [typedPortfolio, setTypedPortfolio] = useState<string | null>(null);
  const [portfolioError, setPortfolioError] = useState(false);
  const apply = useApply();
  const { data: library } = useMyDocuments(isOpen);
  const { data: applications } = useMyApplications(isOpen);

  const suggestedCv = library?.items.find((entry) => canBeCv(entry) && !entry.quarantined && looksLikeCv(entry))?.id;
  const cvId = chosenCv ?? suggestedCv ?? '';
  const portfolio = typedPortfolio ?? applications?.find((entry) => entry.portfolioUrl)?.portfolioUrl ?? '';

  const handleClose = () => {
    setCoverLetter('');
    setChosenCv(null);
    setTypedPortfolio(null);
    setPortfolioError(false);
    apply.reset();
    onClose();
  };

  if (!offer) return null;
  const sent = apply.data;
  const errorCode = apiErrorCode(apply.error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const portfolioUrl = parsePortfolioUrl(portfolio);
    setPortfolioError(portfolioUrl === null);
    if (!coverLetter.trim() || portfolioUrl === null) return;
    apply.mutate({
      offerId: offer._id,
      body: coverLetter.trim(),
      cvId: cvId || undefined,
      portfolioUrl: portfolioUrl || undefined,
    });
  };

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
          noValidate
          onSubmit={handleSubmit}
        >
          {apply.isError && (
            <Alert variant="danger">
              {errorCode && KNOWN_ERRORS.includes(errorCode) ? t(`applications.apply.${errorCode}`) : t('offers.applyFailed')}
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
          {library && <CvPicker library={library} value={cvId} onChange={setChosenCv} />}
          <Input
            id="apply-portfolio"
            type="url"
            dir="ltr"
            label={t('applications.apply.portfolio')}
            value={portfolio}
            maxLength={500}
            placeholder="https://"
            onChange={(event) => {
              setTypedPortfolio(event.target.value);
              setPortfolioError(false);
            }}
            error={portfolioError ? t('applications.apply.portfolioInvalid') : undefined}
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
