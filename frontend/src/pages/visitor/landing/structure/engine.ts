import { approach, clamp, easeInOut, mix, runCanvas, span } from '../canvas/loop';
import { LINE_COUNT, LIT, type Model, type Point } from './kit';
import { getModel, type ModelId } from './models';

const VALUES = LINE_COUNT * 6;
const DEPTHS = 4;
const REBUILD_SECONDS = 1.9;
const CAMERA = 6;
const REACH = 130; // px around the pointer where lines give way
/** How long each line waits before it leaves (0 to 1) and which way round it goes. */
const WAIT = Float32Array.from({ length: LINE_COUNT }, (_, i) => ((i * 0.618034) % 1) * 0.6 + (i / LINE_COUNT) * 0.4);

export interface StructureOptions {
  line: string;
  accent: string;
  /** Centre of the model as a share of the canvas, and its size. */
  place: (width: number, height: number) => { x: number; y: number; size: number };
  /** Show finished models without movement. */
  still: boolean;
}

/** Draws one model, and rebuilds it into another line by line. */
export class StructureEngine {
  paused = false;
  private model: Model;
  private readonly from = new Float32Array(VALUES);
  private readonly to = new Float32Array(VALUES);
  private readonly now = new Float32Array(VALUES);
  private readonly screen = new Float32Array(LINE_COUNT * 4);
  private readonly depth = new Uint8Array(LINE_COUNT);
  private progress = 1;
  private time = 0;
  private view: { yaw: number; pitch: number; scale: number };
  private spin = { yaw: 0, pitch: 0, speed: 0 };
  private drag: { x: number; y: number } | null = null;
  private pointer = { x: 0, y: 0, force: 0, over: false };
  private readonly stop: () => void;
  private readonly canvas: HTMLCanvasElement;
  private readonly options: StructureOptions;

