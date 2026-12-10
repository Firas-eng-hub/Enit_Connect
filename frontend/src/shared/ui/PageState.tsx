import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from './Alert';
import { SkeletonList } from './Skeleton';

export interface ErrorStateProps {
  /** Message to show; defaults to a generic "failed to load" text. */
  message?: string | null;
  /** When set, a "Try again" action is rendered. */
  onRetry?: () => void;
  className?: string;
}

/** Inline error block with an optional retry action, used for failed page/section loads. */
export function ErrorState({ message, onRetry, className }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <Alert
      variant="danger"
      className={className}
      action={onRetry ? { label: t('common.retry'), onClick: onRetry } : undefined}
    >
      {message || t('common.loadFailed')}
    </Alert>
  );
}

export interface PageStateProps {
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Render `empty` instead of children when true (only checked after loading and error). */
  isEmpty?: boolean;
  skeleton?: ReactNode;
  empty?: ReactNode;
  children: ReactNode;
}

/** Picks one of loading → error → empty → content so every data page behaves the same way. */
export function PageState({ loading, error, onRetry, isEmpty, skeleton, empty, children }: PageStateProps) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite">
        <span className="sr-only">{t('common.loading')}</span>
        {skeleton ?? <SkeletonList />}
      </div>
    );
  }
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (isEmpty && empty) return <>{empty}</>;
  return <>{children}</>;
}
