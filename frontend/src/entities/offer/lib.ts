/** Today in Tunisia as "YYYY-MM-DD", the form the last day to apply is stored in. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis' });

export const isClosed = (offer: { applyBy?: string | null }) => Boolean(offer.applyBy && offer.applyBy < today());
