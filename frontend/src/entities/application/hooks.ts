import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applicationApi } from './api';
import type { CompanyApplication, OfferPipeline, StudentApplication } from './types';

const MINE = ['applications'] as const;
const pipelineKey = (offerId: string) => ['applications', 'offer', offerId] as const;

/** The signed-in student's applications, newest first. */
export function useMyApplications(enabled = true) {
  return useQuery({ queryKey: MINE, queryFn: applicationApi.listMine, enabled, staleTime: 30_000, refetchOnWindowFocus: true });
}

/** A change to one of my applications. The answer replaces it in the list, no second request. */
export function useMyApplicationChange<Input>(change: (input: Input) => Promise<StudentApplication>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (updated) => {
      queryClient.setQueryData<StudentApplication[]>(MINE, (list) =>
        list?.map((entry) => (entry.id === updated.id ? updated : entry))
      );
    },
    // Someone else may have changed it first: show the latest state next to the error.
    onError: () => queryClient.invalidateQueries({ queryKey: MINE, exact: true }),
  });
}

export function useApply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ offerId, body }: { offerId: string; body: string }) => applicationApi.apply(offerId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: MINE, exact: true }),
  });
}

/** Applications for one of the signed-in company's offers. */
export function useOfferPipeline(offerId: string | undefined) {
  return useQuery({
    queryKey: pipelineKey(offerId ?? ''),
    queryFn: () => applicationApi.listForOffer(offerId!),
    enabled: !!offerId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function usePipelineChange<Input>(
  offerId: string,
  change: (input: Input) => Promise<CompanyApplication>
) {
  const queryClient = useQueryClient();
  const key = pipelineKey(offerId);
  return useMutation({
    mutationFn: change,
    onSuccess: (updated) => {
      queryClient.setQueryData<OfferPipeline>(key, (pipeline) =>
        pipeline && {
          ...pipeline,
          applications: pipeline.applications.map((entry) => (entry.id === updated.id ? updated : entry)),
        }
      );
    },
    onError: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
