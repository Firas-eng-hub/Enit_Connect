import { clamp, easeInOut, easeOut, mix, span } from '../canvas/loop';

// Drawing units: 1000 wide, y grows upwards, the deck is at DECK and the water at WATER.
const DECK = 150;
const WATER = 40;
const TOP = 385;
const LEFT = 150;
const RIGHT = 850;
const PANELS = 28;
const PANEL = (RIGHT - LEFT) / PANELS;
const PYLONS = [325, 675];
const CABLES = 8;
const CENTRE = (LEFT + RIGHT) / 2;

const INK = '#0f1c82';
const YELLOW = '#ffcc00';
const PALE = '#e6eafb';

/** Share of the scroll where each of the five steps starts. */
export const STEP_STARTS = [0, 0.2, 0.42, 0.64, 0.82];

export interface BridgeState {
  /** 0 to 1: how much of the bridge is built. */
  progress: number;
  time: number;
  /** Where the visitor presses the deck, in drawing units, and how far it gives way. */
  pressX: number;
  press: number;
  rtl: boolean;
}

/** From the canvas to drawing units. Narrow screens follow the work from bank to bank. */
export function bridgeCamera(width: number, height: number, progress: number) {
  const near = clamp((900 - width) / 500);
  const wide = 1000;
  const close = mix(wide, 520, near);
  const visible = mix(close, wide, easeInOut(span(progress, 0.9, 1)));
  const scale = Math.min(width / visible, height / 450);
  const shown = width / scale;
  const travel = mix(260, 740, easeInOut(progress / 0.9 > 1 ? 1 : progress / 0.9));
  const centre = shown >= wide ? 500 : mix(travel, 500, easeInOut(span(progress, 0.9, 1)));
  return { scale, left: centre - shown / 2, base: height - 6 };
}

const polyline = (ctx: CanvasRenderingContext2D, points: number[][], share = 1) => {
  // Draws the first `share` of the line, as if by a pen.
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let rest = lengths.reduce((sum, length) => sum + length, 0) * share;
  if (rest <= 0) return;
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 0; i < lengths.length && rest > 0; i += 1) {
    const k = Math.min(1, rest / lengths[i]);
    ctx.lineTo(mix(points[i][0], points[i + 1][0], k), mix(points[i][1], points[i + 1][1], k));
    rest -= lengths[i];
  }
};

const rect = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];

/** How far one deck panel is on its way to its place. */
const panelAt = (i: number, progress: number) => {
  const mid = LEFT + (i + 0.5) * PANEL;
  const closing = Math.abs(mid - CENTRE) < PANEL * 1.1;
  const order = Math.min(...PYLONS.map((pylon) => Math.abs(mid - pylon))) / 175;
  const start = closing ? STEP_STARTS[3] + 0.02 : STEP_STARTS[1] + order * 0.13;
  return { closing, placed: easeOut(span(progress, start, start + (closing ? 0.14 : 0.07))) };
};

