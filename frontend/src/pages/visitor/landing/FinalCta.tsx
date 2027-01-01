import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { REGISTER_LINK, type Audience } from './audience';
import { useInView } from './hooks';
import { StructureScene } from './structure/StructureScene';

const place = (width: number, height: number) => ({ x: width / 2, y: height / 2, size: Math.min(width, height) * 0.24 });

/** The loose lines of the page come together as the school's diamond. */
export function FinalCta({ audience }: { audience: Audience }) {
  const { t } = useTranslation();
  const section = useRef<HTMLElement>(null);
  const seen = useInView(section, { once: true, threshold: 0.35 });
  return (
    <section ref={section} aria-labelledby="final-cta-heading" className="lp-final">
      <div className="mx-auto grid max-w-[1200px] items-center px-4 sm:px-6 md:grid-cols-2 lg:px-8">
        <div className="pt-16 md:py-24">
          <h2 id="final-cta-heading" className="lp-heading lp-heading--light">{t(`landing.final.${audience}.title`)}</h2>
          <p className="mt-4 max-w-[440px] text-lg text-white/85">{t(`landing.final.${audience}.body`)}</p>
          <Link to={REGISTER_LINK[audience]} className="lp-btn lp-btn--yellow mt-8">{t(`landing.hero.${audience}.cta`)}</Link>
        </div>
        <StructureScene model="emblem" place={place} ready={seen} className="lp-final-canvas" />
      </div>
    </section>
  );
}
