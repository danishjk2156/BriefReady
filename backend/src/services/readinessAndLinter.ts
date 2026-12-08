import {
  type AcceptanceCriterion,
  type AuditCategory,
  type AuditTier,
  type ClarifyingQuestion,
  type ProjectType,
  type ReadinessBreakdown,
  type RubricCoverage,
  type RubricDimensionStatus,
  type ScopeCollision,
  type UnsettledDecision,
  type VerifiedAuditItem
} from '../schemas/audit.schema.js';

export const ARCHETYPE_MANDATORY_DIMENSIONS: Record<ProjectType, readonly string[]> = {
  PORTFOLIO_BROCHURE: ['domain_hosting'],
  ECOMMERCE: ['payment_gateway', 'catalog_ownership', 'shipping_tax_rules'],
  BOOKING_SERVICE: ['booking_provider', 'cancellation_rules'],
  SAAS_WEB_APP: ['auth_user_roles', 'third_party_integrations', 'hosting_deployment'],
  CONTENT_CMS: ['cms_platform', 'content_migration'],
  GENERAL: []
};

interface ArchetypeDimensionMeta {
  label: string;
  category: AuditCategory;
  question: string;
  options: string[];
  whyItMatters: string;
  keywords: RegExp;
}

const ARCHETYPE_DIMENSION_META: Record<string, ArchetypeDimensionMeta> = {
  lead_form_routing: {
    label: 'Lead Form & Inquiry Routing',
    category: 'FEATURE',
    question: 'Where should contact/lead form submissions be routed?',
    options: ['Email inbox only', 'CRM / Notion webhook', 'WhatsApp + Email'],
    whyItMatters: 'Prevents unconfigured form submissions or missed client leads after launch.',
    keywords: /\b(lead|contact form|inquiry|routing|crm|email notification|form submission|smtp|resend)\b/i
  },
  domain_hosting: {
    label: 'Domain & Hosting Ownership',
    category: 'RESPONSIBILITY',
    question: 'Who owns and pays for the domain name and hosting account?',
    options: ['Client owns & provides access', 'Freelancer sets up on client card', 'Needs new domain + hosting'],
    whyItMatters: 'Clarifies DNS/SSL access and ongoing hosting billing responsibility.',
    keywords: /\b(domain|hosting|dns|ssl|vercel|netlify|cloudflare|namecheap|godaddy)\b/i
  },
  payment_gateway: {
    label: 'Payment Gateway',
    category: 'FEATURE',
    question: 'Which payment gateway and currencies should checkout support?',
    options: ['Stripe', 'Razorpay / UPI', 'PayPal + Cards'],
    whyItMatters: 'Payment APIs, webhooks, and KYC onboarding affect build effort and launch timing.',
    keywords: /\b(payment|gateway|stripe|razorpay|paypal|upi|checkout|card|billing)\b/i
  },
  catalog_ownership: {
    label: 'Product Catalog & SKU Entry',
    category: 'RESPONSIBILITY',
    question: 'Who will prepare and upload the initial product catalog (SKUs, prices, photos)?',
    options: ['Client provides CSV/spreadsheet', 'Freelancer uploads up to 25 SKUs', 'Client enters via admin'],
    whyItMatters: 'Bulk product data entry is a common hidden time sink if ownership is undefined.',
    keywords: /\b(catalog|catalogue|sku|product list|inventory|variant|upload products)\b/i
  },
  shipping_tax_rules: {
    label: 'Shipping & Tax Rules',
    category: 'CONSTRAINT',
    question: 'How should shipping rates and sales tax / GST be calculated at checkout?',
    options: ['Flat-rate shipping, tax included', 'Automated carrier & tax API', 'Local pickup only'],
    whyItMatters: 'Tax nexus and carrier integrations add significant scope if not bounded upfront.',
    keywords: /\b(shipping|tax|gst|vat|delivery rate|carrier|freight)\b/i
  },
  booking_provider: {
    label: 'Booking & Calendar Provider',
    category: 'FEATURE',
    question: 'Which scheduling or calendar system should power bookings?',
    options: ['Calendly / Cal.com embed', 'Custom slot database', 'Google Calendar sync'],
    whyItMatters: 'Determines whether scheduling uses an off-the-shelf embed or custom availability logic.',
    keywords: /\b(booking|appointment|calendar|calendly|cal\.com|schedule|slot|reservation)\b/i
  },
  cancellation_rules: {
    label: 'Cancellation & Rescheduling Rules',
    category: 'CONSTRAINT',
    question: 'What cancellation window, deposit, or rescheduling rules apply to bookings?',
    options: ['24h free reschedule', 'Non-refundable deposit', 'Manual approval only'],
    whyItMatters: 'Avoids post-launch disputes over automated refunds and booking reminders.',
    keywords: /\b(cancel|cancellation|reschedule|refund|deposit|no-show|notice window)\b/i
  },
  auth_user_roles: {
    label: 'Authentication & User Roles',
    category: 'FEATURE',
    question: 'What login methods and user permission roles are required?',
    options: ['Email + Google OAuth (User/Admin)', 'Magic link only', 'Multi-tenant RBAC'],
    whyItMatters: 'Role-based access control and SSO fundamentally shape database and API security.',
    keywords: /\b(auth|login|signup|oauth|sso|rbac|role|admin|permission|tenant)\b/i
  },
  third_party_integrations: {
    label: 'Third-Party API Integrations',
    category: 'FEATURE',
    question: 'Which external APIs, webhooks, or SaaS tools must be integrated in v1?',
    options: ['None in v1', 'Email + Analytics only', 'CRM / Billing / Custom APIs'],
    whyItMatters: 'External APIs introduce rate limits, sandbox keys, and testing dependencies.',
    keywords: /\b(integration|api|webhook|zapier|slack|hubspot|salesforce|analytics|stripe)\b/i
  },
  hosting_deployment: {
    label: 'Hosting, Database & CI/CD',
    category: 'RESPONSIBILITY',
    question: 'Where will the web app and database be deployed and managed?',
    options: ['Vercel + Managed Postgres', 'Client AWS / GCP account', 'Docker / Self-hosted VPS'],
    whyItMatters: 'Infrastructure provisioning and environment secrets must be agreed before build.',
    keywords: /\b(hosting|deploy|deployment|aws|gcp|vercel|postgres|database|ci\/cd|docker)\b/i
  },
  cms_platform: {
    label: 'CMS Platform',
    category: 'FEATURE',
    question: 'Which CMS should power editable pages and blog posts?',
    options: ['Sanity / Strapi headless', 'WordPress', 'Markdown / MDX repo'],
    whyItMatters: 'CMS selection dictates editor workflows, preview environments, and hosting costs.',
    keywords: /\b(cms|wordpress|sanity|strapi|contentful|ghost|webflow|blog|editorial)\b/i
  },
  content_migration: {
    label: 'Content Migration Scope',
    category: 'RESPONSIBILITY',
    question: 'Is existing content being migrated from an old site, and how many pages/posts?',
    options: ['Fresh launch (no migration)', 'Up to 20 posts/pages', 'Full legacy archive + redirects'],
    whyItMatters: 'Legacy URL redirects and content cleanup often exceed new-build effort.',
    keywords: /\b(migrat|import|existing posts|old site|redirect|301|archive)\b/i
  }
};

