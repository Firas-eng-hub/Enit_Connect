import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { programApi } from './api';
import type { DraftPage, DraftPageSummary, DraftProgram, PageInput, ProgramInput } from './types';

const ROOT = 'programs';
const PUBLISHED = [ROOT, 'published'] as const;
const DRAFTS = [ROOT, 'drafts'] as const;
const draftKey = (id: string) => [ROOT, 'draft', id] as const;

// ---- Students ----

export const usePrograms = () => useQuery({ queryKey: PUBLISHED, queryFn: programApi.list, staleTime: 60_000 });

export const useProgramPage = (id: string) =>
  useQuery({ queryKey: [...PUBLISHED, 'page', id], queryFn: () => programApi.getPage(id), staleTime: 60_000 });

// ---- Editor ----

export const useDraftPrograms = () => useQuery({ queryKey: DRAFTS, queryFn: programApi.listDrafts });

export const useDraftPage = (id: string) =>
  useQuery({
    queryKey: draftKey(id),
    queryFn: () => programApi.getDraft(id),
    // The open editor owns the text: a background refetch must never replace what is being written.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

const refreshLists = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: DRAFTS }),
    queryClient.invalidateQueries({ queryKey: PUBLISHED }),
  ]);

/** Any change to the list of programs and topics; the list is read again afterwards. */
function useListChange<Input, Output>(change: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => refreshLists(queryClient) });
}

export const useCreateProgram = () => useListChange((input: ProgramInput) => programApi.createProgram(input));
export const useUpdateProgram = () =>
  useListChange(({ id, ...input }: Partial<ProgramInput> & { id: string }) => programApi.updateProgram(id, input));
export const useDeleteProgram = () => useListChange((id: string) => programApi.deleteProgram(id));
export const useCreatePage = () =>
  useListChange(({ programId, title }: { programId: string; title: string }) => programApi.createPage(programId, title));
export const useDeletePage = () => useListChange((id: string) => programApi.deletePage(id));

/** Reorders on screen at once; the list read afterwards puts the saved order back if saving failed. */
export function useReorder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, ids }: { programId?: string; ids: string[] }) =>
      programId ? programApi.orderPages(programId, ids) : programApi.orderPrograms(ids),
    onMutate: ({ programId, ids }) => {
      const sort = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      queryClient.setQueryData<DraftProgram[]>(DRAFTS, (programs) => {
        if (!programs) return programs;
        if (!programId) return sort(programs);
        return programs.map((program) => (program.id === programId ? { ...program, pages: sort(program.pages) } : program));
      });
    },
    onSettled: () => refreshLists(queryClient),
  });
}

function usePageChange<Input>(id: string, change: (input: Input) => Promise<DraftPage>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (page) => {
      queryClient.setQueryData(draftKey(id), page);
      const { title, status, updatedAt, publishedAt } = page;
      const summary: DraftPageSummary = { id, title, status, updatedAt, publishedAt };
      queryClient.setQueryData<DraftProgram[]>(DRAFTS, (programs) =>
        programs?.map((program) => ({ ...program, pages: program.pages.map((entry) => (entry.id === id ? summary : entry)) }))
      );
      queryClient.invalidateQueries({ queryKey: PUBLISHED });
    },
  });
}

export const useSavePage = (id: string) => usePageChange(id, (input: PageInput) => programApi.savePage(id, input));
export const useUnpublishPage = (id: string) => usePageChange<void>(id, () => programApi.unpublishPage(id));