  constructor(canvas: HTMLCanvasElement, first: ModelId, options: StructureOptions) {
    this.canvas = canvas;
    this.options = options;
    this.model = getModel(first);
    this.view = { yaw: this.model.yaw, pitch: this.model.pitch, scale: this.model.scale };
    this.now.set(this.model.lines);
    this.stop = runCanvas(canvas, (ctx, width, height, dt) => this.draw(ctx, width, height, dt));
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  show(id: ModelId) {
    const next = getModel(id);
    if (next === this.model) return;
    this.model = next;
    this.from.set(this.now);
    this.progress = this.options.still ? 1 : 0;
  }

  destroy() {
    this.stop();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }

  private readonly onDown = (event: PointerEvent) => {
    this.drag = { x: event.clientX, y: event.clientY };
  };

  private readonly onMove = (event: PointerEvent) => {
    const box = this.canvas.getBoundingClientRect();
    this.pointer.x = event.clientX - box.left;
    this.pointer.y = event.clientY - box.top;
    // A finger scrolls the page; only a mouse bends the lines.
    this.pointer.over =
      event.pointerType === 'mouse' &&
      this.pointer.x >= 0 && this.pointer.x <= box.width && this.pointer.y >= 0 && this.pointer.y <= box.height;
    if (!this.drag) return;
    const dx = event.clientX - this.drag.x;
    this.spin.yaw += dx * 0.007;
    this.spin.speed = dx * 0.25;
    this.spin.pitch = clamp(this.spin.pitch + (event.clientY - this.drag.y) * 0.004, -0.5, 0.7);
    this.drag = { x: event.clientX, y: event.clientY };
  };

  private readonly onUp = () => {
    this.drag = null;
  };

  private draw(ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) {
    const { still } = this.options;
    if (!this.paused && !still) this.time += dt;
    this.progress = Math.min(1, this.progress + dt / REBUILD_SECONDS);
    if (!this.drag) {
      this.spin.yaw += this.spin.speed * dt;
      this.spin.speed = approach(this.spin.speed, 0, 2.5, dt);
      this.spin.pitch = approach(this.spin.pitch, 0, 0.6, dt);
    }
    this.pointer.force = approach(this.pointer.force, this.pointer.over && !this.drag && !still ? 1 : 0, 6, dt);
    for (const key of ['yaw', 'pitch', 'scale'] as const) this.view[key] = approach(this.view[key], this.model[key], 2.2, dt);

    this.pose();
    this.project(width, height);
    this.paint(ctx);
  }

  /** Where every line is now, between the old structure and the new one. */
  private pose() {
    const { lines, parts, move } = this.model;
    const p: Point = [0, 0, 0];
    for (let i = 0; i < LINE_COUNT * 2; i += 1) {
      const at = i * 3;
      p[0] = lines[at];
      p[1] = lines[at + 1];
      p[2] = lines[at + 2];
      move?.(parts[i >> 1], p, this.time);
      this.to.set(p, at);
    }
    if (this.progress >= 1) {
      this.now.set(this.to);
      return;
    }
    for (let i = 0; i < LINE_COUNT; i += 1) {
      const k = easeInOut(span(this.progress, WAIT[i] * 0.45, WAIT[i] * 0.45 + 0.55));
      const out = Math.sin(k * Math.PI) * (0.25 + WAIT[i] * 0.55);
      const c = Math.cos(out * 1.6);
      const s = Math.sin(out * 1.6);
      for (let end = i * 6; end < i * 6 + 6; end += 3) {
        const x = mix(this.from[end], this.to[end], k) * (1 + out);
        const z = mix(this.from[end + 2], this.to[end + 2], k) * (1 + out);
        this.now[end] = x * c - z * s;
        this.now[end + 1] = mix(this.from[end + 1], this.to[end + 1], k) * (1 + out * 0.7);
        this.now[end + 2] = x * s + z * c;
      }
    }
  }

  private project(width: number, height: number) {
    const { x: cx, y: cy, size } = this.options.place(width, height);
    const yaw = this.view.yaw + this.spin.yaw + Math.sin(this.time * 0.25) * 0.28;
    const pitch = this.view.pitch + this.spin.pitch;
    const [cosY, sinY, cosP, sinP] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const unit = size * this.view.scale * CAMERA;
    for (let i = 0; i < LINE_COUNT; i += 1) {
      let far = 0;
      for (let end = 0; end < 2; end += 1) {
        const at = i * 6 + end * 3;
        const x = this.now[at] * cosY + this.now[at + 2] * sinY;
        const back = this.now[at + 2] * cosY - this.now[at] * sinY;
        const y = this.now[at + 1] * cosP - back * sinP;
        const z = back * cosP + this.now[at + 1] * sinP;
        const k = unit / Math.max(1, CAMERA - z);
        let sx = cx + x * k;
        let sy = cy - y * k;
        const dx = sx - this.pointer.x;
        const dy = sy - this.pointer.y;
        const away = Math.hypot(dx, dy);
        if (this.pointer.force > 0.01 && away < REACH && away > 0) {
          const push = (1 - away / REACH) ** 2 * 46 * this.pointer.force;
          sx += (dx / away) * push;
          sy += (dy / away) * push;
        }
        this.screen[i * 4 + end * 2] = sx;
        this.screen[i * 4 + end * 2 + 1] = sy;
        far += z;
      }
      this.depth[i] = clamp(Math.floor(((far / 2 + 1.5) / 3) * DEPTHS), 0, DEPTHS - 1);
    }
  }

  private paint(ctx: CanvasRenderingContext2D) {
    const { flow } = this.model;
    const lit: number[] = [];
    const draw = (i: number) => {
      const at = i * 4;
      ctx.moveTo(this.screen[at], this.screen[at + 1]);
      ctx.lineTo(this.screen[at + 2], this.screen[at + 3]);
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.options.line;
    for (let level = 0; level < DEPTHS; level += 1) {
      ctx.beginPath();
      for (let i = 0; i < LINE_COUNT; i += 1) {
        if (this.depth[i] !== level) continue;
        const travelling = flow[i] >= 0 && flow[i] <= 1 && (this.time * 0.22 - flow[i] + 2) % 1 < 0.14;
        if (flow[i] === LIT || travelling) lit.push(i);
        else draw(i);
      }
      ctx.globalAlpha = 0.28 + (level / (DEPTHS - 1)) * 0.62;
      ctx.lineWidth = 0.9 + level * 0.25;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = this.options.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    lit.forEach(draw);
    ctx.stroke();
  }
}
