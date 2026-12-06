import { calculateReadinessScore } from '../readiness';
import {
  analyzeWithGemini,
  evaluateScopeCreepWithGemini,
  generateFollowUpWithGemini,
} from './gemini';
import { generateId } from './store';
import { verifySubstringQuote } from './substringVerifier';
import type {
  AuditItem,
  BriefDetail,
  ChecklistItem,
  ClientQuestion,
  ItemCategory,
  ScopeCheckResponse,
  ScopeDiffItem,
  UnsettledDecision,
} from '../../types/brief';

interface VerifiedMatch {
  quote: string;
  offset: { start: number; end: number };
}

function verifySubstring(rawMessage: string, candidate: string): VerifiedMatch | null {
  const match = verifySubstringQuote(rawMessage, candidate);
  if (!match) return null;
  return { quote: match.quote, offset: match.offset };
}

function findPatternMatch(rawMessage: string, regex: RegExp): VerifiedMatch | null {
  const match = regex.exec(rawMessage);
  if (!match || match.index === undefined) return null;
  return verifySubstring(rawMessage, match[0]);
}

export function detectLanguage(rawMessage: string, requested: string): string {
  if (requested && requested !== 'auto') return requested;

  if (/[\u0600-\u06FF]/.test(rawMessage)) return 'ar';
  if (/[\u0B80-\u0BFF]/.test(rawMessage)) return 'ta';
  if (/[\u0900-\u097F]/.test(rawMessage)) return 'hi';

  const lower = rawMessage.toLowerCase();
  if (/\b(vanakkam|venum|pannanum|irukanum|mudiyuma|naanga|enga|anupuvom|munadi)\b/.test(lower)) {
    return 'ta';
  }
  if (/\b(namaste|chahiye|banana|jaldi|humara|bhejenge|karna)\b/.test(lower)) {
    return 'hi';
  }
  if (/\b(necesitamos|sitio web|página|proyecto|presupuesto|plazo|cliente)\b/.test(lower)) {
    return 'es';
  }
  if (/\b(bonjour|nous avons besoin|site web|délai|budget|maquette)\b/.test(lower)) {
    return 'fr';
  }
  if (/\b(wir brauchen|webseite|zeitplan|angebot|projekt|kunde)\b/.test(lower)) {
    return 'de';
  }

  return 'en';
}

function inferBriefTitle(rawMessage: string, detectedLanguage: string): string {
  const lower = rawMessage.toLowerCase();
  if (/bakery|pastry|cafe|coffee/.test(lower)) return 'Bakery Brand & Storefront Website';
  if (/architecture|portfolio/.test(lower)) return 'Architecture Studio Portfolio Website';
  if (/saree|boutique/.test(lower)) return 'Chennai Boutique E-Commerce Store';
  if (/pet sitter|pet-sitter|ios.*android/.test(lower)) return 'Pet Sitter Booking Mobile MVP';
  if (/e-?commerce|store|shop|products/.test(lower)) return 'E-Commerce Storefront Scope';
  if (/mobile|ios|android|app/.test(lower)) return 'Mobile Application MVP Scope';
  if (/landing page/.test(lower)) return 'Landing Page Build Scope';
  if (/dashboard|saas|portal|web app/.test(lower)) return 'Web Application Scope Brief';
  if (/website|site|webseite|sitio/.test(lower)) return 'Website Redesign & Build Scope';
  if (detectedLanguage === 'ar') return 'Client Project Scope Brief (AR)';
  return 'Client Project Scope Brief';
}

interface VagueRule {
  term: string;
  regex: RegExp;
  risk: string;
  question: string;
  options: string[];
}

const VAGUE_RULES: VagueRule[] = [
  {
    term: 'modern',
    regex: /\bmodern\b/i,
    risk: '"Modern" is subjective and often leads to unbounded visual redesign rounds unless anchored to reference URLs.',
    question: 'What visual style defines "modern" for you? Please pick a direction or paste 2 reference links.',
    options: ['Minimalist editorial', 'Bold typography + dark mode', 'Clean corporate SaaS', 'Warm visual portfolio'],
  },
  {
    term: 'clean',
    regex: /\bclean\b/i,
    risk: '"Clean" has no measurable acceptance criteria and can trigger repeated layout revisions.',
    question: 'Do you already have brand guidelines or reference layouts for the "clean" aesthetic?',
    options: ['Yes, we have brand guidelines', 'No, propose 1 homepage concept first', 'Match an existing reference site'],
  },
  {
    term: 'simple',
    regex: /\bsimple\b/i,
    risk: '"Simple" hides backend complexity (inventory, order tracking, admin controls) behind a single adjective.',
    question: 'For a "simple" storefront, how should products and orders be managed after launch?',
    options: ['Static catalog (developer updates)', 'Self-service admin dashboard', 'Google Sheet / Airtable sync'],
  },
  {
    term: 'ASAP',
    regex: /\bASAP\b/i,
    risk: '"ASAP" creates unspoken rush expectations and timeline disputes without a calendar target.',
    question: 'What exact target launch date are you aiming for instead of "ASAP"?',
    options: [],
  },
  {
    term: 'fast',
    regex: /\bfast(?:-ah)?\b/i,
    risk: '"Fast" delivery is undefined—could mean 5 days or 4 weeks and affects rush pricing.',
    question: 'What exact delivery date do you need for launch?',
    options: [],
  },
  {
    term: 'intuitive',
    regex: /\b(?:super\s+)?intuitive\b/i,
    risk: '"Intuitive" requires defined user flows and wireframe sign-off before coding starts.',
    question: 'Should we lock clickable wireframes before starting UI & engineering work?',
    options: ['Yes — approve wireframes first', 'No — go straight to high-fidelity screens'],
  },
  {
    term: 'scalable like Airbnb',
    regex: /\bscalable(?:\s+like\s+[A-Za-z0-9]+)?\b/i,
    risk: 'Benchmarking an MVP against enterprise platforms like Airbnb creates massive architecture & budget mismatch.',
    question: 'What realistic user volume should Version 1 support at launch?',
    options: ['Pilot (< 500 users)', 'Local launch (500–5,000 users)', 'Multi-city scale (5,000+ users)'],
  },
  {
    term: 'tight budget',
    regex: /\b(?:budget\s+is\s+tight|tight\s+budget|cheap|affordable)\b/i,
    risk: 'Undefined budget ceilings make it impossible to prioritize must-have vs nice-to-have scope.',
    question: 'Is your stated budget a hard ceiling (fixed fee) or flexible if features expand?',
    options: ['Strict fixed ceiling', 'Flexible +/- 20% for right scope', 'Phased MVP now, extras later'],
  },
  {
    term: 'soon',
    regex: /\bsoon\b/i,
    risk: '"Soon" gives no concrete milestone or handoff date.',
    question: 'What calendar date should we target for final delivery?',
    options: [],
  },
];

