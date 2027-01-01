import { Kit, LIT, circle, range, seeded, turn, type Model, type Point } from './kit';

const TAU = Math.PI * 2;

/** Cable-stayed bridge. A load crosses the deck and the deck gives way under it. */
function civil(): Model {
  const kit = new Kit();
  const at = (i: number) => -2 + i / 6.5;
  kit.part = 1;
  for (const z of [-0.24, 0.24]) {
    kit.path(range(27).map((i): Point => [at(i), -0.25, z]));
    kit.path(range(27).map((i): Point => [at(i), i % 2 ? -0.25 : -0.4, z]));
    kit.path(range(27).map((i): Point => [at(i), -0.4, z]));
  }
  range(27).forEach((i) => kit.line([at(i), -0.25, -0.24], [at(i), -0.25, 0.24]));
  kit.path(range(27).map((i): Point => [at(i), -0.24, 0.1]), 'route');
  kit.path(range(27).reverse().map((i): Point => [at(i), -0.24, -0.1]), 'route');
  for (const x of [-0.85, 0.85]) {
    for (const z of [-1, 1]) {
      range(7).forEach((i) => {
        for (const side of [-1, 1]) {
          kit.line([x, 1.05 - i * 0.07, z * 0.07], [x + side * (0.16 + i * 0.145), -0.25, z * 0.24]);
        }
      });
    }
    kit.part = 0;
    const width = (y: number) => 0.06 + ((1.15 - y) / 2.15) * 0.34;
    const levels = [-1, -0.7, -0.25, 0.15, 0.5, 0.8, 1.15];
    levels.slice(1).forEach((y, i) => {
      const below = levels[i];
      for (const z of [-1, 1]) {
        for (const dx of [-0.05, 0.05]) kit.line([x + dx, below, z * width(below)], [x + dx, y, z * width(y)]);
      }
      kit.line([x, y, -width(y)], [x, y, width(y)]);
      kit.line([x, below, -width(below)], [x, y, width(y)]);
    });
    kit.part = 1;
  }
  kit.part = 2;
  range(7).forEach((row) => {
    kit.path(range(25).map((i): Point => [-2 + i / 6, -1, -0.9 + row * 0.3]));
  });
  return kit.model({
    yaw: 0.5,
    pitch: 0.2,
    scale: 0.88,
    move: (part, p, t) => {
      if (part === 2) p[1] += Math.sin(p[0] * 4 + p[2] * 3 + t * 1.6) * 0.035;
      if (part !== 1) return;
      const load = ((t * 0.16) % 1) * 5 - 2.5;
      const hangs = Math.min(1, Math.max(0, (0.45 - p[1]) / 0.7));
      p[1] -= 0.09 * hangs * Math.exp(-(((p[0] - load) / 0.45) ** 2));
    },
  });
}

/** Planetary gear train. Speeds and tooth positions are the real ones, so the teeth mesh. */
function mechanical(): Model {
  const kit = new Kit();
  const gear = (teeth: number, pitch: number, tip: number, root: number) => {
    const outline = (z: number): Point[] =>
      range(teeth * 4).map((i) => {
        const radius = pitch + (i % 4 === 1 || i % 4 === 2 ? tip : -root);
        const a = ((Math.floor(i / 4) + [-0.3, -0.13, 0.13, 0.3][i % 4]) / teeth) * TAU;
        return [Math.cos(a) * radius, Math.sin(a) * radius, z];
      });
    kit.prism(outline(0.17), outline(-0.17), 2);
  };
  const hub = (radius: number, flow?: number) => kit.prism(circle(radius, 0.22, 12), circle(radius, -0.22, 12), 3, flow);

  gear(36, 1.17, -0.06, -0.08);
  kit.path(circle(1.42, 0.17, 40), undefined, true);
  kit.path(circle(1.42, -0.17, 40), undefined, true);
  kit.part = 1;
  gear(12, 0.39, 0.06, 0.08);
  hub(0.16, LIT);
  range(3).forEach((i) => {
    kit.part = 2 + i;
    gear(12, 0.39, 0.06, 0.08);
    hub(0.12);
  });
  kit.part = 5;
  const arms = range(3).map((i): Point => [Math.cos((i / 3) * TAU) * 0.78, Math.sin((i / 3) * TAU) * 0.78, 0.26]);
  kit.path(arms, LIT, true);
  arms.forEach((arm) => kit.line([0, 0, 0.26], arm, LIT));

  return kit.model({
    yaw: 0.28,
    pitch: 0.12,
    scale: 0.95,
    move: (part, p, t) => {
      const carrier = t * 0.3;
      if (part === 1) turn(p, 0, 1, carrier * 4);
      if (part === 5) turn(p, 0, 1, carrier);
      if (part < 2 || part > 4) return;
      turn(p, 0, 1, Math.PI / 12 - carrier * 2);
      const place = ((part - 2) / 3) * TAU + carrier;
      p[0] += Math.cos(place) * 0.78;
      p[1] += Math.sin(place) * 0.78;
    },
  });
}

