import dns from 'node:dns/promises';
import net from 'node:net';

export interface UrlReferenceSummary {
  url: string;
  title: string | null;
  description?: string | null;
  observedSections: string[];
  observedFeatures: string[];
  error?: string;
}

export interface InspectReferenceUrlsOptions {
  fetchImpl?: typeof fetch;
  dnsLookupImpl?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  timeoutMs?: number;
  maxBytes?: number;
  maxUrls?: number;
  maxRedirects?: number;
}

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_BYTES = 150 * 1024; // 150 KB
const DEFAULT_MAX_URLS = 2;
const DEFAULT_MAX_REDIRECTS = 3;
const USER_AGENT = 'BriefReadyBot/1.0 (+https://briefready.app; reference-inspector)';

const URL_REGEX =
  /\b(?:https?:\/\/[^\s<>"'`]+|www\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*(?:\.[a-zA-Z]{2,})(?:\/[^\s<>"'`]*)?)/gi;

/**
 * Extract up to `maxUrls` unique http(s) URLs from free-form client text.
 * Automatically prepends `https://` to bare `www.` domains.
 */
export function extractReferenceUrls(text: string, maxUrls = DEFAULT_MAX_URLS): string[] {
  if (!text) return [];
  const matches = text.match(URL_REGEX) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?)\]}'"]+$/, '');
    const withProtocol = /^www\./i.test(cleaned) ? `https://${cleaned}` : cleaned;
    try {
      const parsed = new URL(withProtocol);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const normalized = parsed.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      result.push(normalized);
      if (result.length >= maxUrls) break;
    } catch {
      // Ignore malformed URLs
    }
  }

  return result;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

function inIpv4Cidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true if the IPv4 or IPv6 address is private, loopback, link-local,
 * multicast, unspecified, or otherwise unsafe for outbound server-side fetching.
 */
export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  const ipVersion = net.isIP(ip);
  if (ipVersion === 0) return true;

  if (ipVersion === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return (
      inIpv4Cidr(ipInt, '0.0.0.0', 8) || // "This" network
      inIpv4Cidr(ipInt, '10.0.0.0', 8) || // Private RFC1918
      inIpv4Cidr(ipInt, '100.64.0.0', 10) || // CGNAT RFC6598
      inIpv4Cidr(ipInt, '127.0.0.0', 8) || // Loopback
      inIpv4Cidr(ipInt, '169.254.0.0', 16) || // Link-local / Cloud metadata
      inIpv4Cidr(ipInt, '172.16.0.0', 12) || // Private RFC1918
      inIpv4Cidr(ipInt, '192.0.0.0', 24) || // IETF protocol assignments
      inIpv4Cidr(ipInt, '192.0.2.0', 24) || // TEST-NET-1
      inIpv4Cidr(ipInt, '192.168.0.0', 16) || // Private RFC1918
      inIpv4Cidr(ipInt, '198.18.0.0', 15) || // Benchmarking
      inIpv4Cidr(ipInt, '198.51.100.0', 24) || // TEST-NET-2
      inIpv4Cidr(ipInt, '203.0.113.0', 24) || // TEST-NET-3
      inIpv4Cidr(ipInt, '224.0.0.0', 4) || // Multicast
      inIpv4Cidr(ipInt, '240.0.0.0', 4) // Reserved / Broadcast
    );
  }

  // IPv6 checks
  if (ip === '::' || ip === '::1') return true;

  // Handle IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isBlockedIpAddress(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0] ?? '', 16);
      const lo = parseInt(hexParts[1] ?? '', 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpAddress(ipv4);
      }
    }
  }

  // Expand first hextet for prefix checks (fc00::/7, fe80::/10, ff00::/8)
  const firstSegment = ip.split(':')[0] ?? '';
  const firstWord = parseInt(firstSegment || '0', 16);
  if (!Number.isNaN(firstWord)) {
    // fc00::/7 -> 0xfc00 .. 0xfdff
    if ((firstWord & 0xfe00) === 0xfc00) return true;
    // fe80::/10 -> 0xfe80 .. 0xfebf
    if ((firstWord & 0xffc0) === 0xfe80) return true;
    // ff00::/8 -> multicast
    if ((firstWord & 0xff00) === 0xff00) return true;
  }

  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  return false;
}

export async function defaultDnsLookup(hostname: string): Promise<Array<{ address: string; family: number }>> {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => ({ address: r.address, family: r.family }));
}

