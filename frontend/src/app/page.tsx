import React from 'react';
import { FaqSection } from '@/components/landing/FaqSection';
import { FeaturesSection } from '@/components/landing/FeaturesSection';
import { FinalCta } from '@/components/landing/FinalCta';
import { HeroSection } from '@/components/landing/HeroSection';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { LandingNav } from '@/components/landing/LandingNav';
import { LandingScrollRail } from '@/components/landing/LandingScrollRail';
import { ProblemSection } from '@/components/landing/ProblemSection';
import { ScopeAtlasSection } from '@/components/landing/ScopeAtlasSection';
import { CinematicScopeFlow } from '@/components/landing/CinematicScopeFlow';
import { TrustSection } from '@/components/landing/TrustSection';
import { WorkspaceShowcase } from '@/components/landing/WorkspaceShowcase';

export default function LandingPage() {
  return (
    <>
      <LandingNav />
      <LandingScrollRail />
      <HeroSection />
      <ProblemSection />
      <WorkspaceShowcase />
      <CinematicScopeFlow />
      <ScopeAtlasSection />
      <FeaturesSection />
      <TrustSection />
      <FaqSection />
      <FinalCta />
      <LandingFooter />
    </>
  );
}
