const SAFE_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

/** Turns what people type ("www.daad.de", "info@daad.de") into a full address, or null if it isn't one. */
export function normalizeLink(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`;
  const address = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(address);
    if (!SAFE_PROTOCOLS.includes(url.protocol)) return null;
    if (url.protocol.startsWith('http') && !url.hostname.includes('.')) return null;
    return address;
  } catch {
    return null;
  }
}
