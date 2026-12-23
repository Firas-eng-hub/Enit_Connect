import httpClient from '@/shared/api/httpClient';
import type { DraftPage, DraftProgram, PageInput, Program, ProgramInfo, ProgramInput, PublishedPage } from './types';

const BASE = '/api/programs';
const MANAGE = `${BASE}/manage`;
const data = <T>(request: Promise<{ data: T }>) => request.then((response) => response.data);

export const programApi = {
  // Every student: published guides
  list: () => data(httpClient.get<Program[]>(BASE)),
  getPage: (id: string) => data(httpClient.get<PublishedPage>(`${BASE}/pages/${id}`)),

  // The programs editor
  listDrafts: () => data(httpClient.get<DraftProgram[]>(MANAGE)),
  createProgram: (input: ProgramInput) => data(httpClient.post<DraftProgram>(`${MANAGE}/programs`, input)),
  updateProgram: (id: string, input: Partial<ProgramInput>) =>
    data(httpClient.patch<ProgramInfo>(`${MANAGE}/programs/${id}`, input)),
  deleteProgram: (id: string) => data(httpClient.delete(`${MANAGE}/programs/${id}`)),
  orderPrograms: (ids: string[]) => data(httpClient.put(`${MANAGE}/programs/order`, { ids })),

  createPage: (programId: string, title: string) =>
    data(httpClient.post<DraftPage>(`${MANAGE}/programs/${programId}/pages`, { title })),
  orderPages: (programId: string, ids: string[]) =>
    data(httpClient.put(`${MANAGE}/programs/${programId}/pages/order`, { ids })),
  getDraft: (id: string) => data(httpClient.get<DraftPage>(`${MANAGE}/pages/${id}`)),
  // The content travels as one JSON string: the API trims every string of a request body, and
  // inside the document those spaces separate words.
  savePage: (id: string, { title, content, publish = false }: PageInput) =>
    data(httpClient.put<DraftPage>(`${MANAGE}/pages/${id}`, { title, content: JSON.stringify(content), publish })),
  unpublishPage: (id: string) => data(httpClient.post<DraftPage>(`${MANAGE}/pages/${id}/unpublish`)),
  deletePage: (id: string) => data(httpClient.delete(`${MANAGE}/pages/${id}`)),

  uploadFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return data(
      httpClient.post<{ url: string; size: number }>(`${MANAGE}/files`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    );
  },
};
