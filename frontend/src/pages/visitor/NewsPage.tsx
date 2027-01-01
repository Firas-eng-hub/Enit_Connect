import { useState } from 'react';
import { PartnerLogoMarquee } from '@/features/partners';
import { BridgeStory, FinalCta, LandingHero, ProgramsGlobe, type Audience } from './landing';
import { NewsSection } from './news/NewsSection';

/** Visitor landing page (route /visitor/news): the school's disciplines, how it works, programs abroad, news. */
export function NewsPage() {
  const [audience, setAudience] = useState<Audience>('student');
  return (
    <div className="landing">
      <LandingHero audience={audience} onAudienceChange={setAudience} />
      <PartnerLogoMarquee />
      <BridgeStory audience={audience} />
      {audience === 'student' && <ProgramsGlobe />}
      <NewsSection />
      <FinalCta audience={audience} />
    </div>
  );
}