/** High-voltage line: lattice towers, with current running through the wires. */
function electrical(): Model {
  const kit = new Kit();
  const levels = [-1, -0.62, -0.3, -0.02, 0.22, 0.5, 0.78, 1.05];
  const width = (y: number) => (y < 0.22 ? 0.08 + ((0.22 - y) / 1.22) * 0.26 : 0.08);
  const arms = [0.3, 0.58, 0.86];
  const towers = [-1.75, 0, 1.75];
  for (const x of towers) {
    levels.slice(1).forEach((y, i) => {
      const corner = (k: number, level: number): Point => {
        const w = width(level);
        return [x + [w, -w, -w, w][k % 4], level, [w, w, -w, -w][k % 4]];
      };
      range(4).forEach((k) => {
        kit.line(corner(k, levels[i]), corner(k, y));
        kit.line(corner(k, y), corner(k + 1, y));
        kit.line(corner(k, levels[i]), corner(k + 1, y));
        kit.line(corner(k + 1, levels[i]), corner(k, y));
      });
    });
    for (const y of arms) {
      for (const side of [-1, 1]) {
        const tip: Point = [x, y, side * 0.56];
        for (const dx of [-0.08, 0.08]) {
          kit.line([x + dx, y, side * 0.08], tip);
          kit.line([x + dx, y + 0.11, side * 0.08], tip);
        }
        kit.line(tip, [x, y - 0.12, side * 0.56]);
      }
    }
  }
  kit.part = 1;
  for (const y of arms) {
    for (const z of [-0.56, 0.56]) {
      kit.path(
        range(41).map((i): Point => {
          const x = -1.75 + (i / 40) * 3.5;
          const along = (((x + 1.75) / 1.75) % 1) * 2 - 1;
          return [x, y - 0.12 - 0.2 * (1 - along * along), z];
        }),
        'route'
      );
    }
  }
  return kit.model({
    yaw: 0.66,
    pitch: 0.12,
    scale: 0.86,
    move: (part, p, t) => {
      if (part === 1) p[2] += Math.sin(t * 1.3 + p[0]) * 0.012;
    },
  });
}

