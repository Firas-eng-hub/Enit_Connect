export type Audience = 'student' | 'company';

export const REGISTER_LINK: Record<Audience, string> = {
  student: '/register',
  company: '/register?type=company',
};