export async function assertSafeUrl(
  rawUrl: string,
  dnsLookupImpl: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Blocked non-HTTP(S) scheme');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Blocked URL credentials');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(hostname)) {
    throw new Error('Blocked internal hostname');
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error('Blocked private or loopback IP');
    }
    return parsed;
  }

  const records = await dnsLookupImpl(hostname);
  if (!records || records.length === 0) {
    throw new Error('DNS resolution returned no addresses');
  }
  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Blocked private or loopback DNS resolution');
    }
  }

  return parsed;
}

export async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const buf = new Uint8Array(await response.arrayBuffer());
    const sliced = buf.byteLength > maxBytes ? buf.subarray(0, maxBytes) : buf;
    return new TextDecoder('utf-8', { fatal: false }).decode(sliced);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function cleanText(rawHtmlFragment: string): string {
  const withoutTags = rawHtmlFragment.replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

export function parseHtmlReferenceSummary(url: string, html: string): UrlReferenceSummary {
  const sanitized = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');

  const titleMatch = sanitized.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1] ? cleanText(titleMatch[1]).slice(0, 160) || null : null;

  const metaDescriptionMatch =
    sanitized.match(
      /<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:description)["'][^>]*\bcontent\s*=\s*["']([\s\S]*?)["'][^>]*>/i
    ) ??
    sanitized.match(
      /<meta\b[^>]*\bcontent\s*=\s*["']([\s\S]*?)["'][^>]*\b(?:name|property)\s*=\s*["'](?:description|og:description)["'][^>]*>/i
    );
  const description = metaDescriptionMatch?.[1]
    ? cleanText(metaDescriptionMatch[1]).slice(0, 240) || null
    : null;

  const sections: string[] = [];
  const seenSections = new Set<string>();
  const addSection = (raw: string) => {
    const cleaned = cleanText(raw);
    if (!cleaned || cleaned.length < 2 || cleaned.length > 70) return;
    const key = cleaned.toLowerCase();
    if (seenSections.has(key)) return;
    seenSections.add(key);
    sections.push(cleaned);
  };

  // Extract <nav> link labels
  const navRegex = /<nav\b[^>]*>([\s\S]*?)<\/nav>/gi;
  let navMatch: RegExpExecArray | null;
  while ((navMatch = navRegex.exec(sanitized)) !== null) {
    const navBody = navMatch[1] ?? '';
    const linkRegex = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = linkRegex.exec(navBody)) !== null) {
      if (linkMatch[1]) addSection(linkMatch[1]);
      if (sections.length >= 12) break;
    }
    if (sections.length >= 12) break;
  }

  // Extract <h1> and <h2> section headings
  const headingRegex = /<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi;
  let headingMatch: RegExpExecArray | null;
  while ((headingMatch = headingRegex.exec(sanitized)) !== null) {
    if (headingMatch[1]) addSection(headingMatch[1]);
    if (sections.length >= 14) break;
  }

  // Detect visible UI patterns from visible text + form/action cues
  const visibleText = cleanText(sanitized).toLowerCase();
  const hasFormTag = /<form\b/i.test(sanitized);
  const observedFeatures: string[] = [];

  if (/\b(pricing|plans?|per\s+month|\/mo|billing|starter\s+plan|pro\s+plan|enterprise\s+plan)\b/i.test(visibleText)) {
    observedFeatures.push('Pricing table');
  }
  if (/\b(book\s+(?:now|a|an|appointment|demo|call)|booking|schedule|appointments?|calendar|reserve\s+(?:a|now)|time\s+slots?)\b/i.test(visibleText)) {
    observedFeatures.push('Booking / calendar');
  }
  if (
    (hasFormTag && /\b(contact|message|inquiry|enquiry|get\s+in\s+touch|send\s+message|email)\b/i.test(visibleText)) ||
    /\b(contact\s+us|get\s+in\s+touch|send\s+(?:us\s+)?a\s+message|contact\s+form)\b/i.test(visibleText)
  ) {
    observedFeatures.push('Contact form');
  }
  if (/\b(sign\s+in|log\s+in|login|sign\s+up|create\s+account|register|forgot\s+password|member\s+portal)\b/i.test(visibleText)) {
    observedFeatures.push('Login / auth');
  }
  if (/\b(add\s+to\s+cart|shopping\s+cart|view\s+cart|checkout|buy\s+now|my\s+bag|e-?commerce)\b/i.test(visibleText)) {
    observedFeatures.push('E-commerce cart');
  }
  if (/\b(blog|articles?|latest\s+posts|editorial|newsroom|case\s+studies|newsletter)\b/i.test(visibleText)) {
    observedFeatures.push('Blog / CMS');
  }

  return {
    url,
    title,
    description,
    observedSections: sections.slice(0, 12),
    observedFeatures
  };
}