/** Parabolic antenna that follows its target and sends waves. */
function telecom(): Model {
  const kit = new Kit();
  const bowl = (r: number) => r * r * 0.42;
  const ring = (r: number) => circle(r, bowl(r), 32);
  kit.part = 1;
  for (const r of [0.2, 0.42, 0.64, 0.84, 1]) kit.path(ring(r), undefined, true);
  kit.path(circle(1, bowl(1) - 0.05, 32), undefined, true);
  range(16).forEach((i) => {
    const a = (i / 16) * TAU;
    kit.path([0, 0.25, 0.5, 0.75, 1].map((r): Point => [Math.cos(a) * r, Math.sin(a) * r, bowl(r)]));
    // Ribs behind the bowl.
    kit.line([Math.cos(a) * 0.25, Math.sin(a) * 0.25, -0.16], [Math.cos(a) * 0.8, Math.sin(a) * 0.8, bowl(0.8)]);
  });
  kit.path(circle(0.25, -0.16, 16), undefined, true);
  range(3).forEach((i) => {
    const a = (i / 3) * TAU + 0.5;
    kit.line([Math.cos(a) * 0.9, Math.sin(a) * 0.9, bowl(0.9)], [0, 0, 0.95]);
  });
  kit.box([0, 0, 0.98], [0.12, 0.12, 0.12], LIT);
  range(4).forEach((i) => {
    kit.part = 10 + i;
    kit.path(circle(1, 0, 32), LIT, true);
  });
  kit.part = 0;
  const foot = circle(0.55, 0, 6).map(([x, z]): Point => [x, -1.25, z]);
  const neck = circle(0.16, 0, 6).map(([x, z]): Point => [x, -0.35, z]);
  kit.prism(foot, neck);
  foot.forEach((point, i) => {
    kit.line(point, neck[(i + 1) % 6]);
    kit.line(foot[(i + 1) % 6], neck[i]);
  });
  return kit.model({
    yaw: 0.75,
    pitch: 0.12,
    scale: 0.98,
    move: (part, p, t) => {
      if (part === 0) return;
      if (part >= 10) {
        const k = (t * 0.28 + (part - 10) / 4) % 1;
        const radius = 0.1 + Math.sin(k * Math.PI) * 0.62;
        p[0] *= radius;
        p[1] *= radius;
        p[2] = 1 + k * 1.5;
      }
      turn(p, 1, 2, -0.55 + Math.sin(t * 0.3) * 0.12);
      turn(p, 0, 2, Math.sin(t * 0.22) * 0.35);
    },
  });
}

/** A computing lattice: layers breathe and packets find their way through. */
function computing(): Model {
  const kit = new Kit();
  const at = (i: number) => (i - 2) * 0.44;
  const cells = range(5);
  for (const a of cells) {
    for (const b of cells) {
      for (const c of range(4)) {
        kit.part = a;
        kit.line([at(c), at(a), at(b)], [at(c + 1), at(a), at(b)]);
        kit.line([at(b), at(a), at(c)], [at(b), at(a), at(c + 1)]);
        kit.part = 9;
        kit.line([at(a), at(c), at(b)], [at(a), at(c + 1), at(b)]);
      }
    }
  }
  // Small cubes on the nodes of the middle layer, and the packets.
  kit.part = 9;
  const random = seeded(31);
  range(14).forEach(() => {
    const node = [0, 1, 2].map(() => Math.floor(random() * 5));
    const points: Point[] = [[at(node[0]), at(node[1]), at(node[2])]];
    while (points.length < 12) {
      const axis = Math.floor(random() * 3);
      const next = node[axis] + (random() < 0.5 ? -1 : 1);
      if (next < 0 || next > 4) continue;
      node[axis] = next;
      points.push([at(node[0]), at(node[1]), at(node[2])]);
    }
    kit.path(points, 'route');
  });
  return kit.model({
    yaw: 0.6,
    pitch: 0.42,
    scale: 0.95,
    move: (_part, p, t) => {
      p[1] *= 1 + Math.sin(t * 0.7) * 0.14;
      turn(p, 0, 2, p[1] * Math.sin(t * 0.45) * 0.45);
    },
  });
}

