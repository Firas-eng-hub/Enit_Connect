import type { ApplicationStatus } from './types';

/** Chart colours per status: the stages run from amber over blues to green, endings stand apart. */
const STATUS_COLORS: Record<ApplicationStatus, string> = {
  pending: '#BF7716',
  reviewing: '#8DA5C2',
  shortlisted: '#3E6189',
  interview: '#14304D',
  accepted: '#1E7B4F',
  rejected: '#B42318',
  withdrawn: '#8D97A5',
};

export const statusColor = (status: string) => STATUS_COLORS[status as ApplicationStatus] ?? '#8D97A5';
