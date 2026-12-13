import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getPool } from '../db/pool.js';
import { defaultAdaptionClient, type StreamingTextRunner, type VisionOcrRunner } from './adaptionClient.js';
import {
  assertSafeUrl,
  defaultDnsLookup,
  extractReferenceUrls,
  readLimitedText
} from './urlReference.service.js';

export interface ExtractionPlan {
  objective: string;
  stance: 'adopt' | 'avoid' | 'clarify_first';
  needsVisual: boolean;
  needsText: boolean;
  subpageHints: string[];
  targetBriefCategory:
    | 'DESIGN'
    | 'FEATURES'
    | 'CONTENT'
    | 'TECHNICAL'
    | 'EXCLUSIONS'
    | 'OPEN_DECISION';
}

export interface UrlFinding {
  id: string;
  label: string;
  summary: string;
  category: 'DESIGN' | 'FEATURES' | 'CONTENT' | 'TECHNICAL' | 'EXCLUSIONS';
  sourceUrl: string;
  evidence: string;
}

export interface UrlReferenceArtifact {
  url: string;
  domain: string;
  pageTitle: string;
  objective: string;
  stance: 'adopt' | 'avoid' | 'clarify_first';
  traversedUrls: string[];
  found: boolean;
  findings: UrlFinding[];
  status: 'scanned' | 'unverified';
  visualSummary?: string | null;
  error?: string;
}

export interface UrlReaderOptions {
  fetchImpl?: typeof fetch;
  dnsLookupImpl?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  llmRunner?: StreamingTextRunner;
  visionRunner?: VisionOcrRunner & {
    extractTextFromImage(input: {
      buffer: Buffer;
      mimeType: string;
      includeVisualStyle?: boolean;
      objective?: string;
    }): Promise<string | { extractedText: string; visualStyleSummary?: string }>;
  };
  screenshotCaptureImpl?: (url: string) => Promise<{ buffer: Buffer; mimeType: string } | null>;
  firecrawlApiKey?: string;
  firecrawlBaseUrl?: string;
  useLlm?: boolean;
  bypassCache?: boolean;
  useDbCache?: boolean;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_COMBINED_TEXT_CHARS = 12_000;
const MAX_CSS_BYTES = 100 * 1024;
const MAX_SCREENSHOT_BYTES = 1024 * 1024; // 1 MB
const MAX_SUBPAGES = 2;
const LANDING_TIMEOUT_MS = 8_000;
const SUBPAGE_TIMEOUT_MS = 5_000;
const FIRECRAWL_TIMEOUT_MS = 10_000;

const EXCLUDED_SUBPAGE_PATH_RE =
  /\/(newsroom|blog|press|careers|legal|privacy|terms|login|signin|sign-in|signup|sign-up|register|cookie)(?:\/|$)/i;

const inMemoryUrlCache = new Map<string, { payload: UrlReferenceArtifact; expiresAtMs: number }>();

export function clearUrlReaderCache(): void {
  inMemoryUrlCache.clear();
}

const extractionPlanSchema = z.object({
  objective: z.string().min(1),
  stance: z.enum(['adopt', 'avoid', 'clarify_first']),
  needsVisual: z.boolean(),
  needsText: z.boolean(),
  subpageHints: z.array(z.string()).max(6).default([]),
  targetBriefCategory: z.enum([
    'DESIGN',
    'FEATURES',
    'CONTENT',
    'TECHNICAL',
    'EXCLUSIONS',
    'OPEN_DECISION'
  ])
});

const urlFindingSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().min(1),
  summary: z.string().min(1),
  category: z.enum(['DESIGN', 'FEATURES', 'CONTENT', 'TECHNICAL', 'EXCLUSIONS']),
  sourceUrl: z.string().min(1),
  evidence: z.string().min(1)
});

const extractionResultSchema = z.object({
  found: z.boolean(),
  findings: z.array(urlFindingSchema).default([])
});

const DEFAULT_FALLBACK_PLAN: ExtractionPlan = {
  objective: 'Identify visual style, color palette, typography, and key homepage sections',
  stance: 'clarify_first',
  needsVisual: true,
  needsText: true,
  subpageHints: [],
  targetBriefCategory: 'OPEN_DECISION'
};

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
    .trim();
}

