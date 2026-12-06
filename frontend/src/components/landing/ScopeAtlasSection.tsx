'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { Button } from '@/components/ui/Button';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { apiClient } from '@/lib/apiClient';
import { briefToAtlas } from '@/lib/atlas/briefToAtlas';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import { applyAnswer } from '@/lib/atlas/transform';
import type { AtlasGraph } from '@/lib/atlas/types';
import { IllustrativeTag, LandingSection, SectionHeading } from '@/components/landing/LandingSection';
import type { BriefDetail } from '@/types/brief';

const PRESET_PROMPTS = [
  'Need a modern portfolio website ASAP with five pages and a contact form.',
  'We need an iOS and Android app for pet sitters with user login, sitter profiles, messaging and Stripe payments. Tight budget around $8k, make it scalable like Airbnb.',
  'Simple e-commerce website for 25 handmade candle products with UPI payment and mobile-friendly layout before Dec 20.',
];

export function ScopeAtlasSection() {
  const [graph, setGraph] = useState<AtlasGraph>(buildSampleAtlas);
  const [prompt, setPrompt] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveBrief, setLiveBrief] = useState<BriefDetail | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    apiClient
      .checkHealth()
      .then((res) => {
        if (active) setBackendOnline(res?.status === 'ok');
      })
      .catch(() => {
        if (active) setBackendOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const buildLiveAtlas = async (textOverride?: string) => {
    const message = (textOverride ?? prompt).trim();
    if (message.length < 10) {
      setError('Enter at least 10 characters of a client request to generate a live 3D Scope Atlas.');
      return;
    }
    setIsBuilding(true);
    setError(null);
    try {
      const brief = await apiClient.createAudit({
        rawMessage: message,
        sourceLanguage: 'auto',
        outputLanguage: 'en',
        inputMethod: textOverride ? 'sample' : 'paste',
      });
      setLiveBrief(brief);
      setGraph(briefToAtlas(brief));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build 3D Scope Atlas right now.');
    } finally {
      setIsBuilding(false);
    }
  };

  const resetToSample = () => {
    setLiveBrief(null);
    setGraph(buildSampleAtlas());
    setError(null);
  };

  return (
    <LandingSection id="scope-atlas" tone="surface">
      <SectionHeading
        title="See the project before you build it."
        lead="Inspired by prompt-to-3D workspaces and visual graph explorers: type any client request below to generate a live, interactive 3D Scope Atlas — complete with search, status filters, dependency links, and Timeline view."
      />

      {/* Prompt -> Live Editable 3D Scope bar */}
      <div className="mt-8 rounded-[16px] border border-[#3B2C26] bg-[#171311] p-4 text-[#F4EFE8] shadow-[0_14px_34px_rgba(23,19,17,0.18)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5A18D]">
            <span
              className={`h-2 w-2 rounded-full ${backendOnline ? 'bg-[#D8DC79]' : 'bg-[#7A6E68]'}`}
              aria-hidden="true"
            />
            {backendOnline
              ? 'Prompt-to-3D Scope Generator · Live AI connected'
              : 'Prompt-to-3D Scope Generator · Sample preview'}
          </p>
          {liveBrief ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#D8DC79]/40 bg-[#D8DC79]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#D8DC79]">
                LIVE BRIEF · {liveBrief.readinessScore}% READY
              </span>
              <Link
                href="/workspace/new"
                onClick={() => {
                  try {
                    if (prompt.trim()) {
                      window.sessionStorage.setItem('briefready_starter_prompt', prompt.trim());
                    }
                  } catch {
                    // ignore storage failures
                  }
                }}
                className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
              >
                Open Full Workspace
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={resetToSample}
                className="inline-flex items-center gap-1 rounded-full border border-[#3B2C26] px-2.5 py-1 text-xs text-[#BFB0A6] hover:text-[#F4EFE8]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            </div>
          ) : (
            <IllustrativeTag>Showing sample graph until you generate</IllustrativeTag>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void buildLiveAtlas();
          }}
          className="mt-3 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            dir="auto"
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (error) setError(null);
            }}
            placeholder='Try: "Build a modern bakery website ASAP with 5 pages and online menu..."'
            aria-label="Client project request for live 3D Scope Atlas"
            className="h-11 flex-1 rounded-[10px] border border-[#3D2E27] bg-[#271C18] px-3.5 text-sm text-[#F4EFE8] placeholder:text-[#9D8D82] focus:border-[#F05A36] focus:outline-none"
          />
          <Button type="submit" variant="appPrimary" size="md" isLoading={isBuilding}>
            Build Live 3D Scope
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#A8988E]">
            Try one:
          </span>
          {PRESET_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setPrompt(sample);
                void buildLiveAtlas(sample);
              }}
              className="max-w-full truncate rounded-full border border-[#3D2E27] bg-[#271C18] px-3 py-1 text-xs text-[#D5C8BF] transition-colors hover:border-[#E5A18D] hover:text-[#F4EFE8]"
            >
              {sample.length > 54 ? `${sample.slice(0, 54)}…` : sample}
            </button>
          ))}
        </div>

        {error ? (
          <p role="alert" className="mt-2.5 text-xs font-medium text-[#F2A493]">
            {error}
          </p>
        ) : null}
      </div>

      <ScrollDepthStage className="mt-6">
        <LazyAtlas
          graph={graph}
          variant="section"
          badge={liveBrief ? `Live 3D Atlas · ${liveBrief.title}` : 'Sample 3D Atlas'}
          onAnswer={
            liveBrief
              ? undefined
              : (questionId, answer) => setGraph((g) => applyAnswer(g, questionId, answer))
          }
        />
      </ScrollDepthStage>

      <p className="mt-4 max-w-3xl text-sm text-[var(--text-secondary)]">
        Drag to orbit in 3D, click any node to inspect verbatim quotes &amp; connected dependencies,
        or use the search bar and status filters above. Switch cleanly between 3D Atlas, List, and
        Timeline views at any time.
      </p>
    </LandingSection>
  );
}
