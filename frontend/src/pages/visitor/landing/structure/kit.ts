/** Every model has this many lines, so any model can be rebuilt out of the lines of another. */
export const LINE_COUNT = 1100;

export type Point = [number, number, number];
/** Moves a point of a part to where it is at time t (seconds). Changes `p` in place. */
export type Move = (part: number, p: Point, t: number) => void;

/** Highlighted all the time; values from 0 to 1 are positions along a route that light travels. */
export const LIT = 2;
const PLAIN = -1;

export interface Model {
  /** Six numbers a line: both ends. */
  lines: Float32Array;
  parts: Uint8Array;
  flow: Float32Array;
  move?: Move;
  yaw: number;
  pitch: number;
  scale: number;
}

interface View {
  yaw?: number;
  pitch?: number;
  scale?: number;
  move?: Move;
}

/** Same numbers on every visit, so the page always looks the same. */
export const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Collects the lines of one model. */
export class Kit {
  part = 0;
  private readonly ends: number[] = [];
  private readonly parts: number[] = [];
  private readonly flows: number[] = [];

  get size() {
    return this.parts.length;
  }

  line(a: Point, b: Point, flow = PLAIN) {
    this.ends.push(...a, ...b);
    this.parts.push(this.part);
    this.flows.push(flow);
  }

  /** `flow`: LIT, or 'route' for light that travels from the first point to the last. */
  path(points: Point[], flow: number | 'route' = PLAIN, closed = false) {
    const all = closed ? [...points, points[0]] : points;
    for (let i = 1; i < all.length; i += 1) {
      this.line(all[i - 1], all[i], flow === 'route' ? (i - 1) / (all.length - 1) : flow);
    }
  }

  /** A closed shape on two parallel planes, with edges between them. */
  prism(front: Point[], back: Point[], edges = 1, flow = PLAIN) {
    this.path(front, flow, true);
    this.path(back, flow, true);
    front.forEach((point, i) => {
      if (i % edges === 0) this.line(point, back[i], flow);
    });
  }

  box([x, y, z]: Point, [w, h, d]: Point, flow = PLAIN) {
    const face = (dz: number): Point[] => [
      [x - w / 2, y - h / 2, z + dz],
      [x + w / 2, y - h / 2, z + dz],
      [x + w / 2, y + h / 2, z + dz],
      [x - w / 2, y + h / 2, z + dz],
    ];
    this.prism(face(d / 2), face(-d / 2), 1, flow);
  }

  model({ yaw = 0.5, pitch = 0.3, scale = 1, move }: View = {}): Model {
    const count = this.size;
    if (count > LINE_COUNT) throw new Error(`A model has ${count} lines, more than ${LINE_COUNT}`);

    // Lines are ordered around the centre, so a line of one model turns into a nearby line of
    // the next. A little disorder keeps the rebuild from looking mechanical.
    const random = seeded(7);
    const at = (i: number): Point => {
      const p: Point = [this.ends[i * 6], this.ends[i * 6 + 1], this.ends[i * 6 + 2]];
      move?.(this.parts[i], p, 0);
      return p;
    };
    const order = Array.from({ length: LINE_COUNT }, (_, i) => i % count)
      .map((i) => ({ i, key: Math.atan2(at(i)[1], at(i)[0]) + random() * 1.2 }))
      .sort((a, b) => a.key - b.key)
      .map((entry) => entry.i);

    return {
      lines: Float32Array.from(order.flatMap((i) => this.ends.slice(i * 6, i * 6 + 6))),
      parts: Uint8Array.from(order, (i) => this.parts[i]),
      flow: Float32Array.from(order, (i) => this.flows[i]),
      move,
      yaw,
      pitch,
      scale,
    };
  }
}

export const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Points of a circle around the z axis. */
export const circle = (radius: number, z: number, count: number, [cx, cy]: [number, number] = [0, 0]): Point[] =>
  range(count).map((i) => {
    const a = (i / count) * Math.PI * 2;
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z];
  });

/** Turns two coordinates of a point: (0, 1) is around z, (0, 2) around y, (1, 2) around x. */
export const turn = (p: Point, i: 0 | 1, j: 1 | 2, angle: number) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const a = p[i];
  const b = p[j];
  p[i] = a * c - b * s;
  p[j] = a * s + b * c;
};