function buildCacheKey(url: string, message: string): string {
  const normalizedMsg = message.trim().toLowerCase().replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(`${url}::${normalizedMsg}`).digest('hex');
}

async function readCachedArtifact(cacheKey: string, useDbCache: boolean): Promise<UrlReferenceArtifact | null> {
  const now = Date.now();
  const mem = inMemoryUrlCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAtMs > now) return mem.payload;
    inMemoryUrlCache.delete(cacheKey);
  }
  if (!useDbCache || !env.DATABASE_URL) return null;
  try {
    const pool = getPool();
    const res = await pool.query<{ payload: UrlReferenceArtifact }>(
      'SELECT payload FROM url_reference_cache WHERE url_hash = $1 AND expires_at > NOW() LIMIT 1',
      [cacheKey]
    );
    const row = res.rows[0]?.payload;
    if (row) {
      inMemoryUrlCache.set(cacheKey, { payload: row, expiresAtMs: now + CACHE_TTL_MS });
      return row;
    }
  } catch {
    // Graceful fallback when table is not migrated yet
  }
  return null;
}

async function writeCachedArtifact(
  cacheKey: string,
  payload: UrlReferenceArtifact,
  useDbCache: boolean
): Promise<void> {
  const now = Date.now();
  inMemoryUrlCache.set(cacheKey, { payload, expiresAtMs: now + CACHE_TTL_MS });
  if (!useDbCache || !env.DATABASE_URL) return;
  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO url_reference_cache (url_hash, payload, expires_at)
       VALUES ($1, $2::jsonb, NOW() + INTERVAL '24 hours')
       ON CONFLICT (url_hash) DO UPDATE
       SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at`,
      [cacheKey, JSON.stringify(payload)]
    );
  } catch {
    // Graceful fallback
  }
}

export async function planUrlExtraction(
  clientMessage: string,
  url: string,
  options?: { llmRunner?: StreamingTextRunner; useLlm?: boolean }
): Promise<ExtractionPlan> {
  const useLlm = options?.useLlm ?? Boolean(env.ADAPTION_API_KEY || options?.llmRunner);
  if (useLlm) {
    const runner = options?.llmRunner ?? defaultAdaptionClient;
    try {
      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0,
        reasoningEffort: 'none',
        timeoutMs: 8_000,
        systemInstruction: [
          'You plan URL reference extraction for a freelance scoping assistant.',
          'Return ONLY JSON matching:',
          '{"objective":string,"stance":"adopt"|"avoid"|"clarify_first","needsVisual":boolean,"needsText":boolean,"subpageHints":string[],"targetBriefCategory":"DESIGN"|"FEATURES"|"CONTENT"|"TECHNICAL"|"EXCLUSIONS"|"OPEN_DECISION"}',
          '- CRITICAL: "objective" MUST describe ONLY what to inspect on the referenced URL (e.g. "Identify visual style, color palette, typography, and key homepage sections"). NEVER copy the client\'s own unrelated industry or product (like "bakery" or "online ordering") into "objective".',
          '- CRITICAL: Only populate "subpageHints" when the user explicitly asks to inspect a specific page/flow of the referenced site (e.g. "copy the pricing page on stripe.com" -> ["pricing"]). Otherwise set "subpageHints": [].',
          '- stance "avoid": negative reference ("don\'t", "avoid", "no popups", "not cluttered") -> targetBriefCategory "EXCLUSIONS".',
          '- stance "adopt": explicit directive ("use the colors", "take design inspiration from ...", "match tone of voice", "copy checkout and pricing", "import menu/dishes"). For design/color/typography inspiration, set targetBriefCategory "DESIGN" and needsVisual: true.',
          '- stance "clarify_first": vague ("make it like URL", "like stripe.com") -> needsVisual:true, needsText:true, subpageHints:[], targetBriefCategory:"OPEN_DECISION".',
          '- needsVisual: true for colors/layout/vibe/clutter or vague; false when only copy/tone/menu/pricing text is requested.',
          '- needsText: true for copy/tone/menus/pricing/flows/FAQs or vague.'
        ].join('\n'),
        input: `Client message: ${clientMessage}\nURL: ${url}`,
        textFormat: { type: 'json_object' }
      });
      const parsed = extractionPlanSchema.safeParse(JSON.parse(stripJsonFences(raw)));
      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      return { ...DEFAULT_FALLBACK_PLAN };
    }
  }

  return { ...DEFAULT_FALLBACK_PLAN };
}

async function safeFetchBytes(
  rawUrl: string,
  fetchImpl: typeof fetch,
  dnsLookupImpl: (hostname: string) => Promise<Array<{ address: string; family: number }>>,
  timeoutMs: number,
  maxBytes: number
): Promise<{ finalUrl: string; text: string; contentType: string } | null> {
  let currentUrl = await assertSafeUrl(rawUrl, dnsLookupImpl);
  let response: Response | null = null;

  for (let hop = 0; hop <= 3; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'BriefReadyBot/1.0 (+https://briefready.app)',
          accept: 'text/html,text/css,text/plain;q=0.9,*/*;q=0.1'
        }
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => undefined);
      if (!location || hop === 3) return null;
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafeUrl(nextUrl, dnsLookupImpl);
      continue;
    }
    break;
  }

  if (!response || !response.ok) return null;
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  const text = await readLimitedText(response, maxBytes);
  return { finalUrl: currentUrl.toString(), text, contentType };
}

async function safeFetchBinary(
  rawUrl: string,
  fetchImpl: typeof fetch,
  dnsLookupImpl: (hostname: string) => Promise<Array<{ address: string; family: number }>>,
  timeoutMs: number,
  maxBytes: number
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const safeUrl = await assertSafeUrl(rawUrl, dnsLookupImpl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(safeUrl.toString(), { method: 'GET', signal: controller.signal });
    if (!response.ok) return null;
    const arr = new Uint8Array(await response.arrayBuffer());
    if (arr.byteLength > maxBytes) return null;
    const mimeType = (response.headers.get('content-type') ?? 'image/png').split(';')[0]!.trim();
    return { buffer: Buffer.from(arr), mimeType };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractCssTokens(html: string, cssText: string): string {
  const $ = cheerio.load(html);
  const tokens: string[] = [];
  const themeColor = $('meta[name="theme-color"]').attr('content')?.trim();
  if (themeColor) tokens.push(`Theme color: ${themeColor}`);

  const googleFonts: string[] = [];
  $('link[href*="fonts.googleapis.com"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href) googleFonts.push(href);
  });
  if (googleFonts.length > 0) {
    tokens.push(`Google Fonts: ${googleFonts.slice(0, 3).join(', ')}`);
  }

  const combinedCss = `${$('style').text()}\n${cssText}`;
  const customProps = combinedCss.match(/--(?:color|font|bg|brand|surface)[a-z0-9-]*\s*:\s*[^;}\n]+/gi) ?? [];
  if (customProps.length > 0) {
    tokens.push(`CSS variables: ${customProps.slice(0, 12).join('; ')}`);
  }
  const fontFamilies = combinedCss.match(/font-family\s*:\s*[^;}\n]+/gi) ?? [];
  if (fontFamilies.length > 0) {
    tokens.push(`Fonts: ${Array.from(new Set(fontFamilies.map((f) => f.trim()))).slice(0, 5).join('; ')}`);
  }
  const hexColors = Array.from(new Set((combinedCss.match(/#[0-9a-f]{3,8}\b/gi) ?? []).map((c) => c.toLowerCase())));
  if (hexColors.length > 0) {
    tokens.push(`Hex palette: ${hexColors.slice(0, 12).join(', ')}`);
  }
  return tokens.join('\n');
}

function isAllowedSubpageUrl(candidateHref: string, baseOrigin: string, hints: string[]): boolean {
  try {
    const resolved = new URL(candidateHref);
    if (resolved.origin !== baseOrigin) return false;
    const lowerPath = resolved.pathname.toLowerCase();
    if (lowerPath.endsWith('.pdf')) return false;
    const wantsBlogOrNews = hints.some((h) => /\b(blog|news|press|article)\b/i.test(h));
    if (EXCLUDED_SUBPAGE_PATH_RE.test(lowerPath)) {
      if (!wantsBlogOrNews || !/\/(newsroom|blog|press)(?:\/|$)/i.test(lowerPath)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function parseCheerioTextAndLinks(pageUrl: string, html: string, hints: string[] = []) {
  const $ = cheerio.load(html);
  const title = $('title').first().text().trim().replace(/\s+/g, ' ');
  const metaDesc = $('meta[name="description"]').attr('content')?.trim() ?? '';

  const baseOrigin = new URL(pageUrl).origin;
  const candidateLinks: Array<{ href: string; text: string }> = [];
  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href')?.trim() ?? '';
    if (!rawHref || rawHref.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(rawHref)) return;
    try {
      const resolved = new URL(rawHref, pageUrl);
      resolved.hash = '';
      if (!isAllowedSubpageUrl(resolved.toString(), baseOrigin, hints)) return;
      candidateLinks.push({
        href: resolved.toString(),
        text: $(el).text().trim().replace(/\s+/g, ' ')
      });
    } catch {
      // ignore invalid href
    }
  });

  $('script, style, noscript, svg, iframe, [id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i]').remove();

  const headings: string[] = [];
  $('h1, h2, h3').each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, ' ');
    if (t && t.length <= 140) headings.push(t);
  });

  const bodyCopy = $('main, article, section, body')
    .first()
    .text()
    .replace(/\s+/g, ' ')
    .trim();

  const listItems: string[] = [];
  $('li, tr').each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, ' ');
    if (t && t.length >= 4 && t.length <= 160) listItems.push(t);
  });

  const textSummary = [
    title ? `Title: ${title}` : '',
    metaDesc ? `Description: ${metaDesc}` : '',
    headings.length > 0 ? `Headings: ${Array.from(new Set(headings)).slice(0, 15).join(' | ')}` : '',
    listItems.length > 0 ? `Items/Rows: ${Array.from(new Set(listItems)).slice(0, 30).join(' | ')}` : '',
    bodyCopy ? `Copy: ${bodyCopy.slice(0, 4500)}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  return { title, textSummary, candidateLinks };
}