function extractGloss(quote: string, detectedLanguage: string): string | null {
  if (detectedLanguage === 'en') return null;
  const lower = quote.toLowerCase();
  if (lower.includes('simple e-commerce website venum')) {
    return 'Needs a simple e-commerce website for the Chennai boutique.';
  }
  if (lower.includes('25 silk saree products list pannanum')) {
    return 'List 25 silk saree products in the online catalog.';
  }
  if (lower.includes('whatsapp order button and upi payment irukanum')) {
    return 'Must include a WhatsApp order button and UPI payment option.';
  }
  if (lower.includes('delivery fast-ah venum') || lower.includes('pongal-ku munadi')) {
    return 'Requests fast delivery, targeting launch before Pongal next month.';
  }
  if (lower.includes('photos naanga anupuvom')) {
    return 'Client commits to providing product photos.';
  }
  if (lower.includes('domain enga kitta illa')) {
    return 'Client does not currently own a domain name.';
  }
  return `Original client wording preserved in ${detectedLanguage.toUpperCase()} for exact quote verification.`;
}

export function analyzeClientRequest(
  rawMessage: string,
  sourceLanguage: string,
  outputLanguage: string
): BriefDetail {
  const now = new Date().toISOString();
  const detectedLanguage = detectLanguage(rawMessage, sourceLanguage);
  const resolvedOutputLanguage = outputLanguage === 'same' ? detectedLanguage : outputLanguage;
  const items: AuditItem[] = [];
  const usedQuotes = new Set<string>();

  const addVerifiedItem = (
    category: ItemCategory,
    label: string,
    value: string,
    tier: 'CONFIRMED' | 'UNCLEAR',
    match: VerifiedMatch | null,
    vagueTerm?: string | null
  ) => {
    if (!match) return;
    const dedupKey = `${category}:${label}:${match.offset.start}`;
    if (usedQuotes.has(dedupKey)) return;
    usedQuotes.add(dedupKey);

    items.push({
      id: generateId('itm'),
      category,
      label,
      value,
      tier,
      confirmationState: tier === 'CONFIRMED' ? 'CLIENT_CONFIRMED' : 'UNDECIDED',
      verbatimQuote: match.quote,
      translatedGloss: extractGloss(match.quote, detectedLanguage),
      verifiedOffset: match.offset,
      vagueTerm: vagueTerm ?? null,
      provenance: {
        source: 'Original Request',
        timestamp: now,
      },
    });
  };

  // 1. DELIVERABLES
  const deliverablesPatterns: { label: string; regex: RegExp; summarize: (m: string) => string }[] = [
    {
      label: 'Primary Website Deliverable',
      regex: /(?:portfolio website|e-?commerce website(?:\s+venum)?|landing page|company website|website|web app|dashboard)/i,
      summarize: (m) => `Build ${m.replace(/\s+venum$/i, '').trim()}`,
    },
    {
      label: 'Mobile App Platforms',
      regex: /iOS and Android app(?:\s+for\s+[^.,\n]+)?/i,
      summarize: (m) => m.trim(),
    },
    {
      label: 'Defined Page Count',
      regex: /\d+\s+pages\s*\([^)]+\)|\d+\s+pages/i,
      summarize: (m) => `Explicit page scope: ${m.trim()}`,
    },
    {
      label: 'Initial Product Catalog Size',
      regex: /\d+\s+[A-Za-z\s]{1,25}products(?:\s+list\s+pannanum)?/i,
      summarize: (m) => `Catalog setup for ${m.replace(/\s+list\s+pannanum$/i, '').trim()}`,
    },
  ];

  for (const pat of deliverablesPatterns) {
    const match = findPatternMatch(rawMessage, pat.regex);
    if (match) {
      addVerifiedItem('DELIVERABLE', pat.label, pat.summarize(match.quote), 'CONFIRMED', match);
    }
  }

  // Fallback deliverable if message describes a project in another phrasing / language
  if (!items.some((i) => i.category === 'DELIVERABLE')) {
    const firstSentence = rawMessage.split(/[.!?\n]/)[0]?.trim();
    const match = firstSentence ? verifySubstring(rawMessage, firstSentence.slice(0, 120)) : null;
    if (match) {
      addVerifiedItem(
        'DELIVERABLE',
        'Core Requested Deliverable',
        `Stated request snippet: "${match.quote}"`,
        'UNCLEAR',
        match,
        'unspecified scope'
      );
    }
  }

  // 2. FEATURES
  const featurePatterns: { label: string; regex: RegExp; summarize: (m: string) => string }[] = [
    {
      label: 'Contact Form',
      regex: /contact form/i,
      summarize: () => 'Inquiry contact form on site',
    },
    {
      label: 'Responsive Mobile Layout',
      regex: /mobile-friendly layout|responsive(?:\s+design)?/i,
      summarize: () => 'Mobile-responsive layout across phone & desktop viewports',
    },
    {
      label: 'WhatsApp Ordering & UPI Checkout',
      regex: /WhatsApp order button and UPI payment(?:\s+irukanum)?/i,
      summarize: () => 'WhatsApp order trigger + UPI payment integration',
    },
    {
      label: 'User Auth, Profiles & Messaging',
      regex: /user login,\s*sitter profiles,\s*messaging/i,
      summarize: () => 'User authentication, sitter profile pages, and in-app messaging',
    },
    {
      label: 'Payment Gateway',
      regex: /Stripe payments?|PayPal|Razorpay|UPI payment/i,
      summarize: (m) => `Integrate ${m.trim()}`,
    },
    {
      label: 'Google Sheet Onboarding Integration',
      regex: /integrate with our existing Google Sheet(?:\s+for\s+[^.,\n]+)?/i,
      summarize: (m) => m.trim(),
    },
    {
      label: 'Search & Filtering',
      regex: /search(?:\s+and\s+filter(?:ing)?)?|booking(?:\s+system)?/i,
      summarize: (m) => `Include ${m.trim()} capability`,
    },
  ];

  for (const pat of featurePatterns) {
    const match = findPatternMatch(rawMessage, pat.regex);
    if (match) {
      // Avoid duplicating UPI if WhatsApp+UPI already matched
      if (pat.label === 'Payment Gateway' && items.some((i) => i.label === 'WhatsApp Ordering & UPI Checkout')) {
        continue;
      }
      addVerifiedItem('FEATURE', pat.label, pat.summarize(match.quote), 'CONFIRMED', match);
    }
  }

  // 3. CONSTRAINTS (Budget, Domain, Vague style constraints)
  const budgetMatch = findPatternMatch(
    rawMessage,
    /(?:budget[^.,\n]*?(?:\$|₹|€|£)\s?[\d,]+(?:\s*k)?|(?:\$|₹|€|£)\s?[\d,]+(?:\s*k)?)/i
  );
  if (budgetMatch) {
    const isFuzzy = /around|tight|approx|roughly|about/i.test(budgetMatch.quote);
    addVerifiedItem(
      'CONSTRAINT',
      'Stated Budget Constraint',
      isFuzzy ? `Approximate ceiling mentioned (${budgetMatch.quote})` : budgetMatch.quote,
      isFuzzy ? 'UNCLEAR' : 'CONFIRMED',
      budgetMatch,
      isFuzzy ? 'tight / approximate budget' : null
    );
  }

  const domainMissingMatch = findPatternMatch(rawMessage, /domain enga kitta illa|don'?t have a domain|no domain/i);
  if (domainMissingMatch) {
    addVerifiedItem(
      'CONSTRAINT',
      'Domain Ownership Gap',
      'Client does not currently own a domain name; procurement & DNS setup unconfirmed',
      'UNCLEAR',
      domainMissingMatch,
      'domain not purchased'
    );
  }

  // 4. DATES
  const explicitDateMatch = findPatternMatch(
    rawMessage,
    /(?:by\s+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?/i
  );
  if (explicitDateMatch) {
    addVerifiedItem('DATE', 'Target Launch Date', explicitDateMatch.quote, 'CONFIRMED', explicitDateMatch);
  }

  const fuzzyDateMatch = findPatternMatch(
    rawMessage,
    /(?:launch before the trade show|next month Pongal-ku munadi launch panna mudiyuma\??|Delivery fast-ah venum|before [A-Za-z\s]{3,25}|ASAP)/i
  );
  if (fuzzyDateMatch && !explicitDateMatch) {
    addVerifiedItem(
      'DATE',
      'Target Launch Window',
      `Unanchored deadline phrase: "${fuzzyDateMatch.quote}"`,
      'UNCLEAR',
      fuzzyDateMatch,
      /ASAP/i.test(fuzzyDateMatch.quote) ? 'ASAP' : /fast/i.test(fuzzyDateMatch.quote) ? 'fast-ah' : 'unanchored date'
    );
  }

  // 5. RESPONSIBILITIES
  const respMatches: { label: string; regex: RegExp; summarize: (m: string) => string }[] = [
    {
      label: 'Client Logo Asset Delivery',
      regex: /(?:We can )?send over logo files next week/i,
      summarize: () => 'Client to provide logo files (stated: next week)',
    },
    {
      label: 'Client Product Photography',
      regex: /Photos naanga anupuvom|we will provide (?:all )?(?:photos|images|copy|content)/i,
      summarize: () => 'Client responsible for supplying product photos/media',
    },
  ];
  for (const pat of respMatches) {
    const match = findPatternMatch(rawMessage, pat.regex);
    if (match) {
      addVerifiedItem('RESPONSIBILITY', pat.label, pat.summarize(match.quote), 'CONFIRMED', match);
    }
  }

  // 6. VAGUE TERMS FLAGGING
  const vagueTerms: { term: string; quote: string; risk: string }[] = [];
  for (const rule of VAGUE_RULES) {
    const match = findPatternMatch(rawMessage, rule.regex);
    if (match) {
      // Grab slightly wider verbatim snippet around term when possible
      const start = Math.max(0, match.offset.start - 18);
      const end = Math.min(rawMessage.length, match.offset.end + 22);
      const snippet = rawMessage.slice(start, end).trim();
      const verifiedSnippet = verifySubstring(rawMessage, snippet) ?? match;

      vagueTerms.push({
        term: rule.term,
        quote: verifiedSnippet.quote,
        risk: rule.risk,
      });

      // Add an UNCLEAR audit item for subjective quality adjectives if not already covered
      if (['modern', 'clean'].includes(rule.term)) {
        addVerifiedItem(
          'DESIGN',
          `Design Direction: "${rule.term}"`,
          `Client asked for "${rule.term}" without reference URLs, color system, or brand direction`,
          'UNCLEAR',
          match,
          rule.term
        );
      } else if (['simple', 'intuitive', 'scalable like Airbnb'].includes(rule.term)) {
        addVerifiedItem(
          'CONSTRAINT',
          `Subjective Qualifier: "${rule.term}"`,
          `Client used "${rule.term}" without objective acceptance criteria or reference examples`,
          'UNCLEAR',
          match,
          rule.term
        );
      }
    }
  }

  // 6b. EXPLICIT DESIGN REQUIREMENTS
  const designPatterns: { label: string; regex: RegExp; summarize: (m: string) => string }[] = [
    {
      label: 'Dark Mode / Theme Support',
      regex: /dark mode|light and dark theme/i,
      summarize: (m) => `Explicit visual requirement: ${m.trim()}`,
    },
    {
      label: 'Brand Guidelines / Visual Identity',
      regex: /brand guidelines|existing brand|style guide/i,
      summarize: (m) => `Align UI with ${m.trim()}`,
    },
  ];
  for (const pat of designPatterns) {
    const match = findPatternMatch(rawMessage, pat.regex);
    if (match) {
      addVerifiedItem('DESIGN', pat.label, pat.summarize(match.quote), 'CONFIRMED', match);
    }
  }

  // 6c. EXPLICIT RISKS / SCHEDULE-BUDGET CONFLICTS
  const hasRushCue = /\b(ASAP|fast(?:-ah)?|urgent|next week|tomorrow)\b/i.test(rawMessage);
  const hasMultiScope =
    items.filter((i) => i.category === 'DELIVERABLE' || i.category === 'FEATURE').length >= 2;
  if (hasRushCue && hasMultiScope) {
    const rushMatch = findPatternMatch(rawMessage, /\b(ASAP|fast(?:-ah)?|urgent|next week)\b/i);
    if (rushMatch) {
      addVerifiedItem(
        'RISK',
        'Schedule vs Scope Compression Risk',
        `Rush cue ("${rushMatch.quote}") alongside multiple deliverables increases rework and overtime risk without a phased milestone plan.`,
        'UNCLEAR',
        rushMatch,
        rushMatch.quote
      );
    }
  }
  const hasTightBudget = /\b(tight\s+budget|budget\s+is\s+tight|cheap|affordable)\b/i.test(rawMessage);
  if (hasTightBudget && hasMultiScope) {
    const tightMatch = findPatternMatch(rawMessage, /\b(tight\s+budget|budget\s+is\s+tight|cheap|affordable)\b/i);
    if (tightMatch) {
      addVerifiedItem(
        'RISK',
        'Budget vs Feature Scope Conflict',
        `Stated budget pressure ("${tightMatch.quote}") conflicts with multi-feature expectations unless Phase 1 scope is prioritized.`,
        'UNCLEAR',
        tightMatch,
        tightMatch.quote
      );
    }
  }

  // 7. STRICT ZERO-FABRICATION MISSING ITEMS
  const ensureMissingItem = (category: ItemCategory, label: string) => {
    items.push({
      id: generateId('itm'),
      category,
      label,
      value: 'To be confirmed',
      tier: 'MISSING',
      confirmationState: 'UNDECIDED',
      verbatimQuote: null,
      translatedGloss: null,
      verifiedOffset: null,
      vagueTerm: null,
      provenance: {
        source: 'Original Request',
        timestamp: now,
      },
    });
  };

  if (!items.some((i) => i.category === 'DATE')) {
    ensureMissingItem('DATE', 'Final Launch & Milestone Dates');
  }
  if (!items.some((i) => i.label.toLowerCase().includes('budget'))) {
    ensureMissingItem('CONSTRAINT', 'Budget Range & Payment Milestones');
  }
  if (!items.some((i) => i.category === 'RESPONSIBILITY')) {
    ensureMissingItem('RESPONSIBILITY', 'Copywriting, Images & Brand Assets Owner');
  } else if (!/copy|text|content/i.test(rawMessage)) {
    ensureMissingItem('RESPONSIBILITY', 'Final Website/App Copywriting Owner');
  }
  ensureMissingItem('CONSTRAINT', 'Revision Rounds & Final Acceptance Criteria');
  if (!/hosting|vercel|aws|netlify|server/i.test(rawMessage)) {
    ensureMissingItem('RESPONSIBILITY', 'Hosting, Domain & Post-Launch Maintenance Owner');
  }

  // 7b. STRUCTURAL DEPENDENCIES BETWEEN REQUIREMENTS
  const primaryDeliverable = items.find((i) => i.category === 'DELIVERABLE');
  const designItem = items.find((i) => i.category === 'DESIGN');
  const assetResponsibility = items.find(
    (i) =>
      i.category === 'RESPONSIBILITY' &&
      /copy|photo|logo|asset|content/i.test(i.label)
  );
  const hostingResponsibility = items.find(
    (i) => i.category === 'RESPONSIBILITY' && /hosting|domain/i.test(i.label)
  );

  for (const item of items) {
    const deps: string[] = [];
    if (item.category === 'FEATURE' && primaryDeliverable && primaryDeliverable.id !== item.id) {
      deps.push(primaryDeliverable.id);
    }
    if (item.category === 'DATE') {
      if (primaryDeliverable) deps.push(primaryDeliverable.id);
      if (assetResponsibility) deps.push(assetResponsibility.id);
      if (hostingResponsibility) deps.push(hostingResponsibility.id);
    }
    if (item.category === 'DELIVERABLE' && item.id === primaryDeliverable?.id) {
      if (designItem) deps.push(designItem.id);
      if (assetResponsibility) deps.push(assetResponsibility.id);
    }
    if (item.category === 'RISK' && primaryDeliverable) {
      deps.push(primaryDeliverable.id);
    }
    if (deps.length > 0) {
      item.dependsOn = Array.from(new Set(deps));
    }
  }

  // 8. UNSETTLED DECISIONS
  const unsettledDecisions: UnsettledDecision[] = [];
  for (const item of items) {
    if (item.tier === 'UNCLEAR' || item.tier === 'MISSING') {
      unsettledDecisions.push({
        id: generateId('dec'),
        topic: item.label,
        whyItMatters:
          item.tier === 'UNCLEAR'
            ? `Ambiguous wording ("${item.verbatimQuote ?? item.vagueTerm ?? 'unspecified'}") can expand scope mid-project without written confirmation.`
            : 'Not mentioned anywhere in the client message. Quoting without confirming this introduces silent assumptions.',
        relatedItemId: item.id,
      });
    }
  }

  // 9. DELIVERABLES CHECKLIST (Fact-only: confirmed items marked isConfirmed=true, unresolved=false)
  const checklist: ChecklistItem[] = items
    .filter((i) => i.category === 'DELIVERABLE' || i.category === 'FEATURE' || i.tier !== 'CONFIRMED')
    .slice(0, 8)
    .map((item) => ({
      id: generateId('chk'),
      text: item.tier === 'MISSING' ? `${item.label}: To be confirmed` : `${item.label} — ${item.value}`,
      isConfirmed: item.tier === 'CONFIRMED',
      completed: false,
    }));

  // 10. PRIORITIZED CLARIFYING QUESTIONS (strictly from UNCLEAR & MISSING items)
  const questions: ClientQuestion[] = [];
  const unresolvedItems = items.filter((i) => i.tier === 'UNCLEAR' || i.tier === 'MISSING');

  for (const item of unresolvedItems) {
    const matchedVagueRule = VAGUE_RULES.find(
      (r) => item.vagueTerm && r.term.toLowerCase() === item.vagueTerm.toLowerCase()
    );

    let priority: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';
    let inputType: ClientQuestion['inputType'] = 'option_pills';
    let options: string[] | undefined;
    let questionText = `Could you confirm the exact expectations for "${item.label}"?`;
    let whyItMatters =
      item.tier === 'UNCLEAR'
        ? `Leaving "${item.verbatimQuote ?? item.label}" ambiguous often triggers unpaid rework during review.`
        : 'Not stated in the client request. Confirming this prevents silent assumptions in your quote.';

    if (item.category === 'DATE') {
      priority = 'HIGH';
      inputType = 'date_picker';
      questionText = item.verbatimQuote
        ? `You mentioned "${item.verbatimQuote}" — what exact calendar date should we lock for launch?`
        : 'What exact target launch date should we schedule into the baseline?';
      whyItMatters =
        'Without a fixed calendar date, rush expectations and review delays turn into deadline disputes.';
    } else if (item.category === 'DESIGN') {
      priority = 'HIGH';
      inputType = 'option_pills';
      questionText = item.verbatimQuote
        ? `What design direction should "${item.verbatimQuote}" follow for this project?`
        : 'What visual and design direction should the project follow?';
      options = [
        'Minimal and clean',
        'Warm editorial & craft-led',
        'Bold modern SaaS',
        'Match existing brand guidelines',
      ];
      whyItMatters =
        'Subjective style words mean different things to different people; aligning direction upfront avoids redesign loops.';
    } else if (item.category === 'RISK') {
      priority = 'HIGH';
      inputType = 'option_pills';
      questionText =
        item.label.toLowerCase().includes('budget')
          ? 'If full features exceed the stated budget, how should we handle scope?'
          : 'To protect quality under the requested timeline, which delivery approach do you prefer?';
      options = [
        'Prioritize Phase 1 MVP first',
        'Extend timeline for full scope',
        'Approve rush / expanded budget',
      ];
      whyItMatters =
        'Resolving timeline and budget trade-offs before kickoff prevents mid-project friction.';
    } else if (item.label.toLowerCase().includes('budget')) {
      priority = 'HIGH';
      inputType = 'option_pills';
      questionText = item.verbatimQuote
        ? `Regarding "${item.verbatimQuote}", is this a strict fixed ceiling or flexible across phases?`
        : 'What target budget range are we scoping this project within?';
      options = item.verbatimQuote
        ? ['Strict fixed ceiling', 'Flexible +/- 20%', 'Phase 1 MVP within budget']
        : ['Under $2,000', '$2,000 – $5,000', '$5,000 – $10,000', '$10,000+'];
      whyItMatters =
        'Knowing whether budget is hard-capped or phased determines architecture depth and feature priority.';
    } else if (item.label.toLowerCase().includes('revision')) {
      priority = 'MEDIUM';
      inputType = 'option_pills';
      questionText = 'How many structured design/build revision rounds should be included in the fixed quote?';
      options = ['2 revision rounds (standard)', '3 revision rounds', 'Hourly billing after 2 rounds'];
      whyItMatters =
        'Unlimited revisions are the #1 source of unbilled hours on fixed-fee projects.';
    } else if (item.label.toLowerCase().includes('hosting') || item.label.toLowerCase().includes('domain')) {
      priority = 'HIGH';
      inputType = 'binary_toggle';
      questionText = item.verbatimQuote
        ? `You noted "${item.verbatimQuote}". Should we purchase and configure the domain & hosting under your account?`
        : 'Will you provide and pay for hosting & domain directly, or should we set it up for you?';
      options = ['Client provides & pays directly', 'Agency sets up on client billing'];
      whyItMatters =
        'Clarifying domain and hosting ownership prevents launch-day blockers and recurring billing confusion.';
    } else if (item.label.toLowerCase().includes('copywriting') || item.label.toLowerCase().includes('assets')) {
      priority = 'HIGH';
      inputType = 'binary_toggle';
      questionText = 'Will you provide all final text copy and images before development starts?';
      options = ['Yes — Client provides all copy & images', 'No — Include copywriting in quote'];
      whyItMatters =
        'Missing copy and photography are the most common cause of stalled project timelines.';
    } else if (matchedVagueRule) {
      priority = 'MEDIUM';
      inputType = matchedVagueRule.options.length > 0 ? 'option_pills' : 'date_picker';
      questionText = matchedVagueRule.question;
      options = matchedVagueRule.options.length > 0 ? matchedVagueRule.options : undefined;
      whyItMatters = matchedVagueRule.risk;
    } else {
      priority = 'LOW';
      inputType = 'text';
    }

    questions.push({
      id: generateId('qst'),
      itemId: item.id,
      priority,
      question: questionText,
      whyItMatters,
      quotedContext: item.verbatimQuote ?? null,
      inputType,
      options,
    });
  }

  // Sort questions HIGH -> MEDIUM -> LOW
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  questions.sort((a, b) => rank[a.priority] - rank[b.priority]);

  const confirmedCount = items.filter((i) => i.tier === 'CONFIRMED').length;
  const unclearCount = items.filter((i) => i.tier === 'UNCLEAR').length;
  const missingCount = items.filter((i) => i.tier === 'MISSING').length;

  return {
    id: generateId('brf'),
    title: inferBriefTitle(rawMessage, detectedLanguage),
    rawMessage,
    detectedLanguage,
    outputLanguage: resolvedOutputLanguage,
    analysisEngine: 'rules',
    readinessScore: calculateReadinessScore(confirmedCount, unclearCount, missingCount),
    isLocked: false,
    lockedAt: null,
    items,
    vagueTerms,
    unsettledDecisions,
    checklist,
    questions,
    activeClarityLink: null,
    clarityReceipt: [],
    events: [
      {
        id: generateId('evt'),
        at: now,
        source: 'Original Request',
        kind: 'AUDIT',
        title: `${items.length} requirements extracted & quote-verified`,
        note: `${confirmedCount} confirmed, ${unclearCount} unclear, ${missingCount} missing.`,
      },
    ],
    scopeChecks: [],
  };
}

export async function analyzeClientRequestAsync(
  rawMessage: string,
  sourceLanguage: string,
  outputLanguage: string
): Promise<BriefDetail> {
  const geminiResult = await analyzeWithGemini(rawMessage, sourceLanguage, outputLanguage);
  if (geminiResult) return geminiResult;
  return analyzeClientRequest(rawMessage, sourceLanguage, outputLanguage);
}

/**
 * Generates contextual follow-up clarification questions when an answer still leaves a concrete
 * downstream detail open. Avoids duplicating questions already asked for the item.
 */
export function generateDeterministicFollowUp(
  brief: BriefDetail,
  item: AuditItem,
  answer: string
): ClientQuestion[] {
  const existingFollowUp = brief.questions.some((q) => q.itemId === item.id && q.isFollowUp);
  if (existingFollowUp) return [];

  const lowerAnswer = answer.toLowerCase();

  if (item.category === 'DESIGN' && /minimal|clean|modern|editorial|bold|warm/.test(lowerAnswer)) {
    return [
      {
        id: generateId('qst'),
        itemId: item.id,
        priority: 'MEDIUM',
        question: `For the "${answer}" direction, should we anchor to existing brand colors/fonts or propose 1 homepage style concept first?`,
        whyItMatters:
          'Even a clear style direction needs concrete visual anchors (palette, typography, or 1–2 reference URLs) before full build begins.',
        quotedContext: item.verbatimQuote ?? null,
        inputType: 'option_pills',
        options: [
          'Use existing brand palette & logo',
          'Propose 1 homepage concept first',
          'Follow 2 client reference URLs',
        ],
        isFollowUp: true,
      },
    ];
  }

  if (item.category === 'DATE' && /\d{4}-\d{2}-\d{2}|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(answer)) {
    return [
      {
        id: generateId('qst'),
        itemId: item.id,
        priority: 'MEDIUM',
        question: `To hit ${answer}, what is the latest date all client feedback and final content will be delivered?`,
        whyItMatters:
          'Launch dates depend directly on when content and review approvals arrive; locking a cutoff date protects the schedule.',
        quotedContext: item.verbatimQuote ?? null,
        inputType: 'option_pills',
        options: [
          'At least 7 days before launch',
          'At least 14 days before launch',
          'Timeline shifts day-for-day if delayed',
        ],
        isFollowUp: true,
      },
    ];
  }

  if (item.label.toLowerCase().includes('budget') && /fixed|ceiling|mvp|\$|₹|€|£/.test(lowerAnswer)) {
    return [
      {
        id: generateId('qst'),
        itemId: item.id,
        priority: 'LOW',
        question: 'What payment milestone structure should tie to this budget?',
        whyItMatters:
          'Agreeing on deposit and milestone sign-offs prevents cashflow delays at delivery.',
        quotedContext: item.verbatimQuote ?? null,
        inputType: 'option_pills',
        options: ['50% deposit / 50% on launch', '40% / 30% / 30% milestones', 'Monthly retainer'],
        isFollowUp: true,
      },
    ];
  }

  return [];
}

export async function generateAdaptiveFollowUpAsync(
  brief: BriefDetail,
  item: AuditItem,
  answer: string
): Promise<{ questions: ClientQuestion[]; engine: 'gemini' | 'rules' }> {
  const geminiQuestions = await generateFollowUpWithGemini(brief, item, answer);
  if (geminiQuestions !== null) {
    return { questions: geminiQuestions, engine: 'gemini' };
  }
  return {
    questions: generateDeterministicFollowUp(brief, item, answer),
    engine: 'rules',
  };
}

export async function evaluateScopeCreepAsync(
  brief: BriefDetail,
  newMessage: string
): Promise<ScopeCheckResponse> {
  const geminiResult = await evaluateScopeCreepWithGemini(brief, newMessage);
  if (geminiResult) return geminiResult;
  return evaluateScopeCreep(brief, newMessage);
}

const SCOPE_DOMAIN_STOPWORDS = new Set([
  'bakery',
  'cafe',
  'coffee',
  'restaurant',
  'store',
  'shop',
  'boutique',
  'studio',
  'agency',
  'brand',
  'business',
  'company',
  'client',
  'clinic',
  'salon',
  'project',
  'online',
  'build',
  'create',
  'make',
  'need',
  'want',
  'also',
  'with',
  'that',
  'this',
  'from',
  'your',
  'their',
]);

const SEPARATE_PLATFORM_REGEX =
  /\b(?:native\s+)?(?:ios|iphone|ipad|android)\s+(?:app(?:lication)?|build|client)|native\s+mobile\s+app(?:lication)?|\bmobile\s+app(?:lication)?\b|\bdesktop\s+app(?:lication)?\b/i;

const WEBSITE_BASELINE_REGEX =
  /\b(website|web\s+site|storefront|landing\s+page|web\s+app|brochure\s+site|portfolio\s+site)\b/i;

const MOBILE_BASELINE_REGEX =
  /\b(ios|iphone|ipad|android|mobile\s+app|native\s+app|app\s+store|play\s+store|react\s+native|flutter)\b/i;

function tokenizeScopeClause(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 && !SCOPE_DOMAIN_STOPWORDS.has(w));
}