/** Moving water above a turbine. */
function hydraulic(): Model {
  const kit = new Kit();
  const x = (i: number) => -1.6 + i * 0.128;
  const z = (i: number) => -0.95 + i * 0.146;
  range(14).forEach((row) => kit.path(range(26).map((i): Point => [x(i), 0.5, z(row)]), row % 4 === 1 ? 'route' : undefined));
  range(26).forEach((i) => kit.path(range(14).map((row): Point => [x(i), 0.5, z(row)])));
  kit.part = 1;
  range(3).forEach((i) => {
    const a = (i / 3) * TAU;
    const point = (along: number, across: number, depth: number): Point => [
      Math.cos(a) * along - Math.sin(a) * across,
      Math.sin(a) * along + Math.cos(a) * across,
      depth,
    ];
    const edge = (side: number) =>
      [0.1, 0.25, 0.4, 0.55, 0.68].map((r) => point(r, side * 0.09 * (1.15 - r), side * 0.08 * (1 - r)));
    kit.path(edge(1), LIT);
    kit.path(edge(-1), LIT);
    edge(1).forEach((p, k) => kit.line(p, edge(-1)[k], LIT));
  });
  kit.prism(circle(0.1, 0.1, 12), circle(0.1, -0.1, 12), 2);
  kit.part = 2;
  kit.prism(circle(0.09, -0.1, 10, [0, -0.35]), circle(0.05, -0.6, 10, [0, -0.35]), 2);
  range(4).forEach((i) => {
    const [dx, dz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i];
    kit.line([dx * 0.05, -0.42, -0.35 + dz * 0.05], [dx * 0.2, -1.2, -0.35 + dz * 0.2]);
  });
  return kit.model({
    yaw: 0.5,
    pitch: 0.34,
    scale: 0.94,
    move: (part, p, t) => {
      if (part === 0) {
        p[1] += Math.sin(p[0] * 2.6 - t * 1.5) * 0.12 + Math.sin(p[2] * 3.4 + p[0] * 1.3 - t * 1.1) * 0.08;
      }
      if (part === 1) {
        turn(p, 0, 1, t * 1.1);
        p[1] -= 0.35;
      }
    },
  });
}

/** A robot arm over a conveyor. */
function industrial(): Model {
  const kit = new Kit();
  for (const z of [-0.28, 0.28]) {
    for (const y of [-0.72, -0.84]) kit.path(range(17).map((i): Point => [-1.9 + i * 0.2375, y, z]));
    for (const x of [-1.7, -0.6, 0.6, 1.7]) {
      kit.line([x - 0.04, -0.84, z], [x - 0.04, -1.2, z]);
      kit.line([x + 0.04, -0.84, z], [x + 0.04, -1.2, z]);
    }
  }
  range(39).forEach((i) => kit.line([-1.9 + i * 0.1, -0.72, -0.28], [-1.9 + i * 0.1, -0.72, 0.28]));
  const base = (r: number, y: number) => circle(r, 0, 16).map(([x, z]): Point => [x, y, z - 0.75]);
  kit.prism(base(0.34, -1.2), base(0.34, -1.05));
  kit.prism(base(0.22, -1.05), base(0.18, -0.6));

  // Arm pieces are drawn upright from their joint, then placed by `move`.
  const beam = (length: number, w: number, tip: number) => {
    const steps = 6;
    const corner = (k: number, i: number): Point => {
      const half = w + ((tip - w) * i) / steps;
      return [[half, -half, -half, half][k % 4], (length * i) / steps, [half, half, -half, -half][k % 4]];
    };
    range(steps).forEach((i) =>
      range(4).forEach((k) => {
        kit.line(corner(k, i), corner(k, i + 1));
        kit.line(corner(k, i), corner(k + 1, i + 1));
        kit.line(corner(k, i + 1), corner(k + 1, i + 1));
      })
    );
  };
  const joint = (y: number, r: number) => kit.prism(circle(r, 0.14, 14, [0, y]), circle(r, -0.14, 14, [0, y]), 2, LIT);
  kit.part = 1;
  beam(0.95, 0.12, 0.09);
  joint(0, 0.15);
  kit.part = 2;
  beam(0.9, 0.09, 0.05);
  joint(0, 0.12);
  kit.part = 3;
  kit.box([0, -0.08, 0], [0.16, 0.08, 0.16]);
  for (const side of [-1, 1]) {
    kit.path([[side * 0.08, -0.1, 0], [side * 0.15, -0.2, 0], [side * 0.11, -0.34, 0]], LIT);
  }
  range(5).forEach((i) => {
    kit.part = 10 + i;
    kit.box([0, -0.6, 0], [0.24, 0.24, 0.24], i === 2 ? LIT : undefined);
    kit.line([-0.12, -0.48, 0], [0.12, -0.48, 0]);
  });

  const LOWER = 0.95;
  const UPPER = 0.9;
  return kit.model({
    yaw: -0.5,
    pitch: 0.24,
    scale: 0.9,
    move: (part, p, t) => {
      if (part >= 10) {
        p[0] += (((part - 10) / 5 + t * 0.07) % 1) * 3.6 - 1.8;
        return;
      }
      if (part === 0) return;
      const dip = Math.sin(t * 1.1) * 0.5 + 0.5;
      const lower = -0.15 - dip * 0.3;
      const upper = -1.75 - dip * 0.35;
      const yaw = Math.sin(t * 0.55) * 0.5;
      if (part === 1) turn(p, 0, 1, lower);
      if (part === 2) turn(p, 0, 1, upper);
      if (part > 1) {
        p[0] -= Math.sin(lower) * LOWER;
        p[1] += Math.cos(lower) * LOWER;
      }
      if (part > 2) {
        p[0] -= Math.sin(upper) * UPPER;
        p[1] += Math.cos(upper) * UPPER;
      }
      // The arm works across the belt: its own x points to the front of the scene.
      turn(p, 0, 2, Math.PI / 2 + yaw);
      p[1] -= 0.5;
      p[2] -= 0.75;
    },
  });
}