function selectTopSubpages(
  landingUrl: string,
  candidateLinks: Array<{ href: string; text: string }>,
  hints: string[]
): string[] {
  if (hints.length === 0 || candidateLinks.length === 0) return [];
  const baseOrigin = new URL(landingUrl).origin;
  const normalizedHints = hints.map((h) => h.toLowerCase().trim()).filter(Boolean);
  const scored = new Map<string, number>();

  for (const link of candidateLinks) {
    if (link.href === landingUrl) continue;
    if (!isAllowedSubpageUrl(link.href, baseOrigin, hints)) continue;
    const hay = `${new URL(link.href).pathname} ${link.text}`.toLowerCase();
    let score = 0;
    for (const hint of normalizedHints) {
      if (hay.includes(hint)) score += 2;
      for (const word of hint.split(/\s+/)) {
        if (word.length > 2 && hay.includes(word)) score += 1;
      }
    }
    if (score > 0) {
      scored.set(link.href, Math.max(scored.get(link.href) ?? 0, score));
    }
  }

  return Array.from(scored.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SUBPAGES)
    .map(([href]) => href);
}

interface FirecrawlScrapeData {
  markdown?: string;
  links?: string[];
  screenshot?: string;
  metadata?: {
    title?: string;
    sourceURL?: string;
  };
}

