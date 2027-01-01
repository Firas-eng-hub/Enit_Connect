import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pause, Play } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { REGISTER_LINK, type Audience } from './audience';
import { AudienceSwitch } from './AudienceSwitch';
import { useInView, useReducedMotion } from './hooks';
import { StructureScene } from './structure/StructureScene';

/** ENIT's engineering programmes. Each has a structure in structure/models.ts. */
const DISCIPLINES = ['civil', 'mechanical', 'electrical', 'telecom', 'computing', 'hydraulic', 'industrial'] as const;

interface LandingHeroProps {
  audience: Audience;
  onAudienceChange: (next: Audience) => void;
}

/**
 * The structure of one discipline takes itself apart and becomes the next. It goes round by
 * itself until the visitor picks a discipline or pauses it; it can be dragged to look around.
 */
export function LandingHero({ audience, onAudienceChange }: LandingHeroProps) {
  const { t, i18n } = useTranslation();
  const section = useRef<HTMLElement>(null);
  const inView = useInView(section, { threshold: 0.3 });
  const still = useReducedMotion();
  const [active, setActive] = useState(0);
  const [touring, setTouring] = useState(true);
  const [paused, setPaused] = useState(false);
  const base = `landing.hero.${audience}`;
  const rtl = i18n.dir() === 'rtl';

  // Beside the text on wide screens, under it on narrow ones.
  const place = useCallback(
    (width: number, height: number) =>
      width >= 1024
        ? { x: width * (rtl ? 0.28 : 0.72), y: height * 0.49, size: Math.min(width * 0.145, height * 0.26) }
        : { x: width / 2, y: height * 0.7, size: Math.min(width * 0.2, height * 0.105) },
    [rtl]
  );

  return (
    <section ref={section} className="lp-hero">
      <StructureScene model={DISCIPLINES[active]} place={place} paused={paused} className="lp-hero-canvas" />

      <div className="lp-hero-copy mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <AudienceSwitch value={audience} onChange={onAudienceChange} />
        {/* Keyed so the copy rises in again whenever the audience changes. */}
        <div key={audience} className="max-w-[620px]">
          <h1 className="lp-display mt-6">
            {t(`${base}.title`).split('\n').map((line, i) => (
              <span key={line} className="lp-line">
                <span style={{ animationDelay: `${i * 110}ms` }}>{line} </span>
              </span>
            ))}
          </h1>
          <p className="lp-rise mt-5 max-w-[430px] text-lg text-white/85">{t(`${base}.body`)}</p>
          <Link to={REGISTER_LINK[audience]} className="lp-btn lp-btn--yellow lp-rise mt-7">
            {t(`${base}.cta`)}
          </Link>
        </div>
      </div>

      <div className="lp-hero-bar mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <p className="text-white/85" aria-live={touring ? 'off' : 'polite'}>
            {t(`landing.disciplines.${DISCIPLINES[active]}.about`)}
          </p>
          {!still && (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={t(paused ? 'landing.play' : 'landing.pause')}
              className="lp-round shrink-0"
            >
              {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            </button>
          )}
        </div>
        <ul className="lp-disciplines scrollbar-hide" aria-label={t('landing.disciplines.label')}>
          {DISCIPLINES.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={i === active}
                onClick={() => {
                  setActive(i);
                  setTouring(false);
                }}
                className={cn('lp-discipline', i === active && 'is-active')}
              >
                {i === active && touring && !still && (
                  <span
                    aria-hidden="true"
                    className="lp-discipline-timer"
                    style={{ animationPlayState: inView && !paused ? 'running' : 'paused' }}
                    onAnimationEnd={() => setActive((i + 1) % DISCIPLINES.length)}
                  />
                )}
                {t(`landing.disciplines.${id}.name`)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