/** The ENIT diamond: four blocks, the top one in yellow. */
function emblem(): Model {
  const kit = new Kit();
  const square = (half: number, z: number): Point[] => {
    const corners: Point[] = [[-half, -half, z], [half, -half, z], [half, half, z], [-half, half, z]];
    return corners.flatMap((corner, i) => {
      const next = corners[(i + 1) % 4];
      return range(6).map((k): Point => [
        corner[0] + ((next[0] - corner[0]) * k) / 6,
        corner[1] + ((next[1] - corner[1]) * k) / 6,
        z,
      ]);
    });
  };
  range(4).forEach((i) => {
    kit.part = i;
    const flow = i === 0 ? LIT : undefined;
    kit.prism(square(0.5, 0.22), square(0.5, -0.22), 2, flow);
    kit.prism(square(0.34, 0.22), square(0.34, -0.22), 6, flow);
    kit.path(square(0.18, 0), flow, true);
  });
  return kit.model({
    yaw: 0.35,
    pitch: 0.1,
    scale: 1,
    move: (part, p, t) => {
      const [x, y] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][part];
      const open = 0.56 + (Math.sin(t * 0.8) * 0.5 + 0.5) * 0.06;
      p[0] += x * open;
      p[1] += y * open;
      p[2] += Math.sin(t * 0.8 + part * 1.57) * 0.08;
      turn(p, 0, 1, Math.PI / 4);
    },
  });
}

/** Loose lines, before anything is built. */
function parts(): Model {
  const kit = new Kit();
  const random = seeded(99);
  range(1100).forEach(() => {
    const a = random() * TAU;
    const b = Math.acos(2 * random() - 1);
    const r = 1.6 + random() * 2.2;
    const p: Point = [Math.sin(b) * Math.cos(a) * r, Math.sin(b) * Math.sin(a) * r * 0.7, Math.cos(b) * r];
    const d = [random(), random(), random()].map((n) => (n - 0.5) * 0.3);
    kit.line(p, [p[0] + d[0], p[1] + d[1], p[2] + d[2]]);
  });
  return kit.model();
}

const BUILDERS = { civil, mechanical, electrical, telecom, computing, hydraulic, industrial, emblem, parts };
export type ModelId = keyof typeof BUILDERS;
export const MODEL_IDS = Object.keys(BUILDERS) as ModelId[];

const built = new Map<ModelId, Model>();
/** Models are made when first needed, then kept. */
export const getModel = (id: ModelId): Model => {
  const model = built.get(id) ?? BUILDERS[id]();
  built.set(id, model);
  return model;
};