async function callFirecrawlScrape(
  targetUrl: string,
  formats: Array<'markdown' | 'links' | 'screenshot'>,
  apiKey: string,
  baseUrl: string,
  fetchImpl: typeof fetch
): Promise<FirecrawlScrapeData | null> {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/v2/scrape`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRECRAWL_TIMEOUT_MS);
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        url: targetUrl,
        formats,
        onlyMainContent: true,
        timeout: FIRECRAWL_TIMEOUT_MS
      })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: FirecrawlScrapeData };
    if (!json.success || !json.data) return null;
    return json.data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function decodeScreenshotToBuffer(
  screenshot: string,
  fetchImpl: typeof fetch,
  dnsLookupImpl: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const dataUriMatch = screenshot.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (dataUriMatch) {
    const buffer = Buffer.from(dataUriMatch[2]!, 'base64');
    if (buffer.byteLength > MAX_SCREENSHOT_BYTES) return null;
    return { buffer, mimeType: dataUriMatch[1]! };
  }
  if (/^https?:\/\//i.test(screenshot)) {
    return safeFetchBinary(screenshot, fetchImpl, dnsLookupImpl, SUBPAGE_TIMEOUT_MS, MAX_SCREENSHOT_BYTES);
  }
  return null;
}

const UNLINKED_BRAND_RE =
  /\b(?:[Ll]ike|[Ss]tyle(?:\s+it)?\s+like|[Ii]nspiration\s+from|[Ii]nspired\s+by|[Ss]imilar\s+to|[Rr]eference|[Mm]atch|[Cc]heckout\s+like)\s+([A-Z][A-Za-z0-9.&-]{1,30})\b/;

export function hasUnlinkedBrandReference(clientMessage: string): boolean {
  return UNLINKED_BRAND_RE.test(clientMessage);
}

export async function resolveUnlinkedBrandUrl(
  clientMessage: string,
  options: UrlReaderOptions = {}
): Promise<string | null> {
  const match = clientMessage.match(UNLINKED_BRAND_RE);
  const brand = match?.[1]?.trim();
  if (!brand) return null;

  const apiKey = (options.firecrawlApiKey ?? env.FIRECRAWL_API_KEY ?? '').trim();
  if (!apiKey) {
    console.warn(
      `[UrlReader] FIRECRAWL_API_KEY is not set; skipping unlinked brand search (/v2/search) for "${brand}".`
    );
    return null;
  }

  const baseUrl = (options.firecrawlBaseUrl ?? env.FIRECRAWL_BASE_URL ?? 'https://api.firecrawl.dev').replace(
    /\/$/,
    ''
  );
  const fetchImpl = options.fetchImpl ?? fetch;
  const dnsLookupImpl = options.dnsLookupImpl ?? defaultDnsLookup;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRECRAWL_TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${baseUrl}/v2/search`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({ query: `${brand} official website`, limit: 3 })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ url?: string }> | { web?: Array<{ url?: string }> };
    };
    const results = Array.isArray(json.data) ? json.data : (json.data?.web ?? []);
    for (const item of results) {
      if (!item.url) continue;
      try {
        const safe = await assertSafeUrl(item.url, dnsLookupImpl);
        return safe.toString();
      } catch {
        // skip unsafe result
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectUrlWithObjective(
  clientMessage: string,
  rawUrlInput: string,
  options: UrlReaderOptions = {}
): Promise<UrlReferenceArtifact> {
  const rawUrl = /^www\./i.test(rawUrlInput.trim()) ? `https://${rawUrlInput.trim()}` : rawUrlInput.trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const dnsLookupImpl = options.dnsLookupImpl ?? defaultDnsLookup;
  const useLlm = options.useLlm ?? Boolean(env.ADAPTION_API_KEY || options.llmRunner);
  const runner = options.llmRunner ?? defaultAdaptionClient;
  const visionRunner = options.visionRunner ?? defaultAdaptionClient;
  const firecrawlApiKey = (options.firecrawlApiKey ?? env.FIRECRAWL_API_KEY ?? '').trim();
  const firecrawlBaseUrl = (
    options.firecrawlBaseUrl ??
    env.FIRECRAWL_BASE_URL ??
    'https://api.firecrawl.dev'
  ).replace(/\/$/, '');

  let domain = rawUrl;
  try {
    domain = new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    // keep rawUrl
  }

  const useDbCache = options.useDbCache ?? (process.env.NODE_ENV !== 'test' && !process.env.VITEST);
  const cacheKey = buildCacheKey(rawUrl, clientMessage);
  if (!options.bypassCache) {
    const cached = await readCachedArtifact(cacheKey, useDbCache);
    if (cached) return cached;
  }

  // Step 1: Plan
  const plan = await planUrlExtraction(clientMessage, rawUrl, {
    llmRunner: options.llmRunner,
    useLlm
  });

  // SSRF gate before calling Firecrawl or direct fetch
  try {
    await assertSafeUrl(rawUrl, dnsLookupImpl);
  } catch (err) {
    return {
      url: rawUrl,
      domain,
      pageTitle: '',
      objective: plan.objective,
      stance: plan.stance,
      traversedUrls: [],
      found: false,
      findings: [],
      status: 'unverified',
      error: err instanceof Error ? err.message : 'Blocked unsafe URL'
    };
  }

  // Step 2: Dynamic Evidence Gatherer (Firecrawl Primary -> Cheerio/CSS Fallback)
  const traversedUrls: string[] = [];
  let pageTitle = '';
  let visualEvidence = '';
  let textEvidence = '';
  let landingHtmlCache: { finalUrl: string; text: string } | null = null;
  let firecrawlSucceeded = false;

  if (firecrawlApiKey && (plan.needsVisual || plan.needsText)) {
    const formats: Array<'markdown' | 'links' | 'screenshot'> = [];
    if (plan.needsText) formats.push('markdown', 'links');
    if (plan.needsVisual) {
      if (!formats.includes('markdown')) formats.push('markdown');
      formats.push('screenshot');
    }
    const fcData = await callFirecrawlScrape(rawUrl, formats, firecrawlApiKey, firecrawlBaseUrl, fetchImpl);
    if (fcData) {
      firecrawlSucceeded = true;
      const finalSourceUrl = fcData.metadata?.sourceURL ?? rawUrl;
      if (!traversedUrls.includes(finalSourceUrl)) traversedUrls.push(finalSourceUrl);
      pageTitle = fcData.metadata?.title ?? '';

      if (plan.needsVisual && fcData.screenshot) {
        try {
          const decoded = await decodeScreenshotToBuffer(fcData.screenshot, fetchImpl, dnsLookupImpl);
          if (decoded) {
            const vis = await visionRunner.extractTextFromImage({
              buffer: decoded.buffer,
              mimeType: decoded.mimeType,
              includeVisualStyle: true,
              objective: plan.objective
            });
            visualEvidence =
              typeof vis === 'string'
                ? vis
                : [vis.visualStyleSummary, vis.extractedText].filter(Boolean).join('\n');
          }
        } catch {
          // Will fall back to CSS if needed
        }
      }

      if (plan.needsText && fcData.markdown) {
        const chunks = [`[Source: ${finalSourceUrl}]\n${fcData.markdown.slice(0, 6000)}`];
        const baseOrigin = new URL(finalSourceUrl).origin;
        const candidateLinks = (fcData.links ?? [])
          .filter((href) => isAllowedSubpageUrl(href, baseOrigin, plan.subpageHints))
          .map((href) => ({ href, text: '' }));
        const subpages = selectTopSubpages(finalSourceUrl, candidateLinks, plan.subpageHints);
        for (const subUrl of subpages) {
          try {
            await assertSafeUrl(subUrl, dnsLookupImpl);
            const subFc = await callFirecrawlScrape(
              subUrl,
              ['markdown'],
              firecrawlApiKey,
              firecrawlBaseUrl,
              fetchImpl
            );
            if (subFc?.markdown) {
              const subSource = subFc.metadata?.sourceURL ?? subUrl;
              if (!traversedUrls.includes(subSource)) traversedUrls.push(subSource);
              chunks.push(`[Source: ${subSource}]\n${subFc.markdown.slice(0, 4000)}`);
            }
          } catch {
            // ignore failed subpage
          }
        }
        textEvidence = chunks.join('\n\n').slice(0, MAX_COMBINED_TEXT_CHARS);
      }
    }
  }

  // Fallback to direct fetch + cheerio + CSS token parser if Firecrawl wasn't used or failed
  if (!firecrawlSucceeded || (plan.needsVisual && !visualEvidence) || (plan.needsText && !textEvidence)) {
    const ensureLandingHtml = async () => {
      if (landingHtmlCache) return landingHtmlCache;
      const res = await safeFetchBytes(rawUrl, fetchImpl, dnsLookupImpl, LANDING_TIMEOUT_MS, 200 * 1024);
      if (!res) return null;
      landingHtmlCache = { finalUrl: res.finalUrl, text: res.text };
      if (!traversedUrls.includes(res.finalUrl)) traversedUrls.push(res.finalUrl);
      return landingHtmlCache;
    };

    const visualPromise = (async () => {
      if (!plan.needsVisual || visualEvidence) return;
      if (options.screenshotCaptureImpl) {
        try {
          const shot = await options.screenshotCaptureImpl(rawUrl);
          if (shot && shot.buffer.byteLength <= MAX_SCREENSHOT_BYTES) {
            const vis = await visionRunner.extractTextFromImage({
              buffer: shot.buffer,
              mimeType: shot.mimeType,
              includeVisualStyle: true,
              objective: plan.objective
            });
            visualEvidence =
              typeof vis === 'string'
                ? vis
                : [vis.visualStyleSummary, vis.extractedText].filter(Boolean).join('\n');
            if (!traversedUrls.includes(rawUrl)) traversedUrls.push(rawUrl);
            return;
          }
        } catch {
          // Fall through to HTML/CSS token fallback
        }
      }

      const htmlRes = await ensureLandingHtml();
      if (!htmlRes) return;
      const $ = cheerio.load(htmlRes.text);
      const stylesheetHref = $('link[rel="stylesheet"][href]').first().attr('href');
      let cssText = '';
      if (stylesheetHref) {
        try {
          const cssUrl = new URL(stylesheetHref, htmlRes.finalUrl).toString();
          const cssRes = await safeFetchBytes(cssUrl, fetchImpl, dnsLookupImpl, SUBPAGE_TIMEOUT_MS, MAX_CSS_BYTES);
          if (cssRes) cssText = cssRes.text;
        } catch {
          // ignore CSS fetch error
        }
      }
      visualEvidence = extractCssTokens(htmlRes.text, cssText);
    })();

    const textPromise = (async () => {
      if (!plan.needsText || textEvidence) return;
      const htmlRes = await ensureLandingHtml();
      if (!htmlRes) return;
      const parsed = parseCheerioTextAndLinks(htmlRes.finalUrl, htmlRes.text, plan.subpageHints);
      if (!pageTitle) pageTitle = parsed.title;
      const chunks = [`[Source: ${htmlRes.finalUrl}]\n${parsed.textSummary}`];

      const subpages = selectTopSubpages(htmlRes.finalUrl, parsed.candidateLinks, plan.subpageHints);
      if (subpages.length > 0) {
        const subResults = await Promise.allSettled(
          subpages.map((subUrl) =>
            safeFetchBytes(subUrl, fetchImpl, dnsLookupImpl, SUBPAGE_TIMEOUT_MS, 150 * 1024)
          )
        );
        for (const sr of subResults) {
          if (sr.status === 'fulfilled' && sr.value) {
            if (!traversedUrls.includes(sr.value.finalUrl)) traversedUrls.push(sr.value.finalUrl);
            const subParsed = parseCheerioTextAndLinks(sr.value.finalUrl, sr.value.text, plan.subpageHints);
            chunks.push(`[Source: ${sr.value.finalUrl}]\n${subParsed.textSummary}`);
          }
        }
      }

      textEvidence = chunks.join('\n\n').slice(0, MAX_COMBINED_TEXT_CHARS);
    })();

    await Promise.allSettled([visualPromise, textPromise]);
  }

  if (!visualEvidence && !textEvidence && traversedUrls.length === 0) {
    return {
      url: rawUrl,
      domain,
      pageTitle: '',
      objective: plan.objective,
      stance: plan.stance,
      traversedUrls: [],
      found: false,
      findings: [],
      status: 'unverified',
      error: 'Could not read URL'
    };
  }

  // Step 3: Objective-Scoped Grounded Extraction
  let found = false;
  let findings: UrlFinding[] = [];

  if (useLlm) {
    try {
      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0,
        reasoningEffort: 'none',
        timeoutMs: 12_000,
        systemInstruction: [
          'Extract ONLY factual findings grounded in the provided visual/text evidence to answer the objective.',
          'HARD RULES:',
          '1. Evaluate [Visual Evidence] and [Text Evidence] independently. Whenever [Visual Evidence] contains real colors, fonts, or layout cues, you MUST emit a clean human-readable DESIGN finding and set "found": true—never return found:false just because the client\'s own industry is absent from the reference site.',
          '2. Nullable by default for missing features: if a specifically requested functional feature/flow is NOT present in either block, do not invent it.',
          '3. Every finding MUST cite an exact sourceUrl from Traversed URLs and a short verbatim evidence quote or direct visual observation.',
          'Return ONLY JSON: {"found":boolean,"findings":[{"label":string,"summary":string,"category":"DESIGN"|"FEATURES"|"CONTENT"|"TECHNICAL"|"EXCLUSIONS","sourceUrl":string,"evidence":string}]}'
        ].join('\n'),
        input: [
          `Objective: ${plan.objective}`,
          `Stance: ${plan.stance}`,
          `Target Category: ${plan.targetBriefCategory}`,
          `Traversed URLs: ${traversedUrls.join(', ')}`,
          visualEvidence ? `\n[Visual Evidence]\n${visualEvidence}` : '',
          textEvidence ? `\n[Text Evidence]\n${textEvidence}` : ''
        ]
          .filter(Boolean)
          .join('\n'),
        textFormat: { type: 'json_object' }
      });

      const parsed = extractionResultSchema.safeParse(JSON.parse(stripJsonFences(raw)));
      if (parsed.success) {
        found = parsed.data.found && parsed.data.findings.length > 0;
        findings = parsed.data.findings.map((f, idx) => ({
          id: f.id ?? `urlf_${idx + 1}`,
          label: f.label,
          summary: f.summary,
          category: f.category,
          sourceUrl: f.sourceUrl,
          evidence: f.evidence
        }));
      }
    } catch {
      // Fall through to deterministic safety net
    }
  } else {
    if (visualEvidence) {
      findings.push({
        id: 'urlf_visual',
        label: 'Design style',
        summary: visualEvidence.split('\n').slice(0, 3).join('; ').slice(0, 220),
        category: plan.stance === 'avoid' ? 'EXCLUSIONS' : 'DESIGN',
        sourceUrl: traversedUrls[0] ?? rawUrl,
        evidence: visualEvidence.slice(0, 140)
      });
    }
    if (textEvidence) {
      findings.push({
        id: 'urlf_text',
        label: pageTitle || 'Page content & sections',
        summary: textEvidence.split('\n').slice(0, 3).join('; ').slice(0, 220),
        category: plan.targetBriefCategory === 'EXCLUSIONS' ? 'EXCLUSIONS' : 'CONTENT',
        sourceUrl: traversedUrls[0] ?? rawUrl,
        evidence: textEvidence.slice(0, 140)
      });
    }
    found = findings.length > 0;
  }

  // Deterministic TypeScript Safety Net: never drop non-empty visualEvidence to found: false
  if (findings.length === 0 && visualEvidence.trim().length > 0) {
    findings.push({
      id: 'urlf_design_fallback',
      label: 'Design style',
      summary: visualEvidence.split('\n').slice(0, 3).join('; ').slice(0, 220),
      category: plan.stance === 'avoid' ? 'EXCLUSIONS' : 'DESIGN',
      sourceUrl: traversedUrls[0] ?? rawUrl,
      evidence: visualEvidence.slice(0, 140)
    });
    found = true;
  }

  const artifact: UrlReferenceArtifact = {
    url: rawUrl,
    domain,
    pageTitle,
    objective: plan.objective,
    stance: plan.stance,
    traversedUrls,
    found,
    findings,
    status: 'scanned',
    visualSummary: visualEvidence ? visualEvidence.slice(0, 300) : null
  };

  await writeCachedArtifact(cacheKey, artifact, useDbCache);
  return artifact;
}

export async function inspectMessageUrlsWithObjective(
  clientMessage: string,
  options: UrlReaderOptions = {}
): Promise<UrlReferenceArtifact[]> {
  let urls = extractReferenceUrls(clientMessage);
  if (urls.length === 0) {
    const resolved = await resolveUnlinkedBrandUrl(clientMessage, options);
    if (resolved) urls = [resolved];
  }
  if (urls.length === 0) return [];
  return Promise.all(urls.map((u) => inspectUrlWithObjective(clientMessage, u, options)));
}
