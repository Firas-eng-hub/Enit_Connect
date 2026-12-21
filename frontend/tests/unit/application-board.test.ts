import { describe, expect, it } from 'vitest';
import { buildBoard, closedAt, stagePoints } from '@/features/application-tracker/model/board';
import { NOW, application, daysFromNow, event, interview } from './fixtures/applications';

const climbing = (id: string, offset = 0) =>
  application({
    id,
    events: [
      event('applied', 'pending', -30 + offset, { actor: 'student' }),
      event('viewed', 'reviewing', -20 + offset),
      event('status', 'shortlisted', -10 + offset),
    ],
  });

const board = (applications: Parameters<typeof buildBoard>[0], width = 1100, days: number | null = null) =>
  buildBoard(applications, { width, now: NOW, days });

describe('stagePoints', () => {
  it('keeps one point per station and ignores the closing event', () => {
    const points = stagePoints(
      application({ events: [...climbing('a').events, event('status', 'rejected', -2)], status: 'rejected' })
    );
    expect(points.map((point) => point.stage)).toEqual([0, 1, 2]);
  });

  it('places applications that were answered before histories existed', () => {
    const points = stagePoints(application({ status: 'accepted', updatedAt: daysFromNow(-1) }));
    expect(points.map((point) => point.stage)).toEqual([0, 4]);
  });
});

describe('closedAt', () => {
  it('is null while the application is open', () => expect(closedAt(climbing('a'))).toBeNull());
  it('is when the student withdrew', () => {
    const events = [...climbing('a').events, event('withdrawn', 'withdrawn', -3, { actor: 'student' })];
    expect(closedAt(application({ events }))).toBe(new Date(daysFromNow(-3)).getTime());
  });
});

describe('buildBoard', () => {
  it('climbs from left to right and ends at today', () => {
    const { lines, todayX } = board([climbing('a')]);
    const [line] = lines;
    const xs = line.stops.map((stop) => stop.x);
    const ys = line.stops.map((stop) => stop.y);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(ys).toEqual([...ys].sort((a, b) => b - a));
    expect(line.end.x).toBe(todayX);
    expect(line.label).not.toBeNull();
  });

  it('never puts two names on the same height', () => {
    const { lines } = board([climbing('a'), climbing('b', 1), climbing('c', 2), climbing('d', 3)]);
    const heights = lines.map((line) => line.label!.y).sort((a, b) => a - b);
    for (let i = 1; i < heights.length; i += 1) expect(heights[i] - heights[i - 1]).toBeGreaterThanOrEqual(20);
  });

  it('keeps steps apart when everything happened within an hour', () => {
    const events = ['pending', 'reviewing', 'shortlisted', 'interview', 'accepted'].map((status, i) =>
      event(i ? 'status' : 'applied', status as 'pending', -0.04 + i * 0.005)
    );
    const xs = board([application({ events })]).lines[0].stops.map((stop) => stop.x);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(25.9);
  });

  it('marks offered times, then only the agreed one', () => {
    const events = [...climbing('a').events, event('interview_proposed', 'interview', -1)];
    const offered = board([application({ events, interviews: [interview()] })]).lines[0];
    expect(offered.state).toBe('attention');
    expect(offered.marks.map((mark) => mark.kind)).toEqual(['offered', 'offered']);

    // "Agreed" is decided against the real clock, so this one uses a date that is always ahead.
    const slot = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const agreed = buildBoard(
      [application({ events, interviews: [interview({ status: 'confirmed', slots: [slot], chosenSlot: slot })] })],
      { width: 1100, now: Date.now(), days: null }
    ).lines[0];
    expect(agreed.state).toBe('agreed');
    expect(agreed.marks).toHaveLength(1);
    expect(agreed.marks[0].kind).toBe('agreed');
  });

  it('gives closed applications no name and leaves them out of ranges they ended before', () => {
    const closed = application({ id: 'closed', events: [...climbing('x').events, event('status', 'rejected', -8)] });
    expect(board([closed]).lines[0].label).toBeNull();
    expect(board([closed, climbing('a')], 1100, 7).lines.map((line) => line.application.id)).toEqual(['a']);
  });

  it('stays inside the drawing on a phone', () => {
    const { lines, width, stations, height } = board([climbing('a'), climbing('b', 4)], 340);
    for (const line of lines) {
      for (const stop of line.stops) {
        expect(stop.x).toBeGreaterThanOrEqual(0);
        expect(stop.x).toBeLessThan(width);
        expect(stop.y).toBeLessThan(height);
      }
    }
    expect(stations).toHaveLength(5);
  });

  it('draws at most 24 lines and says how many are missing', () => {
    const many = Array.from({ length: 30 }, (_, i) => climbing(String(i), i / 10));
    const result = board(many);
    expect(result.lines).toHaveLength(24);
    expect(result.hiddenCount).toBe(6);
  });

  it('draws an empty board without failing', () => expect(board([]).lines).toEqual([]));
});
