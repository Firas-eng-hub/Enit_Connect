import {
  STAGES,
  futureSlots,
  isClosed,
  needsStudent,
  openInterview,
  upcomingInterview,
  type StudentApplication,
} from '@/entities/application';
import { DAY_MS } from '@/shared/lib/dates';

/**
 * Geometry of the tracker board: time runs across, stages are stations stacked upwards, and every
 * application is one line that climbs a station each time the company moves it. Pure functions in
 * pixels, always left to right. The board mirrors the drawing for right-to-left languages.
 */

export const STATION_COUNT = STAGES.length;
const AXIS_HEIGHT = 34;
/** Lines that end at today carry a name, so they sit two slots apart. */
const SLOT = 12;
export const CURVE = 13;
const MIN_STEP = 26;
const END_GAP = 32;
const MARK_GAP = 15;
const MAX_LINES = 24;

export interface StagePoint {
  /** Index in STAGES. */
  stage: number;
  at: number;
}

/** The stations an application has been at, oldest first. Closing it does not move it. */
export function stagePoints(application: StudentApplication): StagePoint[] {
  const points: StagePoint[] = [{ stage: 0, at: new Date(application.appliedAt).getTime() }];
  const visit = (status: string, at: string) => {
    const stage = (STAGES as readonly string[]).indexOf(status);
    if (stage >= 0 && stage !== points[points.length - 1].stage) {
      points.push({ stage, at: Math.max(new Date(at).getTime(), points[points.length - 1].at) });
    }
  };
  for (const event of application.events) visit(event.status, event.at);
  // Applications answered before histories existed have a status but no matching event.
  visit(application.status, application.updatedAt);
  return points;
}

/** When a rejected or withdrawn application ended. */
export function closedAt(application: StudentApplication): number | null {
  if (!isClosed(application.status)) return null;
  const event = application.events.find((entry) => entry.status === application.status);
  return new Date(event?.at ?? application.updatedAt).getTime();
}

export interface Station {
  stage: number;
  top: number;
  height: number;
}

export interface FutureMark {
  x: number;
  at: number;
  /** An offered time still to choose, or the agreed interview. */
  kind: 'offered' | 'agreed';
}

export interface BoardLine {
  application: StudentApplication;
  path: string;
  /** Dotted continuation from today to the last future mark. */
  futurePath: string | null;
  /** Where each stage was reached. */
  stops: { x: number; y: number }[];
  end: { x: number; y: number };
  marks: FutureMark[];
  /** Where the company name goes. Null for closed lines, which are named on hover only. */
  label: { x: number; y: number } | null;
  state: 'waiting' | 'attention' | 'agreed' | 'offer' | 'closed';
}

export interface Board {
  width: number;
  height: number;
  plotLeft: number;
  todayX: number;
  stations: Station[];
  lines: BoardLine[];
  ticks: { x: number; at: number }[];
  hiddenCount: number;
}

export interface BoardOptions {
  width: number;
  now: number;
  /** Show at most this many past days. Null shows everything. */
  days: number | null;
}

const TICK_STEPS = [1, 2, 7, 14, 28, 56, 91, 182, 364];

function buildTicks(from: number, now: number, x: (at: number) => number, plotLeft: number, todayX: number) {
  const room = Math.max(Math.floor((todayX - plotLeft) / 96), 2);
  const step = TICK_STEPS.find((days) => (now - from) / (days * DAY_MS) <= room) ?? 728;
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  // Weekly and longer steps start on Mondays, so the grid keeps still from one day to the next.
  if (step >= 7) day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  const ticks: { x: number; at: number }[] = [];
  for (; day.getTime() >= from; day.setDate(day.getDate() - step)) {
    const at = day.getTime();
    const position = x(at);
    if (position <= todayX - 52 && position >= plotLeft + 8) ticks.push({ x: position, at });
  }
  return ticks.reverse();
}

const lineState = (application: StudentApplication): BoardLine['state'] => {
  if (isClosed(application.status)) return 'closed';
  if (application.status === 'accepted') return 'offer';
  if (needsStudent(application)) return 'attention';
  return upcomingInterview(application) ? 'agreed' : 'waiting';
};

/** Live lines first, then the most recently changed. */
const byRelevance = (a: StudentApplication, b: StudentApplication) =>
  Number(isClosed(a.status)) - Number(isClosed(b.status)) ||
  new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

function drawPath(points: { x: number; y: number }[], endX: number): string {
  const n = (value: number) => Math.round(value * 10) / 10;
  let path = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let i = 1; i < points.length; i += 1) {
    const { x, y } = points[i];
    const before = points[i - 1].y;
    path += `H${n(x - CURVE)}C${n(x)} ${n(before)} ${n(x)} ${n(y)} ${n(x + CURVE)} ${n(y)}`;
  }
  return `${path}H${n(endX)}`;
}

interface Route {
  application: StudentApplication;
  stages: number[];
  /** Where each stage was reached. */
  xs: number[];
  endX: number;
  ended: boolean;
}

/**
 * Give every line its own height at each station, so that no two lines run on top of each other.
 * Lines that end at today go first, two slots apart to leave room for their names. The others take
 * the first slot that is free for as long as they stay.
 */
