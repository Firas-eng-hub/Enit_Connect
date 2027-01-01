import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import { approach, clamp, easeInOut, runCanvas } from '../canvas/loop';
import { useReducedMotion } from '../hooks';
import { drawGlobe, type Place } from './drawGlobe';

/** The programs abroad the platform has guides for. `view` is where the globe stops. */
const DESTINATIONS: { id: 'canada' | 'germany' | 'hungary'; place: Place; view: Place; zoom: number }[] = [
  { id: 'canada', place: [-75.7, 45.4], view: [-33, 44], zoom: 1 },
  { id: 'germany', place: [13.4, 52.5], view: [11, 44], zoom: 1.9 },
  { id: 'hungary', place: [19.04, 47.5], view: [14, 42], zoom: 1.9 },
];

/** A globe that turns to the chosen program and draws the way there from Tunis. */
export function ProgramsGlobe() {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState(0);
  const chosen = useRef(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  // Where the globe looks, and how far the visitor has turned it away from that.
  const view = useRef({ lon: 60, lat: 20, zoom: 0.8, route: 0, time: 0, turnLon: 0, turnLat: 0 });
  const still = useReducedMotion();
  const labels = useRef({ from: '', to: '' });

  useEffect(() => {
    chosen.current = active;
    view.current.route = 0;
    labels.current = { from: t('landing.programs.tunis'), to: t(`landing.programs.${DESTINATIONS[active].id}.place`) };
  }, [active, t]);

  useEffect(() => {
    if (!canvas.current) return;
    return runCanvas(canvas.current, (ctx, width, height, dt) => {
      const v = view.current;
      const target = DESTINATIONS[chosen.current];
      if (still) Object.assign(v, { lon: target.view[0], lat: target.view[1], zoom: target.zoom, route: 1 });
      else {
        v.lon = approach(v.lon, target.view[0], 2.4, dt);
        v.lat = approach(v.lat, target.view[1], 2.4, dt);
        v.zoom = approach(v.zoom, target.zoom, 2.4, dt);
        v.time += dt;
        if (Math.abs(v.lon - target.view[0]) < 12) v.route = Math.min(1, v.route + dt / 1.3);
        if (!drag.current) {
          v.turnLon = approach(v.turnLon, 0, 0.9, dt);
          v.turnLat = approach(v.turnLat, 0, 0.9, dt);
        }
      }
      drawGlobe(ctx, width, height, {
        centre: [v.lon + v.turnLon, clamp(v.lat + v.turnLat, -70, 80)],
        zoom: v.zoom,
        to: target.place,
        route: easeInOut(v.route),
        time: v.time,
        labels: labels.current,
      });
    });
  }, [still]);

  const turn = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const v = view.current;
    v.turnLon -= ((event.clientX - drag.current.x) * 0.3) / v.zoom;
    v.turnLat += ((event.clientY - drag.current.y) * 0.3) / v.zoom;
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const release = () => {
    drag.current = null;
  };

  return (
    <section aria-labelledby="programs-heading" className="lp-programs">
      <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:px-8 lg:py-20">
        <div>
          <h2 id="programs-heading" className="lp-heading">{t('landing.programs.title')}</h2>
          <p className="mt-4 max-w-[460px] text-lg text-[#0f1c82]">{t('landing.programs.body')}</p>
          <ul className="mt-8 border-t-2 border-[#0f1c82]">
            {DESTINATIONS.map(({ id }, i) => (
              <li key={id} className="border-b-2 border-[#0f1c82]">
                <button type="button" aria-pressed={i === active} onClick={() => setActive(i)} className={cn('lp-destination', i === active && 'is-active')}>
                  <span className="lp-destination-name">{t(`landing.programs.${id}.country`)}</span>
                  <span className="lp-destination-about">
                    <span>{t(`landing.programs.${id}.about`)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="lp-globe"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={turn}
          onPointerUp={release}
          onPointerCancel={release}        />
      </div>
    </section>
  );
}
