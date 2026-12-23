export const programPath = (programId: string, pageId?: string) =>
  ['/user/programs', programId, pageId].filter(Boolean).join('/');

export const fileExtension = (url: string) => url.split('.').pop()?.toLowerCase() ?? '';
