import httpClient from '@/shared/api/httpClient';
import type { AdminResource, Audience, NewResource, Resource, StudentDocument, StudentLibrary } from './types';

const MINE = '/api/student/documents';
const ADMIN = '/api/admin/documents';
const data = <T>(request: Promise<{ data: T }>) => request.then((response) => response.data);

const toForm = (fields: Record<string, string | File>) => {
  const form = new FormData();
  // The file goes last, so the server has read the other fields when it arrives.
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  return form;
};
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const documentApi = {
  // Student
  listMine: () => data(httpClient.get<StudentLibrary>(MINE)),
  upload: (file: File) =>
    data(httpClient.post<StudentDocument>(MINE, toForm({ title: file.name, file }), multipart)),
  replace: (id: string, file: File) =>
    data(httpClient.post<StudentDocument>(`${MINE}/${id}/file`, toForm({ file }), multipart)),
  rename: (id: string, title: string) => data(httpClient.patch<StudentDocument>(`${MINE}/${id}`, { title })),
  remove: (id: string) => data(httpClient.delete<void>(`${MINE}/${id}`)),

  // Student or company
  listResources: (role: 'student' | 'company') => data(httpClient.get<Resource[]>(`/api/${role}/resources`)),

  // Admin
  listAll: () => data(httpClient.get<AdminResource[]>(ADMIN)),
  publish: ({ file, ...fields }: NewResource) =>
    data(httpClient.post<AdminResource>(ADMIN, toForm({ ...fields, file }), multipart)),
  setAudience: (id: string, accessLevel: Audience) =>
    data(httpClient.patch<AdminResource>(`${ADMIN}/${id}`, { accessLevel })),
  unpublish: (id: string) => data(httpClient.delete<void>(`${ADMIN}/${id}`)),
};