function assignSlots(routes: Route[]) {
  const slots = routes.map((route) => route.stages.map(() => 0));
  const taken: { from: number; to: number }[][][] = STAGES.map(() => []);
  const occupy = (stage: number, slot: number, from: number, to: number) => {
    (taken[stage][slot] ??= []).push({ from, to });
  };
  const isFree = (stage: number, slot: number, from: number, to: number) =>
    !taken[stage][slot]?.some((stay) => from < stay.to && to > stay.from);

  const stay = (route: Route, i: number) => ({
    from: route.xs[i] - CURVE,
    to: i === route.xs.length - 1 ? route.endX + 8 : route.xs[i + 1] + CURVE,
  });
  const resting = STAGES.map(() => 0);
  routes.forEach((route, order) => {
    if (route.ended) return;
    const last = route.stages.length - 1;
    const stage = route.stages[last];
    const slot = resting[stage] * 2;
    resting[stage] += 1;
    slots[order][last] = slot;
    const { from, to } = stay(route, last);
    occupy(stage, slot, from, to);
  });
  routes.forEach((route, order) => {
    route.stages.forEach((stage, i) => {
      if (!route.ended && i === route.stages.length - 1) return;
      const { from, to } = stay(route, i);
      let slot = 0;
      while (!isFree(stage, slot, from, to)) slot += 1;
      slots[order][i] = slot;
      occupy(stage, slot, from, to);
    });
  });
  return { slots, slotCounts: taken.map((station) => station.length) };
}

export function buildBoard(applications: StudentApplication[], { width, now, days }: BoardOptions): Board {
  const compact = width < 640;
  const plotLeft = compact ? 30 : 124;
  const futureWidth = compact ? Math.max(width * 0.36, 118) : Math.min(Math.max(width * 0.3, 210), 330);
  const todayX = width - futureWidth;
  const markRoom = futureWidth * (compact ? 0.3 : 0.42);
  const from = days === null ? -Infinity : now - days * DAY_MS;

  const inRange = applications.filter((application) => (closedAt(application) ?? now) >= from).sort(byRelevance);
  const shown = inRange.slice(0, MAX_LINES);

  const starts = shown.map((application) => new Date(application.appliedAt).getTime());
  const start = Math.min(Math.max(Math.min(...starts, now - 6 * DAY_MS), from), now - DAY_MS);
  const x = (at: number) => plotLeft + ((Math.max(at, start) - start) / (now - start)) * (todayX - plotLeft);

  const futureMarks = new Map<string, number[]>();
  for (const application of shown) {
    const interview = isClosed(application.status) ? null : openInterview(application);
    const times =
      interview?.status === 'proposed'
        ? futureSlots(interview, now)
        : [upcomingInterview(application, now)?.chosenSlot].filter((slot): slot is string => !!slot);
    futureMarks.set(application.id, times.map((slot) => new Date(slot).getTime()));
  }
  const horizon = Math.max(now + 7 * DAY_MS, ...[...futureMarks.values()].flat());
  const futureX = (at: number) => todayX + 20 + ((at - now) / (horizon - now)) * (markRoom - 20);
  /** Future times in order, never closer than a marker's width. Narrow boards show the first only. */
  const placeMarks = (times: number[], kind: FutureMark['kind']): FutureMark[] => {
    let previous = -Infinity;
    return [...times].sort((a, b) => a - b).slice(0, compact ? 1 : undefined).map((at) => {
      previous = Math.max(futureX(at), previous + MARK_GAP);
      return { at, x: previous, kind };
    });
  };

  // Horizontal positions first: which line shares a station with which depends on them.
  const routes = shown.map((application): Route => {
    const ended = closedAt(application);
    const points = stagePoints(application);
    const visible = points.filter((_, i) => i === points.length - 1 || points[i + 1].at > start);
    const endX = ended ? Math.max(x(ended), plotLeft + END_GAP + MIN_STEP) : todayX;
    const xs = visible.map((point) => x(point.at));
    // Several steps on one day would overlap: push earlier ones back until each can be seen.
    let limit = endX - END_GAP;
    for (let i = xs.length - 1; i >= 0; i -= 1) {
      xs[i] = Math.min(xs[i], limit);
      limit = xs[i] - MIN_STEP;
    }
    // Lines older than the visible range come in from the edge.
    if (points[0].at < start) xs[0] = Math.min(xs[0], compact ? 0 : plotLeft - 10);
    return { application, stages: visible.map((point) => point.stage), xs, endX, ended: ended !== null };
  });

  const { slots, slotCounts } = assignSlots(routes);
  let top = 0;
  const stations: Station[] = [];
  for (let stage = STATION_COUNT - 1; stage >= 0; stage -= 1) {
    const height = (compact ? 52 : 44) + Math.max(slotCounts[stage] - 1, 0) * SLOT;
    stations[stage] = { stage, top, height };
    top += height;
  }
  const height = top + AXIS_HEIGHT;

  const lines = routes.map((route, order): BoardLine => {
    const { application, xs, stages, endX, ended } = route;
    const stops = xs.map((stopX, i) => ({
      x: stopX,
      y: stations[stages[i]].top + (compact ? 36 : 22) + slots[order][i] * SLOT,
    }));
    const end = { x: endX, y: stops[stops.length - 1].y };
    const marks = placeMarks(futureMarks.get(application.id)!, needsStudent(application) ? 'offered' : 'agreed');
    const lastMark = marks.at(-1)?.x ?? null;
    return {
      application,
      path: drawPath(stops, end.x),
      futurePath: lastMark === null ? null : `M${end.x} ${end.y}H${Math.round(lastMark)}`,
      stops,
      end,
      marks,
      label: ended ? null : { x: (lastMark ?? end.x) + 14, y: end.y },
      state: lineState(application),
    };
  });

  return {
    width,
    height,
    plotLeft,
    todayX,
    stations,
    lines,
    ticks: buildTicks(start, now, x, plotLeft, todayX),
    hiddenCount: inRange.length - shown.length,
  };
}

/** Days from the oldest application to now, used to decide which ranges are worth offering. */
export const historyDays = (applications: StudentApplication[], now: number) =>
  Math.max(0, ...applications.map((entry) => (now - new Date(entry.appliedAt).getTime()) / DAY_MS));
