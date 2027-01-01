import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { documentApi } from './api';
import type { Audience, StudentLibrary } from './types';

const MINE = ['documents', 'mine'] as const;
const ADMIN = ['documents', 'admin'] as const;

/** The signed-in student's files, with the space used and the limits. */
export function useMyDocuments(enabled = true) {
  return useQuery({ queryKey: MINE, queryFn: documentApi.listMine, enabled, staleTime: 30_000 });
}

function useMyDocumentsChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey: MINE }),
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => documentApi.upload(file),
    // Listed at once, so a form can select the new file without waiting for the reload.
    onSuccess: (added) =>
      queryClient.setQueryData<StudentLibrary>(
        MINE,
        (library) => library && { ...library, items: [added, ...library.items.filter((item) => item.id !== added.id)] }
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: MINE }),
  });
}

export const useReplaceDocument = () =>
  useMyDocumentsChange(({ id, file }: { id: string; file: File }) => documentApi.replace(id, file));

export const useRenameDocument = () =>
  useMyDocumentsChange(({ id, title }: { id: string; title: string }) => documentApi.rename(id, title));

export const useDeleteDocument = () => useMyDocumentsChange((id: string) => documentApi.remove(id));

/** Files admins published for this role. */
export function useResources(role: 'student' | 'company') {
  return useQuery({ queryKey: ['documents', 'resources', role], queryFn: () => documentApi.listResources(role) });
}

export function useAdminResources() {
  return useQuery({ queryKey: ADMIN, queryFn: documentApi.listAll });
}

function useAdminChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADMIN }),
  });
}

export const usePublishResource = () => useAdminChange(documentApi.publish);
export const useUnpublishResource = () => useAdminChange(documentApi.unpublish);
export const useSetAudience = () =>
  useAdminChange(({ id, audience }: { id: string; audience: Audience }) => documentApi.setAudience(id, audience));
