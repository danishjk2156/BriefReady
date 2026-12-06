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
import { ScrollStory3D } from '@/components/landing/ScrollStory3D';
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
      <ScrollStory3D />
      <ScopeAtlasSection />
      <FeaturesSection />
      <TrustSection />
      <FaqSection />
      <FinalCta />
      <LandingFooter />
    </>
  );
}
