import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import type { Audience } from '../audience';
import { approach, clamp, runCanvas } from '../canvas/loop';
import { useReducedMotion } from '../hooks';
import { STEP_STARTS, bridgeCamera, drawBridge } from './drawBridge';

const STEPS: Record<Audience, readonly string[]> = {
  student: ['profile', 'offers', 'apply', 'interview', 'job'],
  company: ['account', 'publish', 'receive', 'interview', 'hire'],
};
const stepAt = (progress: number) => STEP_STARTS.filter((start) => progress >= start).length - 1;

/**
 * Scrolling builds a bridge from the school to a company, one part for each step on the
 * platform. The finished deck gives way under the pointer and springs back.
 */
export function BridgeStory({ audience }: { audience: Audience }) {
  const { t, i18n } = useTranslation();
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const built = useRef(0);
  const pressing = useRef<number | null>(null);
  const still = useReducedMotion();
  const [step, setStep] = useState(0);
  const rtl = i18n.dir() === 'rtl';
  const steps = STEPS[audience];

  useEffect(() => {
    const element = section.current;
    if (!canvas.current || !element) return;
    const spring = { x: 500, y: 0, speed: 0 };
    let time = 0;
    return runCanvas(canvas.current, (ctx, width, height, dt) => {
      const box = element.getBoundingClientRect();
      const target = still ? 1 : clamp(-box.top / Math.max(1, box.height - window.innerHeight));
      built.current = still ? 1 : approach(built.current, target, 7, dt);
      if (!still) {
        time += dt;
        setStep(stepAt(target));
      }
      const pressed = pressing.current !== null && built.current > STEP_STARTS[4];
      if (pressed && pressing.current !== null) spring.x = approach(spring.x, pressing.current, 14, dt);
      // Underdamped, so the deck swings a few times when it is let go.
      spring.speed += ((pressed ? 26 : 0) - spring.y) * 150 * dt - spring.speed * 4.5 * dt;
      spring.y += spring.speed * dt;
      drawBridge(ctx, width, height, { progress: built.current, time, pressX: spring.x, press: spring.y, rtl });
    });
  }, [rtl, still]);

  const press = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const { scale, left } = bridgeCamera(box.width, box.height, built.current);
    const x = event.clientX - box.left;
    pressing.current = left + (rtl ? box.width - x : x) / scale;
  };
  const release = () => {
    pressing.current = null;
  };

  const goTo = (index: number) => {
    const element = section.current;
    if (!element) return;
    const travel = element.offsetHeight - window.innerHeight;
    const end = STEP_STARTS[index + 1] ?? 1.02;
    window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top + travel * (end - 0.02), behavior: 'smooth' });
  };

  return (
    <section ref={section} aria-labelledby="bridge-heading" className={cn('lp-bridge', still && 'is-still')}>
      <div className="lp-bridge-stage">
        <div className="lp-bridge-copy mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <h2 id="bridge-heading" className="lp-heading">{t(`landing.bridge.${audience}.title`)}</h2>
          <ol className="lp-steps">
            {steps.map((id, i) => (
              <li key={`${audience}-${id}`} className={cn('lp-step', (still || i === step) && 'is-active', i < step && 'is-past')}>
                <h3 className="text-xl font-semibold text-[#0f1c82] sm:text-2xl">{t(`landing.bridge.${audience}.${id}.title`)}</h3>
                <p className="mt-2 max-w-[520px] text-lg text-body">{t(`landing.bridge.${audience}.${id}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="lp-bridge-canvas"
          onPointerMove={press}
          onPointerDown={press}
          onPointerLeave={release}
          onPointerCancel={release}
        />
        {!still && (
          <nav aria-label={t('landing.bridge.nav')} className="mx-auto w-full max-w-[1200px] px-4 pb-5 sm:px-6 lg:px-8">
            <ol className="grid grid-cols-5 gap-2">
              {steps.map((id, i) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={i === step ? 'step' : undefined}
                    className={cn('lp-step-link', i <= step && 'is-done')}
                  >
                    <span className="sr-only sm:not-sr-only">{t(`landing.bridge.${audience}.${id}.short`)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}
      </div>
    </section>
  );
}