export const CORE_RUBRIC_DIMENSIONS = [
  'deliverables',
  'features_pages',
  'design',
  'content_ownership',
  'timeline',
  'budget_revisions',
  'definition_of_done'
] as const;

const BUDGET_KEYWORDS_RE =
  /\b(budget|price|pricing|cost|costly|cheap|affordable|rate|fee|revision|revisions|round|rounds|cap|quote)\b/i;
const TIMELINE_KEYWORDS_RE =
  /\b(timeline|deadline|launch|go live|delivery|release|schedule|when|fast|asap|urgent|soon|rush|week|weeks|month|months|date)\b/i;
const OWNERSHIP_KEYWORDS_RE =
  /\b(content|copy|photo|photos|image|images|asset|assets|logo|branding|ownership|owner|provide|details|detail)\b/i;
const FEATURES_KEYWORDS_RE =
  /\b(feature|features|page|pages|usual stuff|functionality|module|section|sections|scope)\b/i;
const DESIGN_KEYWORDS_RE =
  /\b(design|style|theme|layout|modern|clean|aesthetic|visual|look|feel|ui|ux|brand)\b/i;
const DONE_KEYWORDS_RE =
  /\b(definition of done|acceptance|done criteria|approver|sign-off|signoff)\b/i;

/**
 * Maps an audit item to its primary rubric dimension (core or archetype),
 * keeping DESIGN distinct from FEATURE so un-deduplicated design items are not
 * conflated with pages/features.
 */
