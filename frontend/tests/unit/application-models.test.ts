import { describe, expect, it } from 'vitest';
import { groupApplications, pickHeadline } from '@/features/application-tracker/model/summary';
import { countByStage, needsCompany, nextStep, slotFrom, sortForCompany } from '@/features/application-pipeline/model';
import { needsNewTimes, needsStudent, upcomingInterview } from '@/entities/application';
import { accountTypeForPromotion } from '@/entities/student/accountType';
import { NOW, application, companyApplication, daysFromNow, event, interview } from './fixtures/applications';

const at = (status: Parameters<typeof event>[1], days = -1, more: Parameters<typeof application>[0] = {}) =>
  application({ id: `${status}${days}`, events: [event('applied', 'pending', -40), event('status', status, days)], ...more });

describe('pickHeadline', () => {
  const choose = at('interview', -1, { interviews: [interview()] });
  const agreed = at('interview', -2, {
    interviews: [interview({ status: 'confirmed', chosenSlot: daysFromNow(2) })],
  });

  it('starts with what the student has to answer', () => {
    expect(pickHeadline([at('accepted'), agreed, choose], NOW)).toMatchObject({ kind: 'chooseTime', application: choose });
  });
  it('then the next interview, a recent offer, a recent shortlist', () => {
    expect(pickHeadline([at('accepted'), agreed], NOW)).toMatchObject({ kind: 'interview', slot: daysFromNow(2) });
    expect(pickHeadline([at('shortlisted'), at('accepted')], NOW).kind).toBe('offer');
    expect(pickHeadline([at('pending'), at('shortlisted')], NOW).kind).toBe('shortlisted');
  });
  it('counts what is waiting once news is old', () => {
    expect(pickHeadline([at('shortlisted', -20), at('reviewing', -20), at('accepted', -30)], NOW)).toEqual({ kind: 'waiting', count: 2 });
  });
  it('covers closed and empty lists', () => {
    expect(pickHeadline([at('rejected')], NOW).kind).toBe('allClosed');
    expect(pickHeadline([], NOW).kind).toBe('empty');
  });
});

describe('groupApplications', () => {
  it('splits into your turn, in progress and closed, and drops empty groups', () => {
    const groups = groupApplications([at('rejected'), at('reviewing', -5), at('pending', -2), at('interview', -1, { interviews: [interview()] })]);
    expect(groups.map((group) => [group.key, group.applications.length])).toEqual([['yourTurn', 1], ['inProgress', 2], ['closed', 1]]);
    expect(groups[1].applications[0].status).toBe('pending');
    expect(groupApplications([at('pending')]).map((group) => group.key)).toEqual(['inProgress']);
  });
});

describe('interview state', () => {
  it('asks the student only while times are open', () => {
    expect(needsStudent(at('interview', -1, { interviews: [interview()] }))).toBe(true);
    expect(needsStudent(at('rejected', -1, { interviews: [interview()] }))).toBe(false);
  });
  it('asks the company after the student declined', () => {
    expect(needsNewTimes(at('interview', -1, { interviews: [interview({ status: 'declined' })] }))).toBe(true);
    expect(needsNewTimes(at('interview', -1, { interviews: [interview({ status: 'declined' }), interview()] }))).toBe(false);
  });
  it('is upcoming until the interview is over', () => {
    const running = at('interview', -1, { interviews: [interview({ status: 'confirmed', chosenSlot: new Date(NOW - 10 * 60_000).toISOString() })] });
    expect(upcomingInterview(running, NOW)).not.toBeNull();
    expect(upcomingInterview(running, NOW + 60 * 60_000)).toBeNull();
  });
});

describe('company pipeline', () => {
  const of = (status: Parameters<typeof event>[1], more: Parameters<typeof companyApplication>[0] = {}) => companyApplication({ id: status, status, ...more });

  it('counts per stage, with both endings under closed', () => {
    expect(countByStage([of('pending'), of('rejected'), of('withdrawn')])).toMatchObject({ pending: 1, closed: 2, reviewing: 0 });
  });
  it('puts what waits for the company first', () => {
    const list = [of('shortlisted', { updatedAt: daysFromNow(0) }), of('pending', { updatedAt: daysFromNow(-9) })];
    expect(sortForCompany(list).map((entry) => entry.status)).toEqual(['pending', 'shortlisted']);
    expect(needsCompany(list[0])).toBe(false);
  });
  it('proposes one next step per stage', () => {
    expect(nextStep(of('pending'))).toEqual({ kind: 'move', status: 'shortlisted' });
    expect(nextStep(of('shortlisted'))).toEqual({ kind: 'interview' });
    expect(nextStep(of('interview', { interviews: [interview()] }))).toBeNull();
    expect(nextStep(of('interview', { interviews: [interview({ status: 'confirmed' })] }))).toEqual({ kind: 'move', status: 'accepted' });
    expect(nextStep(of('interview', { interviews: [interview({ status: 'declined' })] }))).toEqual({ kind: 'interview' });
    expect(nextStep(of('rejected'))).toEqual({ kind: 'move', status: 'reviewing' });
    expect(nextStep(of('withdrawn'))).toBeNull();
  });
  it('reads a date and an hour in local time', () => {
    expect(slotFrom('2027-02-01', '09:30')).toBe(new Date(2027, 1, 1, 9, 30).toISOString());
    expect(slotFrom('2027-02-01', '')).toBeNull();
  });
});

describe('accountTypeForPromotion', () => {
  const autumn = new Date(2026, 11, 21);
  const spring = new Date(2027, 4, 1);
  it.each([
    ['2027', autumn, 'Student'], ['2024', autumn, 'Student'], ['2023', autumn, 'Alumni'],
    ['2024', spring, 'Student'], ['2023', spring, 'Alumni'], [undefined, autumn, 'Student'],
  ])('promotion %s', (promotion, now, expected) => {
    expect(accountTypeForPromotion(promotion as string | undefined, now as Date)).toBe(expected);
  });
});
