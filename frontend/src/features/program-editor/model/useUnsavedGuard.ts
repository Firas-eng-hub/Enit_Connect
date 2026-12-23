import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router-dom';
import { useConfirm } from '@/shared/ui/ConfirmProvider';

/** Navigation state for leaving on purpose, after the open topic was deleted. */
export const DISCARD = { state: { discard: true } };

/** Asks before unsaved writing is lost, inside the app and when the tab closes. */
export function useUnsavedGuard(dirty: boolean) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !nextLocation.state?.discard &&
      (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search)
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({
      title: t('programEditor.leave.title'),
      description: t('programEditor.leave.body'),
      confirmLabel: t('programEditor.leave.confirm'),
      cancelLabel: t('programEditor.leave.keep'),
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm, t]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