export function getPrimaryRubricDimensionForItem(
  item: Pick<VerifiedAuditItem, 'id' | 'category' | 'label' | 'value' | 'verbatimQuote'>
): string {
  const text = `${item.label} ${item.value} ${item.verbatimQuote ?? ''}`;

  for (const [dimKey, meta] of Object.entries(ARCHETYPE_DIMENSION_META)) {
    if (item.id === `itm_arch_${dimKey}` || meta.keywords.test(text)) {
      return dimKey;
    }
  }

  if (item.category === 'TECHNICAL') {
    return 'technical';
  }
  if (item.category === 'DATE' || TIMELINE_KEYWORDS_RE.test(text)) {
    return 'timeline';
  }
  if (item.category === 'CONSTRAINT' || BUDGET_KEYWORDS_RE.test(text)) {
    return 'budget_revisions';
  }
  if (item.category === 'DESIGN' || (item.category !== 'FEATURE' && DESIGN_KEYWORDS_RE.test(text))) {
    return 'design';
  }
  if (item.category === 'FEATURE' || FEATURES_KEYWORDS_RE.test(text)) {
    return 'features_pages';
  }
  if (item.category === 'RESPONSIBILITY' || OWNERSHIP_KEYWORDS_RE.test(text)) {
    return 'content_ownership';
  }
  if (DONE_KEYWORDS_RE.test(text)) {
    return 'definition_of_done';
  }
  if (item.category === 'DELIVERABLE') {
    return 'deliverables';
  }
  return item.category.toLowerCase();
}

export function getRubricDimensionForQuestion(
  question: Pick<ClarifyingQuestion, 'question' | 'inputType' | 'quotedContext'>
): string {
  const text = `${question.question} ${question.quotedContext ?? ''}`;

  for (const [dimKey, meta] of Object.entries(ARCHETYPE_DIMENSION_META)) {
    if (meta.keywords.test(text)) {
      return dimKey;
    }
  }

  if (question.inputType === 'date_picker' || TIMELINE_KEYWORDS_RE.test(text)) {
    return 'timeline';
  }
  if (BUDGET_KEYWORDS_RE.test(text)) {
    return 'budget_revisions';
  }
  if (DESIGN_KEYWORDS_RE.test(text) && !FEATURES_KEYWORDS_RE.test(text)) {
    return 'design';
  }
  if (OWNERSHIP_KEYWORDS_RE.test(text)) {
    return 'content_ownership';
  }
  if (DONE_KEYWORDS_RE.test(text)) {
    return 'definition_of_done';
  }
  if (FEATURES_KEYWORDS_RE.test(text)) {
    return 'features_pages';
  }
  return 'features_pages';
}

const CONTACT_FORM_MENTION_RE =
  /\b(contact\s*form|inquiry\s*form|lead\s*(?:form|capture|routing)|form\s*submission|get\s*in\s*touch\s*form)\b/i;

function getApplicableMandatoryDimensions(
  projectType: ProjectType,
  items: VerifiedAuditItem[]
): string[] {
  const base = [...(ARCHETYPE_MANDATORY_DIMENSIONS[projectType] ?? [])];
  if (
    projectType === 'PORTFOLIO_BROCHURE' &&
    items.some((i) => CONTACT_FORM_MENTION_RE.test(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`))
  ) {
    base.unshift('lead_form_routing');
  }
  return base;
}

export function ensureArchetypeMandatoryRequirements(
  projectType: ProjectType,
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[],
  nowIso: string = new Date().toISOString()
): { items: VerifiedAuditItem[]; questions: ClarifyingQuestion[]; addedIds: string[] } {
  const requiredDims = getApplicableMandatoryDimensions(projectType, items);
  if (requiredDims.length === 0) {
    return { items, questions, addedIds: [] };
  }

  const nextItems = [...items];
  const nextQuestions = [...questions];
  const addedIds: string[] = [];

  for (const dimKey of requiredDims) {
    const meta = ARCHETYPE_DIMENSION_META[dimKey];
    if (!meta) continue;

    const existingItem = nextItems.find(
      (i) =>
        i.id === `itm_arch_${dimKey}` ||
        meta.keywords.test(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`) ||
        (i.tier !== 'CONFIRMED' && getPrimaryRubricDimensionForItem(i) === dimKey)
    );

    if (!existingItem) {
      const itemId = `itm_arch_${dimKey}`;
      nextItems.push({
        id: itemId,
        category: meta.category,
        label: meta.label,
        value: 'To be confirmed',
        tier: 'MISSING',
        verbatimQuote: null,
        translatedGloss: null,
        vagueTerm: null,
        confirmationState: 'UNDECIDED',
        verifiedOffset: null,
        matchStatus: null,
        provenance: {
          source: 'Freelancer Draft',
          timestamp: nowIso
        }
      });
      addedIds.push(itemId);

      if (!nextQuestions.some((q) => q.itemId === itemId)) {
        nextQuestions.push({
          id: `q_arch_${dimKey}`,
          itemId,
          priority: 'HIGH',
          question: meta.question,
          quotedContext: null,
          inputType: 'option_pills',
          options: meta.options,
          whyItMatters: meta.whyItMatters
        });
      }
    } else if (existingItem.tier !== 'CONFIRMED') {
      const existingQIdx = nextQuestions.findIndex((q) => q.itemId === existingItem.id);
      if (existingQIdx === -1) {
        nextQuestions.push({
          id: `q_arch_${dimKey}`,
          itemId: existingItem.id,
          priority: 'HIGH',
          question: meta.question,
          quotedContext: existingItem.verbatimQuote ?? null,
          inputType: 'option_pills',
          options: meta.options,
          whyItMatters: meta.whyItMatters
        });
      } else {
        const existingQ = nextQuestions[existingQIdx]!;
        if (!existingQ.options || existingQ.options.length === 0) {
          nextQuestions[existingQIdx] = {
            ...existingQ,
            inputType: 'option_pills',
            options: meta.options,
            whyItMatters: existingQ.whyItMatters ?? meta.whyItMatters
          };
        }
      }
    }
  }

  return { items: nextItems, questions: nextQuestions, addedIds };
}

