/** Colours offered in the toolbar. Text colours stay readable on white; highlights stay readable under dark text. */
export const TEXT_COLORS = [
  { name: 'navy', value: '#14304D' },
  { name: 'blue', value: '#1D5FBF' },
  { name: 'green', value: '#1E7B4F' },
  { name: 'gold', value: '#876421' },
  { name: 'orange', value: '#B54708' },
  { name: 'red', value: '#B42318' },
  { name: 'pink', value: '#B3246B' },
  { name: 'purple', value: '#6D3FC0' },
] as const;

export const HIGHLIGHT_COLORS = [
  { name: 'yellow', value: '#FFF1A8' },
  { name: 'orange', value: '#FFDDB5' },
  { name: 'red', value: '#FBD3CF' },
  { name: 'pink', value: '#FBD5E5' },
  { name: 'purple', value: '#E5DAF9' },
  { name: 'blue', value: '#D3E4FB' },
  { name: 'green', value: '#CDEFD9' },
  { name: 'grey', value: '#E1E6EB' },
] as const;

export type ColorName = (typeof TEXT_COLORS)[number]['name'] | (typeof HIGHLIGHT_COLORS)[number]['name'];
export type Swatch = { name: ColorName; value: string };
