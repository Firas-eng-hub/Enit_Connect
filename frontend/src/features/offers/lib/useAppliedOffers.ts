import { useMemo } from 'react';
import { useMyApplications, type StudentApplication } from '@/entities/application';

/** The student's live application per offer id, so offers can say "applied" instead of "apply". */
export function useAppliedOffers(): Map<string, StudentApplication> {
  const { data } = useMyApplications();
  return useMemo(
    () => new Map((data ?? []).filter((entry) => entry.status !== 'withdrawn').map((entry) => [entry.offer.id, entry])),
    [data]
  );
}