/**
 * Deduplicates overlapping UNCLEAR + MISSING (or duplicate MISSING) items that map to the
 * same rubric dimension, keeping the concrete-quoted UNCLEAR item when present and
 * re-linking any clarifying questions / unsettled decisions to the kept itemId.
 */
export function deduplicateUnresolvedRubricItems(
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[],
  unsettledDecisions: UnsettledDecision[] = []
): {
  items: VerifiedAuditItem[];
  questions: ClarifyingQuestion[];
  unsettledDecisions: UnsettledDecision[];
} {
  const canonicalByDim = new Map<string, VerifiedAuditItem>();
  const redirectMap = new Map<string, string>();
  const droppedIds = new Set<string>();

  // First pass: prefer UNCLEAR items with a verbatimQuote over MISSING items in the same dimension.
  for (const item of items) {
    if (item.tier === 'CONFIRMED' || item.superseded) continue;
    const dim = getPrimaryRubricDimensionForItem(item);
    const existing = canonicalByDim.get(dim);
    if (!existing) {
      canonicalByDim.set(dim, item);
      continue;
    }

    const existingIsQuotedUnclear = existing.tier === 'UNCLEAR' && Boolean(existing.verbatimQuote);
    const currentIsQuotedUnclear = item.tier === 'UNCLEAR' && Boolean(item.verbatimQuote);

    // Keep distinct quoted UNCLEAR items separate (e.g., two distinct conditional features)
    if (existingIsQuotedUnclear && currentIsQuotedUnclear) {
      continue;
    }

    if (!existingIsQuotedUnclear && currentIsQuotedUnclear) {
      redirectMap.set(existing.id, item.id);
      droppedIds.add(existing.id);
      canonicalByDim.set(dim, item);
    } else if (item.tier === 'MISSING') {
      redirectMap.set(item.id, existing.id);
      droppedIds.add(item.id);
    }
  }

  if (droppedIds.size === 0) {
    return { items, questions, unsettledDecisions };
  }

  const dedupedItems = items.filter((i) => !droppedIds.has(i.id));

  const seenQuestionItemIds = new Map<string, ClarifyingQuestion>();
  for (const q of questions) {
    const targetItemId = redirectMap.get(q.itemId) ?? q.itemId;
    const relinked: ClarifyingQuestion = targetItemId === q.itemId ? q : { ...q, itemId: targetItemId };
    const prev = seenQuestionItemIds.get(targetItemId);
    if (!prev) {
      seenQuestionItemIds.set(targetItemId, relinked);
    } else {
      const prevHasRichInput =
        (prev.options && prev.options.length > 0) || prev.inputType === 'date_picker';
      const nextHasRichInput =
        (relinked.options && relinked.options.length > 0) || relinked.inputType === 'date_picker';
      if (!prevHasRichInput && nextHasRichInput) {
        seenQuestionItemIds.set(targetItemId, relinked);
      }
    }
  }

  const relinkedDecisions = unsettledDecisions.map((d) =>
    d.relatedItemId && redirectMap.has(d.relatedItemId)
      ? { ...d, relatedItemId: redirectMap.get(d.relatedItemId)! }
      : d
  );

  return {
    items: dedupedItems,
    questions: Array.from(seenQuestionItemIds.values()),
    unsettledDecisions: relinkedDecisions
  };
}