async function inspectSingleUrl(
  rawUrl: string,
  options: Required<
    Pick<InspectReferenceUrlsOptions, 'fetchImpl' | 'dnsLookupImpl' | 'timeoutMs' | 'maxBytes' | 'maxRedirects'>
  >
): Promise<UrlReferenceSummary> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    let currentUrl = await assertSafeUrl(rawUrl, options.dnsLookupImpl);
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount <= options.maxRedirects; redirectCount += 1) {
      response = await options.fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1'
        }
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel().catch(() => undefined);
        if (!location || redirectCount === options.maxRedirects) {
          return {
            url: rawUrl,
            title: null,
            observedSections: [],
            observedFeatures: [],
            error: 'Could not reach URL'
          };
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertSafeUrl(nextUrl, options.dnsLookupImpl);
        continue;
      }

      break;
    }

    if (!response || !response.ok) {
      return {
        url: rawUrl,
        title: null,
        observedSections: [],
        observedFeatures: [],
        error: 'Could not reach URL'
      };
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml') && !contentType.includes('text/plain')) {
      await response.body?.cancel().catch(() => undefined);
      return {
        url: rawUrl,
        title: null,
        observedSections: [],
        observedFeatures: [],
        error: 'Could not reach URL'
      };
    }

    const html = await readLimitedText(response, options.maxBytes);
    return parseHtmlReferenceSummary(rawUrl, html);
  } catch {
    return {
      url: rawUrl,
      title: null,
      observedSections: [],
      observedFeatures: [],
      error: 'Could not reach URL'
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Safely inspect up to 2 http(s) URLs mentioned in client text.
 * Never throws and never fails a chat turn.
 */
export async function inspectReferenceUrls(
  text: string,
  options?: InspectReferenceUrlsOptions
): Promise<UrlReferenceSummary[]> {
  const urls = extractReferenceUrls(text, options?.maxUrls ?? DEFAULT_MAX_URLS);
  if (urls.length === 0) return [];

  const resolvedOptions = {
    fetchImpl: options?.fetchImpl ?? globalThis.fetch,
    dnsLookupImpl: options?.dnsLookupImpl ?? defaultDnsLookup,
    timeoutMs: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxBytes: options?.maxBytes ?? DEFAULT_MAX_BYTES,
    maxRedirects: options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  };

  return Promise.all(urls.map((u) => inspectSingleUrl(u, resolvedOptions)));
}

/**
 * Format inspected URL summaries into clearly delimited LLM-only context blocks.
 * NEVER append this into rawMessage used for substring quote verification.
 */
export function formatInspectedReferenceUrlBlocks(summaries: UrlReferenceSummary[]): string {
  if (summaries.length === 0) return '';
  return summaries
    .map((s) => {
      if (s.error) {
        return `[Inspected Reference URL: ${s.url}]\nStatus: ${s.error} (Do NOT fabricate features from this URL.)`;
      }
      const lines = [`[Inspected Reference URL: ${s.url}]`];
      if (s.title) lines.push(`Title: ${s.title}`);
      if (s.description) lines.push(`Description: ${s.description}`);
      lines.push(
        `Observed Sections: ${s.observedSections.length > 0 ? s.observedSections.join(', ') : 'None detected'}`
      );
      lines.push(
        `Observed Features: ${s.observedFeatures.length > 0 ? s.observedFeatures.join(', ') : 'None detected'}`
      );
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Build grounded "Is this what you want?" quick-tap option pills from inspected URLs.
 */
export function buildUrlReferenceOptionPills(summaries: UrlReferenceSummary[]): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  for (const s of summaries) {
    if (s.error) continue;
    for (const feat of s.observedFeatures) {
      const key = feat.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(feat);
      }
    }
    for (const sec of s.observedSections) {
      const key = sec.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(`${sec} section`);
      }
    }
  }

  if (candidates.length === 0) return [];
  return [...candidates.slice(0, 5), 'Visual style & colors only', 'None of these'];
}
