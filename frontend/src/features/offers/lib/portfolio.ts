/**
 * The web address someone typed, completed with https:// when they left it out.
 * Empty input gives ''; anything that isn't a web address gives null.
 */
export const parsePortfolioUrl = (input: string): string | null => {
  const text = input.trim();
  if (!text) return '';
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(candidate);
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:';
    return isWeb && /\.[^.]+$/.test(url.hostname) && !/\s/.test(text) ? url.href : null;
  } catch {
    return null;
  }
};