function buildFallbackQuestionForOpenItem(item: VerifiedAuditItem): ClarifyingQuestion {
  const dim = getPrimaryRubricDimensionForItem(item);
  if (dim === 'timeline' || item.category === 'DATE') {
    return {
      id: `q_open_${item.id}`,
      itemId: item.id,
      priority: 'HIGH',
      question: `What is your target launch or completion date for "${item.label}"?`,
      quotedContext: item.verbatimQuote ?? null,
      inputType: 'date_picker',
      options: null,
      whyItMatters: 'Establishes a concrete delivery milestone instead of an open-ended timeline.'
    };
  }
  if (dim === 'budget_revisions' || item.category === 'CONSTRAINT') {
    return {
      id: `q_open_${item.id}`,
      itemId: item.id,
      priority: 'HIGH',
      question: `What is your confirmed budget range or cap for "${item.label}"?`,
      quotedContext: item.verbatimQuote ?? null,
      inputType: 'text',
      options: null,
      whyItMatters: 'Aligns scope and deliverables with a concrete budget ceiling.'
    };
  }
  if (dim === 'design' || item.category === 'DESIGN') {
    return {
      id: `q_open_${item.id}`,
      itemId: item.id,
      priority: 'MEDIUM',
      question: `What specific visual direction or reference sites define "${item.label}"?`,
      quotedContext: item.verbatimQuote ?? null,
      inputType: 'option_pills',
      options: ['Minimalist & clean', 'Bold & modern', 'Corporate & classic'],
      whyItMatters: 'Turns subjective design adjectives into an agreed visual direction.'
    };
  }
  if (dim === 'content_ownership' || item.category === 'RESPONSIBILITY') {
    return {
      id: `q_open_${item.id}`,
      itemId: item.id,
      priority: 'MEDIUM',
      question: `Who will provide and finalize "${item.label}"?`,
      quotedContext: item.verbatimQuote ?? null,
      inputType: 'option_pills',
      options: ['Client provides all', 'Freelancer drafts placeholders', 'Shared responsibility'],
      whyItMatters: 'Prevents project delays caused by unowned copy, images, or assets.'
    };
  }
  return {
    id: `q_open_${item.id}`,
    itemId: item.id,
    priority: 'HIGH',
    question: `Could you clarify the specific requirements for "${item.label}"?`,
    quotedContext: item.verbatimQuote ?? null,
    inputType: 'text',
    options: null,
    whyItMatters: 'Resolves an open scope decision before locking the project baseline.'
  };
}

/**
 * Selects the clarifying questions that still belong in a Clarity Link.
 * Strictly excludes questions linked to CONFIRMED items whenever unresolved (UNCLEAR/MISSING) items exist,
 * ensures every unresolved item has a question so genuine open decisions are never silently dropped,
 * and falls back to all open clarifying questions if the extractor emitted only CONFIRMED items alongside open questions.
 */
export function selectOpenQuestionsForBrief(
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[]
): ClarifyingQuestion[] {
  const unresolvedItems = items.filter(
    (i) => i.tier !== ('CONFIRMED' as AuditTier) && !i.superseded
  );
  if (unresolvedItems.length === 0) {
    return questions;
  }

  const unresolvedIds = new Set(unresolvedItems.map((i) => i.id));
  const selected = questions.filter((q) => unresolvedIds.has(q.itemId));
  const coveredItemIds = new Set(selected.map((q) => q.itemId));

  // Re-link any orphaned questions that match an uncovered unresolved item's dimension
  const unlinkedQuestions = questions.filter((q) => !unresolvedIds.has(q.itemId));
  for (const item of unresolvedItems) {
    if (coveredItemIds.has(item.id)) continue;
    const itemDim = getPrimaryRubricDimensionForItem(item);
    const matchingOrphanIdx = unlinkedQuestions.findIndex(
      (q) => getRubricDimensionForQuestion(q) === itemDim
    );
    if (matchingOrphanIdx !== -1) {
      const [orphan] = unlinkedQuestions.splice(matchingOrphanIdx, 1);
      selected.push({ ...orphan!, itemId: item.id });
      coveredItemIds.add(item.id);
    }
  }

  // Synthesize a clarifying question for any remaining genuine open item so none are silently dropped
  for (const item of unresolvedItems) {
    if (coveredItemIds.has(item.id)) continue;
    selected.push(buildFallbackQuestionForOpenItem(item));
    coveredItemIds.add(item.id);
  }

  return selected;
}

