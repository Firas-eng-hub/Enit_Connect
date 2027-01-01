import { useEffect, useRef } from 'react';
import { GOLD } from '../canvas/colors';
import { useReducedMotion } from '../hooks';
import { StructureEngine, type StructureOptions } from './engine';
import type { ModelId } from './models';

interface StructureSceneProps {
  /** The first model shows as loose parts that assemble as soon as the scene starts. */
  model: ModelId;
  place: StructureOptions['place'];
  paused?: boolean;
  /** Wait with the first assembly until this is true. */
  ready?: boolean;
  className?: string;
}

const LINE = '#ffffff';

export function StructureScene({ model, place, paused = false, ready = true, className }: StructureSceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<StructureEngine | null>(null);
  const still = useReducedMotion();

  useEffect(() => {
    if (!canvas.current) return;
    const created = new StructureEngine(canvas.current, 'parts', { line: LINE, accent: GOLD, place, still });
    engine.current = created;
    return () => created.destroy();
  }, [place, still]);

  useEffect(() => {
    if (engine.current) engine.current.paused = paused;
  }, [paused, place, still]);

  useEffect(() => {
    if (ready || still) engine.current?.show(model);
  }, [model, ready, place, still]);

  return <canvas ref={canvas} aria-hidden="true" className={className} />;
}
