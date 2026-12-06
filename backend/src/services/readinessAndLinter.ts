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
  type VerifiedAuditItem
} from '../schemas/audit.schema.js';

export const ARCHETYPE_MANDATORY_DIMENSIONS: Record<ProjectType, readonly string[]> = {
  PORTFOLIO_BROCHURE: ['lead_form_routing', 'domain_hosting'],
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

export function ensureArchetypeMandatoryRequirements(
  projectType: ProjectType,
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[],
  nowIso: string = new Date().toISOString()
): { items: VerifiedAuditItem[]; questions: ClarifyingQuestion[]; addedIds: string[] } {
  const requiredDims = ARCHETYPE_MANDATORY_DIMENSIONS[projectType] ?? [];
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
        meta.keywords.test(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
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
      if (!nextQuestions.some((q) => q.itemId === existingItem.id)) {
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
      }
    }
  }

  return { items: nextItems, questions: nextQuestions, addedIds };
}

/**
 * Selects the clarifying questions that still belong in a Clarity Link.
 * Strictly excludes questions linked to CONFIRMED items whenever unresolved (UNCLEAR/MISSING) items exist;
 * falls back to all open clarifying questions if the extractor emitted only CONFIRMED items alongside open questions.
 */
export function selectOpenQuestionsForBrief(
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[]
): ClarifyingQuestion[] {
  const unresolvedIds = new Set(
    items.filter((i) => i.tier !== ('CONFIRMED' as AuditTier)).map((i) => i.id)
  );
  if (unresolvedIds.size > 0) {
    return questions.filter((q) => unresolvedIds.has(q.itemId));
  }
  return questions;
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
    if (col.type === 'DIRECT_CONTRADICTION' && col.confidence >= 4 && !resolvedOrWaived.has(col.id)) {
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

  // Deterministic Check 2: Confirmed deliverable missing 4 pass/fail acceptance fields -> WARNING UNVERIFIABLE_DONE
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

  for (const dimKey of ARCHETYPE_MANDATORY_DIMENSIONS[projectType] ?? []) {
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
  const confirmedCount = items.filter((i) => i.tier === ('CONFIRMED' as AuditTier)).length;
  const unclearCount = items.filter((i) => i.tier === ('UNCLEAR' as AuditTier)).length;
  const rawMissingCount = items.filter((i) => i.tier === ('MISSING' as AuditTier)).length;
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