function parseDateValue(text: string): number | null {
  const isoMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(text);
  if (isoMatch?.[1]) {
    const ts = Date.parse(isoMatch[1]);
    return Number.isNaN(ts) ? null : ts;
  }

  const naturalMatch =
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?\b/i.exec(
      text
    );
  if (naturalMatch?.[0]) {
    const candidate = /20\d{2}/.test(naturalMatch[0])
      ? naturalMatch[0]
      : `${naturalMatch[0]}, ${new Date().getUTCFullYear()}`;
    const ts = Date.parse(candidate);
    return Number.isNaN(ts) ? null : ts;
  }
  return null;
}

function deriveDimensionStatus(
  items: VerifiedAuditItem[],
  hasOpenCollision: boolean
): RubricDimensionStatus {
  if (hasOpenCollision) return 'conflict';
  if (items.length === 0) return 'missing';
  if (items.every((i) => i.tier === 'CONFIRMED')) return 'confirmed';
  if (items.some((i) => i.tier === 'UNCLEAR' || i.tier === 'CONFIRMED')) return 'unclear';
  return 'missing';
}

export function cascadeResolveOverlappingDimensionItems(
  items: VerifiedAuditItem[],
  confirmedItemIds: Set<string>,
  delegatedItemIds: Set<string>,
  submittedAt: string,
  onSuperseded?: (supersededItem: VerifiedAuditItem, sourceItem: VerifiedAuditItem) => void,
  protectedItemIds?: Set<string>
): { items: VerifiedAuditItem[]; supersededIds: Set<string> } {
  const confirmedByDim = new Map<string, VerifiedAuditItem>();
  for (const item of items) {
    if (confirmedItemIds.has(item.id)) {
      const dim = getPrimaryRubricDimensionForItem(item);
      if (!confirmedByDim.has(dim)) {
        confirmedByDim.set(dim, item);
      }
    }
  }

  const supersededIds = new Set<string>();
  const nextItems = items.map((item) => {
    if (
      item.tier === 'CONFIRMED' ||
      confirmedItemIds.has(item.id) ||
      protectedItemIds?.has(item.id)
    ) {
      return item;
    }
    const dim = getPrimaryRubricDimensionForItem(item);
    const sourceItem = confirmedByDim.get(dim);
    if (!sourceItem) {
      return item;
    }

    supersededIds.add(item.id);
    onSuperseded?.(item, sourceItem);
    const isDelegated = delegatedItemIds.has(sourceItem.id);
    return {
      ...item,
      tier: 'CONFIRMED' as const,
      superseded: true,
      confirmationState: isDelegated ? ('CLIENT_DELEGATED' as const) : ('CLIENT_CONFIRMED' as const),
      value: sourceItem.value,
      translatedGloss: sourceItem.translatedGloss ?? item.translatedGloss ?? null,
      provenance: { source: 'Superseded via Clarity Link' as const, timestamp: submittedAt }
    };
  });

  return { items: nextItems, supersededIds };
}