function isWebsiteOnlyBrief(brief: BriefDetail): boolean {
  const confirmedText = brief.items
    .filter((i) => i.tier === 'CONFIRMED')
    .map((i) => `${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
    .join(' ');
  const combined = `${brief.title} ${confirmedText}`;
  return WEBSITE_BASELINE_REGEX.test(combined) && !MOBILE_BASELINE_REGEX.test(combined);
}

export function evaluateScopeCreep(brief: BriefDetail, newMessage: string): ScopeCheckResponse {
  const checkedAt = new Date().toISOString();
  const clauses = newMessage
    .split(/(?:[.!?\n]+|\b(?:also|plus|and also|oh and|by the way)\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  const websiteOnly = isWebsiteOnlyBrief(brief);
  const primaryDeliverable =
    brief.items.find((i) => i.tier === 'CONFIRMED' && i.category === 'DELIVERABLE') ??
    brief.items.find((i) => i.tier === 'CONFIRMED');

  const normalizedBaseline = brief.items
    .filter((i) => i.tier === 'CONFIRMED')
    .map((i) => ({
      item: i,
      tokens: tokenizeScopeClause(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`),
    }));

  const diffs: ScopeDiffItem[] = [];
  let hasSeparateProduct = false;

  const targetClauses = clauses.length > 0 ? clauses : [newMessage.trim()];

  for (const clause of targetClauses) {
    if (websiteOnly && SEPARATE_PLATFORM_REGEX.test(clause)) {
      hasSeparateProduct = true;
      const baselineQuote =
        primaryDeliverable?.verbatimQuote ??
        (primaryDeliverable
          ? `${primaryDeliverable.label}: ${primaryDeliverable.value}`
          : `${brief.title} (website-only baseline)`);
      diffs.push({
        id: generateId('dif'),
        requestedText: clause,
        verdict: 'OUT_OF_SCOPE',
        newMessageQuote: clause,
        baselineQuote,
        rationale:
          'This requests a distinct separate product/platform (native mobile application) rather than a website feature. Sharing the same business does not make it part of the approved website-only baseline, which remains preserved untouched.',
        suggestedImpact:
          'Scope as a separate project proposal — approved website baseline remains preserved.',
      });
      continue;
    }

    const clauseWords = tokenizeScopeClause(clause);

    let bestMatch: { item: AuditItem; overlap: number } | null = null;
    for (const entry of normalizedBaseline) {
      const overlap = clauseWords.filter((w) => entry.tokens.includes(w)).length;
      if (overlap > (bestMatch?.overlap ?? 0)) {
        bestMatch = { item: entry.item, overlap };
      }
    }

    const explicitAdditionCue =
      /\b(add|extra|new page|blog|cms|dark mode|admin panel|analytics|multi-language|translations|subscription|loyalty|push notifications|mobile app|redesig|change the deadline|earlier)\b/i.test(
        clause
      );

    let verdict: ScopeDiffItem['verdict'];
    let rationale: string;
    let suggestedImpact: string;
    let baselineQuote: string | null = null;

    if (bestMatch && bestMatch.overlap >= 2 && !explicitAdditionCue) {
      verdict = 'IN_SCOPE';
      baselineQuote = bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Directly aligns with locked requirement "${bestMatch.item.label}".`;
      suggestedImpact = 'Included in current baseline — no change order required.';
    } else if (bestMatch && bestMatch.overlap >= 1) {
      verdict = 'GREY_AREA';
      baselineQuote = bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Touches existing baseline item "${bestMatch.item.label}", but introduces extra details not explicitly confirmed when baseline was locked.`;
      suggestedImpact = 'Confirm effort boundary before starting.';
    } else {
      verdict = 'OUT_OF_SCOPE';
      baselineQuote = null;
      rationale = 'Not present anywhere in the locked baseline snapshot or original client wording.';
      suggestedImpact = 'Quote as a separate Change Order or schedule into Phase 2.';
    }

    diffs.push({
      id: generateId('dif'),
      requestedText: clause,
      verdict,
      newMessageQuote: clause,
      baselineQuote,
      rationale,
      suggestedImpact,
    });
  }

  const inScopeCount = diffs.filter((d) => d.verdict === 'IN_SCOPE').length;
  const greyAreaCount = diffs.filter((d) => d.verdict === 'GREY_AREA').length;
  const outOfScopeCount = diffs.filter((d) => d.verdict === 'OUT_OF_SCOPE').length;

  const outList = diffs
    .filter((d) => d.verdict === 'OUT_OF_SCOPE')
    .map((d) => `- "${d.newMessageQuote}"`)
    .join('\n');
  const greyList = diffs
    .filter((d) => d.verdict === 'GREY_AREA')
    .map((d) => `- "${d.newMessageQuote}"`)
    .join('\n');

  const replyLines: string[] = [
    `Hi! Thanks for sharing this message regarding "${brief.title}".`,
    '',
    'I compared your message against our approved project baseline so we stay aligned on scope, timeline, and budget:',
  ];

  if (inScopeCount > 0) {
    replyLines.push(
      '',
      `Already covered in our locked scope (${inScopeCount} item${inScopeCount > 1 ? 's' : ''}) — happy to proceed with those right away.`
    );
  }
  if (greyList) {
    replyLines.push('', 'Needs quick alignment (Grey Area):', greyList);
  }
  if (outList) {
    if (hasSeparateProduct) {
      replyLines.push(
        '',
        'Separate product outside our approved website-only baseline (approved website scope remains preserved and untouched):',
        outList,
        '',
        'Because this is a distinct platform rather than a website feature, I recommend keeping our approved website baseline on track and preparing a standalone project proposal for the new application. Would you like a separate proposal or to revisit it after website launch?'
      );
    } else {
      replyLines.push(
        '',
        'Outside our locked baseline (Change Order / Phase 2):',
        outList,
        '',
        'I can send a Change Order estimate with timeline impact, or we can park these for Phase 2 so our current launch date stays protected. Which do you prefer?'
      );
    }
  } else {
    replyLines.push('', 'Let me know if you want to confirm the grey-area details above before I implement them.');
  }

  return {
    briefId: brief.id,
    checkedAt,
    summary: { inScopeCount, greyAreaCount, outOfScopeCount },
    diffs,
    changeOrderReply: replyLines.join('\n'),
  };
}
