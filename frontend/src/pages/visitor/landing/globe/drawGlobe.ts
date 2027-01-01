import { GOLD, NAVY } from '../canvas/colors';
import { clamp, mix } from '../canvas/loop';
import { LAND_MASK } from './landMask';

export type Place = [longitude: number, latitude: number];
export const TUNIS: Place = [10.18, 36.8];

const RAD = Math.PI / 180;
type Vector = [number, number, number];

const toVector = ([lon, lat]: Place): Vector => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
];

/** Evenly spread points on land. */
const readLand = (): Vector[] => {
  const bits = atob(LAND_MASK);
  const points: Vector[] = [];
  for (let row = 0; row < 90; row += 1) {
    const lat = 89 - row * 2;
    const count = Math.round(180 * Math.cos(lat * RAD));
    for (let i = 0; i < count; i += 1) {
      const lon = ((i + 0.5) / count) * 360 - 180;
      const cell = row * 180 + Math.floor((lon + 180) / 2);
      if ((bits.charCodeAt(cell >> 3) >> (cell & 7)) & 1) points.push(toVector([lon, lat]));
    }
  }
  return points;
};
let land: Vector[] | null = null;

export interface GlobeState {
  /** The place in the middle of the view. */
  centre: Place;
  zoom: number;
  to: Place;
  /** 0 to 1: how much of the route from Tunis is drawn. */
  route: number;
  time: number;
  labels: { from: string; to: string };
}

export function drawGlobe(ctx: CanvasRenderingContext2D, width: number, height: number, state: GlobeState) {
  land ??= readLand();
  const radius = Math.min(width, height) * 0.44 * state.zoom;
  const cx = width / 2;
  const cy = height / 2;
  const [cosL, sinL] = [Math.cos(state.centre[0] * RAD), Math.sin(state.centre[0] * RAD)];
  const [cosP, sinP] = [Math.cos(state.centre[1] * RAD), Math.sin(state.centre[1] * RAD)];
  const project = ([x, y, z]: Vector): Vector => {
    const side = x * cosL - z * sinL;
    const front = z * cosL + x * sinL;
    return [cx + side * radius, cy - (y * cosP - front * sinP) * radius, front * cosP + y * sinP];
  };

  // Zoomed in, the globe is seen through a round window.
  const window = Math.min(radius, Math.min(width, height) * 0.48);
  ctx.save();
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.arc(cx, cy, window, 0, Math.PI * 2);
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = '#ffffff';
  const dot = Math.max(1.1, radius * 0.0085) / Math.sqrt(state.zoom);
  for (const point of land) {
    const [x, y, z] = project(point);
    if (z < 0.02 || x < -5 || y < -5 || x > width + 5 || y > height + 5) continue;
    const size = dot * (0.45 + z * 0.75);
    ctx.globalAlpha = 0.25 + z * 0.6;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  ctx.restore();

  // Route: along the great circle, higher for longer distances.
  const from = toVector(TUNIS);
  const to = toVector(state.to);
  const angle = Math.acos(clamp(from[0] * to[0] + from[1] * to[1] + from[2] * to[2], -1, 1));
  const lift = 0.06 + angle * 0.28;
  const at = (k: number): Vector => {
    const a = Math.sin((1 - k) * angle) / Math.sin(angle);
    const b = Math.sin(k * angle) / Math.sin(angle);
    const up = 1 + Math.sin(k * Math.PI) * lift;
    return project([0, 1, 2].map((i) => (from[i] * a + to[i] * b) * up) as Vector);
  };
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 48; i += 1) {
    const [x, y] = at((i / 48) * state.route);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  if (state.route >= 1) {
    const [x, y] = at((state.time * 0.35) % 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const pin = (place: Vector, label: string, shown: number) => {
    const [x, y, z] = project(place);
    if (z < 0 || shown <= 0) return;
    ctx.globalAlpha = shown;
    const pulse = (state.time * 0.7) % 1;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2 * (1 - pulse);
    ctx.beginPath();
    ctx.arc(x, y, 6 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "600 16px 'IBM Plex Sans', 'IBM Plex Sans Arabic', sans-serif";
    ctx.textAlign = 'center';
    const above = place === to ? -1 : 1;
    const half = ctx.measureText(label).width / 2 + 9;
    const middle = y + above * 27;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - half, middle - 14, half * 2, 28, 6);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, middle + 1);
    ctx.globalAlpha = 1;
  };
  pin(from, state.labels.from, 1);
  pin(to, state.labels.to, clamp(mix(-4, 1, state.route)));
}