export function evaluateRubricAndLint(input: {
  items: VerifiedAuditItem[];
  acceptanceCriteria?: AcceptanceCriterion[];
  existingCollisions?: ScopeCollision[];
  projectType?: ProjectType;
}): {
  rubricCoverage: RubricCoverage;
  collisions: ScopeCollision[];
  readinessBreakdown: ReadinessBreakdown;
} {
  const { items, acceptanceCriteria = [], existingCollisions = [], projectType = 'GENERAL' } = input;
  const criteriaByDeliverable = new Set(acceptanceCriteria.map((c) => c.deliverableId));

  // Preserve explicitly resolved or waived collisions from user actions
  const resolvedOrWaived = new Map<string, ScopeCollision>();
  for (const col of existingCollisions) {
    if (col.status === 'resolved' || col.status === 'waived') {
      resolvedOrWaived.set(col.id, col);
    }
  }

  const generated: ScopeCollision[] = [];

  // Preserve high-confidence AI contradictions already attached (confidence >= 4)
  for (const col of existingCollisions) {
    if (
      (col.type === 'DIRECT_CONTRADICTION' || col.type === 'SCOPE_CONTRADICTION') &&
      col.confidence >= 4 &&
      !resolvedOrWaived.has(col.id)
    ) {
      generated.push(col);
    }
  }

  // Deterministic Check 1: Client asset handoff date >= builder launch date -> CRITICAL TEMPORAL_PARADOX
  const launchCandidates = items.filter(
    (i) =>
      i.category === 'DATE' &&
      /(launch|go live|delivery|deadline|release)/i.test(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
  );
  const handoffCandidates = items.filter(
    (i) =>
      (i.category === 'RESPONSIBILITY' || i.category === 'DATE' || i.category === 'CONSTRAINT') &&
      /(content|copy|asset|photo|image|logo|branding|handoff|provide|upload)/i.test(
        `${i.label} ${i.value} ${i.verbatimQuote ?? ''}`
      )
  );

  for (const launch of launchCandidates) {
    const launchTs = parseDateValue(`${launch.value} ${launch.verbatimQuote ?? ''}`);
    if (launchTs === null) continue;
    for (const handoff of handoffCandidates) {
      if (handoff.id === launch.id) continue;
      const handoffTs = parseDateValue(`${handoff.value} ${handoff.verbatimQuote ?? ''}`);
      if (handoffTs !== null && handoffTs >= launchTs) {
        const colId = `col_temporal_${launch.id}_${handoff.id}`;
        if (!resolvedOrWaived.has(colId)) {
          generated.push({
            id: colId,
            type: 'TEMPORAL_PARADOX',
            severity: 'CRITICAL',
            title: 'Timeline Paradox: Content handoff is on or after launch date',
            description: `"${handoff.label}" (${handoff.value}) occurs on or after "${launch.label}" (${launch.value}), leaving zero build/QA buffer.`,
            clauseAId: launch.id,
            clauseBId: handoff.id,
            clauseAQuote: launch.verbatimQuote ?? launch.value,
            clauseBQuote: handoff.verbatimQuote ?? handoff.value,
            confidence: 5,
            status: 'open',
            resolution: null,
            optionA: `Move "${handoff.label}" earlier before launch`,
            optionB: `Extend "${launch.label}" after asset handoff`
          });
        }
      }
    }
  }

  // Deterministic Check 3: Multi-stakeholder / mutually exclusive scope contradiction -> CRITICAL SCOPE_CONTRADICTION
  const hasExistingScopeContradiction = generated.some(
    (c) => c.type === 'SCOPE_CONTRADICTION' || c.type === 'DIRECT_CONTRADICTION'
  );
  if (!hasExistingScopeContradiction) {
    const conflictFlagItem = items.find((i) =>
      /\b(scope conflict|contradict|mutually exclusive|stakeholder conflict)\b/i.test(i.label)
    );
    const deliverableItems = items.filter((i) => i.category === 'DELIVERABLE');
    const hasCompetingDeliverables =
      deliverableItems.length >= 2 &&
      deliverableItems.some((d) =>
        /\b(instead|push .* to q\d|no budget|waitlist|defer|postpone|except)\b/i.test(
          `${d.label} ${d.value} ${d.verbatimQuote ?? ''}`
        )
      );

    if (conflictFlagItem || hasCompetingDeliverables) {
      const clauseA = deliverableItems[0] ?? conflictFlagItem ?? items[0];
      const clauseB =
        deliverableItems[1] ??
        items.find((i) => i.id !== clauseA?.id && /\b(conflict|waitlist|portal|login|budget)\b/i.test(i.label)) ??
        conflictFlagItem ??
        clauseA;
      if (clauseA && clauseB) {
        const colId = `col_scope_contradiction_${clauseA.id}`;
        if (!resolvedOrWaived.has(colId)) {
          generated.push({
            id: colId,
            type: 'SCOPE_CONTRADICTION',
            severity: 'CRITICAL',
            title: 'Scope Contradiction: Conflicting stakeholder deliverables or priorities',
            description:
              'Multiple stakeholders or clauses propose mutually exclusive deliverables or timelines that must be aligned before locking scope.',
            clauseAId: clauseA.id,
            clauseBId: clauseB.id,
            clauseAQuote: clauseA.verbatimQuote ?? clauseA.value,
            clauseBQuote: clauseB.verbatimQuote ?? clauseB.value,
            confidence: 5,
            status: 'open',
            resolution: null,
            optionA: `Confirm primary Phase 1 deliverable ("${clauseA.label}") and defer conflicting asks`,
            optionB: `Confirm alternative deliverable ("${clauseB.label}") and remove conflicting items`
          });
        }
      }
    }
  }
  const confirmedDeliverables = items.filter(
    (i) => i.category === 'DELIVERABLE' && i.tier === 'CONFIRMED'
  );
  for (const deliv of confirmedDeliverables) {
    if (!criteriaByDeliverable.has(deliv.id)) {
      const colId = `col_done_${deliv.id}`;
      if (!resolvedOrWaived.has(colId)) {
        generated.push({
          id: colId,
          type: 'UNVERIFIABLE_DONE',
          severity: 'WARNING',
          title: `Missing pass/fail Done criteria for "${deliv.label}"`,
          description:
            'Confirmed deliverable lacks observable property, pass threshold, named approver, and reference doc.',
          clauseAId: deliv.id,
          clauseBId: null,
          clauseAQuote: deliv.verbatimQuote ?? deliv.value,
          clauseBQuote: null,
          confidence: 5,
          status: 'open',
          resolution: null,
          optionA: 'Define observable pass threshold & approver now',
          optionB: 'Accept standard QA smoke check as Done'
        });
      }
    }
  }

  const allCollisions: ScopeCollision[] = [
    ...resolvedOrWaived.values(),
    ...generated.filter((g) => !resolvedOrWaived.has(g.id))
  ];

  // Fixed 6-dimension mandatory rubric coverage
  const timelineCollision = allCollisions.some(
    (c) =>
      c.status === 'open' &&
      c.type === 'TEMPORAL_PARADOX'
  );
  const doneWarning = allCollisions.some(
    (c) => c.status === 'open' && c.type === 'UNVERIFIABLE_DONE'
  );

  const deliverablesItems = items.filter((i) => i.category === 'DELIVERABLE');
  const featureItems = items.filter((i) => i.category === 'FEATURE' || i.category === 'DESIGN');
  const ownershipItems = items.filter(
    (i) =>
      i.category === 'RESPONSIBILITY' ||
      /content|copy|photo|image|asset/i.test(`${i.label} ${i.value}`)
  );
  const timelineItems = items.filter((i) => i.category === 'DATE');
  const budgetRevItems = items.filter(
    (i) =>
      i.category === 'CONSTRAINT' ||
      /budget|price|cost|revision|round|cap/i.test(`${i.label} ${i.value}`)
  );

  const deliverablesStatus = deriveDimensionStatus(deliverablesItems, false);
  const doneStatus: RubricDimensionStatus =
    deliverablesItems.length === 0
      ? 'missing'
      : criteriaByDeliverable.size > 0 && !doneWarning
        ? 'confirmed'
        : doneWarning
          ? 'unclear'
          : 'missing';

  const rubricCoverage: RubricCoverage = {
    deliverables: deliverablesStatus,
    features_pages: deriveDimensionStatus(featureItems, false),
    content_ownership: deriveDimensionStatus(ownershipItems, false),
    timeline: deriveDimensionStatus(timelineItems, timelineCollision),
    budget_revisions: deriveDimensionStatus(budgetRevItems, false),
    definition_of_done: doneStatus
  };

  for (const dimKey of getApplicableMandatoryDimensions(projectType, items)) {
    const meta = ARCHETYPE_DIMENSION_META[dimKey];
    if (!meta) continue;
    const matched = items.filter(
      (i) =>
        i.id === `itm_arch_${dimKey}` ||
        meta.keywords.test(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
    );
    rubricCoverage[dimKey] = deriveDimensionStatus(matched, false);
  }

  // Fixed-rubric Readiness v2 calculation (with mandatory missing dimensions anchored cleanly)
  // Zero-Penalty Rule: Technical requirements are strictly optional — never penalize or count MISSING technical items.
  const effectiveItems = items.filter(
    (i) => !(i.category === 'TECHNICAL' && i.tier === ('MISSING' as AuditTier))
  );
  const confirmedCount = effectiveItems.filter((i) => i.tier === ('CONFIRMED' as AuditTier)).length;
  const unclearCount = effectiveItems.filter((i) => i.tier === ('UNCLEAR' as AuditTier)).length;
  const rawMissingCount = effectiveItems.filter((i) => i.tier === ('MISSING' as AuditTier)).length;
  const mandatoryMissingDims = Object.values(rubricCoverage).filter((v) => v === 'missing').length;
  const effectiveMissingCount = Math.max(rawMissingCount, mandatoryMissingDims);

  const totalDenom = confirmedCount + unclearCount + effectiveMissingCount;
  const basePercent = totalDenom > 0 ? Math.round((confirmedCount / totalDenom) * 100) : 0;

  const openCriticalCount = allCollisions.filter(
    (c) => c.status === 'open' && c.severity === 'CRITICAL'
  ).length;
  const openWarningCount = allCollisions.filter(
    (c) => c.status === 'open' && c.severity === 'WARNING'
  ).length;

  const penalized = Math.max(
    0,
    Math.round(basePercent - 15 * openCriticalCount - 5 * openWarningCount)
  );
  const cappedAt79 = openCriticalCount > 0;
  const finalScore = cappedAt79 ? Math.min(79, penalized) : penalized;

  return {
    rubricCoverage,
    collisions: allCollisions,
    readinessBreakdown: {
      basePercent,
      confirmedCount,
      unclearCount,
      missingCount: effectiveMissingCount,
      openCriticalCount,
      openWarningCount,
      cappedAt79,
      finalScore
    }
  };
}