export function drawBridge(ctx: CanvasRenderingContext2D, width: number, height: number, state: BridgeState) {
  const { progress, time, rtl } = state;
  const { scale, left, base } = bridgeCamera(width, height, progress);
  ctx.save();
  if (rtl) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.translate(-left * scale, base);
  ctx.scale(scale, -scale);
  const px = 1 / scale;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;

  const crossing = span(progress, STEP_STARTS[4], 0.97);
  const traveller = mix(LEFT - 60, RIGHT + 45, easeInOut(crossing));
  const moving = crossing > 0 && crossing < 1;

  /** How far the deck gives way at x: the traveller, the visitor's pointer, and the wind. */
  const sag = (x: number) => {
    if (x <= LEFT || x >= RIGHT) return 0;
    const ends = Math.min(1, (x - LEFT) / 60, (RIGHT - x) / 60);
    const under = (at: number, reach: number) => Math.exp(-(((x - at) / reach) ** 2));
    return ends * (state.press * under(state.pressX, 85) + (moving ? 7 * under(traveller, 60) : 0) + Math.sin(time * 1.4 + x / 90) * 0.8);
  };

  // Banks
  ctx.fillStyle = PALE;
  for (const [from, to, slope] of [[-400, LEFT, 40], [1400, RIGHT, -40]]) {
    ctx.beginPath();
    ctx.moveTo(from, DECK);
    ctx.lineTo(to, DECK);
    ctx.lineTo(to + slope, -40);
    ctx.lineTo(from, -40);
    ctx.fill();
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    polyline(ctx, [[from, DECK], [to, DECK], [to + slope, -40]]);
    ctx.stroke();
  }

  // Water
  ctx.lineWidth = 1.4 * px;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  for (let row = 0; row < 4; row += 1) {
    for (let x = 205; x <= 795; x += 10) {
      const y = WATER - row * 14 + Math.sin(x / 26 + time * (1.3 - row * 0.2) + row * 2) * 2.2;
      if (x === 205) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  drawBuildings(ctx, px, crossing);

  // Step 1: pylons on their foundations
  PYLONS.forEach((x, i) => {
    const grown = easeOut(span(progress, 0.01 + i * 0.05, 0.16 + i * 0.04));
    if (grown <= 0) return;
    const y = mix(-30, TOP, grown);
    const half = (at: number) => mix(15, 5, (at + 30) / (TOP + 30));
    ctx.fillStyle = INK;
    ctx.beginPath();
    polyline(ctx, [[x - half(-30), -30], [x - half(y), y], [x + half(y), y], [x + half(-30), -30]]);
    ctx.fill();
    ctx.beginPath();
    polyline(ctx, [...rect(x - 32, 8, 64, 20)], 1);
    ctx.globalAlpha = span(grown, 0, 0.3);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  // Step 2: deck panels leave the pylons and the banks, and meet. The two in the middle come last.
  ctx.lineWidth = 2 * px;
  for (let i = 0; i < PANELS; i += 1) {
    const x = LEFT + i * PANEL;
    const { closing, placed } = panelAt(i, progress);
    if (placed <= 0) continue;
    const drop = (1 - placed) * (closing ? 190 : -95);
    const y0 = DECK - sag(x) + drop;
    const y1 = DECK - sag(x + PANEL) + drop;
    ctx.globalAlpha = Math.min(1, placed * 3);
    ctx.fillStyle = closing ? YELLOW : INK;
    ctx.beginPath();
    polyline(ctx, [[x, y0], [x + PANEL, y1], [x + PANEL, y1 - 5], [x, y0 - 5]]);
    ctx.fill();
    ctx.beginPath();
    const under = (at: number) => DECK - sag(at) + drop - 17;
    polyline(ctx, [[x, y0 - 5], [x + PANEL / 2, under(x + PANEL / 2)], [x + PANEL, y1 - 5]]);
    if (placed === 1 && i < PANELS - 1 && panelAt(i + 1, progress).placed === 1) {
      polyline(ctx, [[x + PANEL / 2, under(x + PANEL / 2)], [x + PANEL * 1.5, under(x + PANEL * 1.5)]]);
    }
    ctx.stroke();
    if (closing && placed < 1) {
      // Lifting lines
      ctx.lineWidth = 1 * px;
      ctx.beginPath();
      polyline(ctx, [[x + PANEL / 2, y0], [CENTRE, y0 + 60], [CENTRE, 700]]);
      ctx.stroke();
      ctx.lineWidth = 2 * px;
    }
    ctx.globalAlpha = 1;
  }

  // Step 3: cables. Each one rings for a moment when it is attached.
  PYLONS.forEach((pylon) => {
    for (let k = 0; k < CABLES; k += 1) {
      const start = STEP_STARTS[2] + 0.01 + k * 0.021;
      const drawn = easeOut(span(progress, start, start + 0.05));
      if (drawn <= 0) continue;
      const fresh = 1 - span(progress, start + 0.05, start + 0.12);
      for (const side of [-1, 1]) {
        const from = [pylon, TOP - 12 - (CABLES - 1 - k) * 15];
        const x = pylon + side * (28 + k * 18.5);
        const to = [x, DECK - sag(x)];
        const end = [mix(from[0], to[0], drawn), mix(from[1], to[1], drawn)];
        const ring = drawn === 1 ? Math.sin(time * 34 + k) * 5 * fresh : 0;
        ctx.strokeStyle = fresh > 0.05 ? YELLOW : INK;
        ctx.lineWidth = (fresh > 0.05 ? 3 : 1.5) * px;
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.quadraticCurveTo((from[0] + end[0]) / 2 + ring, (from[1] + end[1]) / 2 + ring, end[0], end[1]);
        ctx.stroke();
      }
    }
  });
  ctx.strokeStyle = INK;

  // Step 5: the crossing. Lamps light up behind the traveller.
  if (crossing > 0) {
    for (let i = 2; i < PANELS; i += 4) {
      const x = LEFT + i * PANEL;
      const on = span(traveller, x - 10, x + 30);
      const y = DECK - sag(x);
      ctx.lineWidth = 1.5 * px;
      ctx.beginPath();
      polyline(ctx, [[x, y], [x, y + 24 * on]]);
      ctx.stroke();
      ctx.fillStyle = YELLOW;
      ctx.beginPath();
      ctx.arc(x, y + 24 * on, 4.5 * on, 0, Math.PI * 2);
      ctx.fill();
    }
    drawTraveller(ctx, px, traveller, DECK - sag(traveller), time, moving);
  }
  ctx.restore();
}

/** The school on the near bank, a company on the far one. Its windows light up on arrival. */
function drawBuildings(ctx: CanvasRenderingContext2D, px: number, crossing: number) {
  ctx.lineWidth = 2 * px;
  ctx.fillStyle = '#ffffff';
  const block = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
  };
  block(-20, DECK, 104, 62, '#ffffff');
  block(-28, DECK + 62, 120, 9, INK);
  for (let i = 0; i < 6; i += 1) block(-10 + i * 16, DECK, 6, 52, PALE);
  // The school's diamond, on the roof
  ctx.save();
  ctx.translate(32, DECK + 96);
  ctx.rotate(Math.PI / 4);
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], i) => {
    ctx.fillStyle = i === 0 ? YELLOW : INK;
    ctx.fillRect(x * 8 - 7, y * 8 - 7, 14, 14);
  });
  ctx.restore();

  const arrived = span(crossing, 0.85, 1);
  block(905, DECK, 78, 176, '#ffffff');
  block(983, DECK, 46, 104, PALE);
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const lit = arrived * 21 > (row * 3 + col * 5) % 21;
      block(914 + col * 22, DECK + 20 + row * 22, 14, 12, lit ? YELLOW : PALE);
    }
  }
}

function drawTraveller(ctx: CanvasRenderingContext2D, px: number, x: number, y: number, time: number, walking: boolean) {
  const stride = walking ? Math.sin(time * 9) * 7 : 3;
  const swing = walking ? Math.sin(time * 9) * 6 : 2;
  ctx.lineWidth = Math.max(4, 3 * px);
  ctx.beginPath();
  polyline(ctx, [[x - stride, y + 2], [x, y + 17], [x + stride, y + 2]]);
  polyline(ctx, [[x, y + 17], [x + 1, y + 32]]);
  polyline(ctx, [[x - swing, y + 21], [x + 1, y + 30], [x + swing, y + 21]]);
  ctx.stroke();
  // Hard hat
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 1, y + 39, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.arc(x + 1, y + 40, 7.5, 0, Math.PI);
  ctx.fill();
  ctx.fillRect(x - 8, y + 39, 20, 2.5);
}
