import type {
  AuditItem,
  ClientQuestion,
  ItemCategory,
  ScopeDiffItem,
} from '@/types/brief';

/**
 * Illustrative marketing content. Everything here is hand-written, typed with the
 * same shapes the workspace uses, and never presented as a live result.
 */

export interface DemoExample {
  id: 'website' | 'ecommerce' | 'mobile';
  tabLabel: string;
  message: string;
  items: AuditItem[];
  questions: ClientQuestion[];
}

const DEMO_TIMESTAMP = '2026-01-12T09:00:00.000Z';

interface QuotedSpec {
  id: string;
  category: ItemCategory;
  label: string;
  value: string;
  tier: 'CONFIRMED' | 'UNCLEAR';
  quote: string;
  vagueTerm?: string;
}

function quoted(message: string, spec: QuotedSpec): AuditItem {
  const start = message.indexOf(spec.quote);
  if (start < 0) throw new Error(`Demo quote not found in message: "${spec.quote}"`);
  return {
    id: spec.id,
    category: spec.category,
    label: spec.label,
    value: spec.value,
    tier: spec.tier,
    verbatimQuote: spec.quote,
    verifiedOffset: { start, end: start + spec.quote.length },
    vagueTerm: spec.vagueTerm ?? null,
    provenance: { source: 'Original Request', timestamp: DEMO_TIMESTAMP },
  };
}

function missing(id: string, category: ItemCategory, label: string): AuditItem {
  return {
    id,
    category,
    label,
    value: 'To be confirmed',
    tier: 'MISSING',
    verbatimQuote: null,
    verifiedOffset: null,
    vagueTerm: null,
    provenance: { source: 'Original Request', timestamp: DEMO_TIMESTAMP },
  };
}

function question(
  id: string,
  itemId: string,
  priority: ClientQuestion['priority'],
  text: string,
  inputType: ClientQuestion['inputType'],
  options?: string[],
  quotedContext?: string
): ClientQuestion {
  return { id, itemId, priority, question: text, inputType, options, quotedContext: quotedContext ?? null };
}

export const CANONICAL_DEMO_PROJECT_ID = 'brf_portfolio_demo';
export const CANONICAL_DEMO_TITLE = 'Portfolio Website Project';

const WEBSITE_MESSAGE =
  'Need a modern portfolio website ASAP with five pages and a contact form.';
const SHOP_MESSAGE =
  'We want an online shop for our handmade candles. It needs a cart, card payments and maybe discount codes. Should feel premium. Launch before the holiday season.';
const APP_MESSAGE =
  'Build a mobile app for our gym where members can book classes. iOS first, Android later if it goes well. Make it simple and fast.';

export const DEMO_EXAMPLES: DemoExample[] = [
  {
    id: 'website',
    tabLabel: 'Portfolio website',
    message: WEBSITE_MESSAGE,
    items: [
      quoted(WEBSITE_MESSAGE, { id: 'w1', category: 'DELIVERABLE', label: 'Portfolio website', value: 'Portfolio website', tier: 'CONFIRMED', quote: 'portfolio website' }),
      quoted(WEBSITE_MESSAGE, { id: 'w2', category: 'DELIVERABLE', label: 'Five pages', value: 'Five pages', tier: 'CONFIRMED', quote: 'five pages' }),
      quoted(WEBSITE_MESSAGE, { id: 'w3', category: 'FEATURE', label: 'Contact form', value: 'Contact form', tier: 'CONFIRMED', quote: 'contact form' }),
      quoted(WEBSITE_MESSAGE, { id: 'w4', category: 'CONSTRAINT', label: 'Design direction', value: 'modern (needs reference examples)', tier: 'UNCLEAR', quote: 'modern', vagueTerm: 'modern' }),
      quoted(WEBSITE_MESSAGE, { id: 'w5', category: 'DATE', label: 'Delivery timeline', value: 'ASAP (not a calendar date)', tier: 'UNCLEAR', quote: 'ASAP', vagueTerm: 'ASAP' }),
      missing('w6', 'RESPONSIBILITY', 'Who supplies content and images'),
      missing('w7', 'DELIVERABLE', 'Which five pages are required'),
    ],
    questions: [
      question('wq1', 'w5', 'HIGH', 'What exact date does the portfolio website need to go live?', 'date_picker', undefined, 'ASAP'),
      question('wq2', 'w6', 'HIGH', 'Who supplies content and images for the five pages?', 'option_pills', ['Client supplies all', 'Freelancer writes copy', 'We split it']),
      question('wq3', 'w4', 'MEDIUM', 'Which portfolio websites match what you mean by "modern"?', 'text', undefined, 'modern'),
      question('wq4', 'w7', 'MEDIUM', 'Which five pages are required for launch?', 'text'),
    ],
  },
  {
    id: 'ecommerce',
    tabLabel: 'E-commerce project',
    message: SHOP_MESSAGE,
    items: [
      quoted(SHOP_MESSAGE, { id: 'e1', category: 'DELIVERABLE', label: 'Primary deliverable', value: 'Online shop for handmade candles', tier: 'CONFIRMED', quote: 'online shop' }),
      quoted(SHOP_MESSAGE, { id: 'e2', category: 'FEATURE', label: 'Shopping cart', value: 'Cart', tier: 'CONFIRMED', quote: 'cart' }),
      quoted(SHOP_MESSAGE, { id: 'e3', category: 'FEATURE', label: 'Card payments', value: 'Card payments', tier: 'CONFIRMED', quote: 'card payments' }),
      quoted(SHOP_MESSAGE, { id: 'e4', category: 'FEATURE', label: 'Discount codes', value: 'Hedged with "maybe"', tier: 'UNCLEAR', quote: 'maybe discount codes', vagueTerm: 'maybe' }),
      quoted(SHOP_MESSAGE, { id: 'e5', category: 'CONSTRAINT', label: 'Look and feel', value: '"premium" has no definition', tier: 'UNCLEAR', quote: 'premium', vagueTerm: 'premium' }),
      quoted(SHOP_MESSAGE, { id: 'e6', category: 'DATE', label: 'Launch window', value: 'No calendar date given', tier: 'UNCLEAR', quote: 'before the holiday season' }),
      missing('e7', 'DELIVERABLE', 'Number of products'),
      missing('e8', 'CONSTRAINT', 'Shipping and tax rules'),
      missing('e9', 'CONSTRAINT', 'Payment provider'),
    ],
    questions: [
      question('eq1', 'e6', 'HIGH', 'What is the last day the shop can go live?', 'date_picker', undefined, 'before the holiday season'),
      question('eq2', 'e4', 'HIGH', 'Should discount codes be part of this project?', 'binary_toggle', ['Yes', 'No'], 'maybe discount codes'),
      question('eq3', 'e7', 'MEDIUM', 'How many products will the shop launch with?', 'text'),
    ],
  },
  {
    id: 'mobile',
    tabLabel: 'Mobile app project',
    message: APP_MESSAGE,
    items: [
      quoted(APP_MESSAGE, { id: 'm1', category: 'DELIVERABLE', label: 'Primary deliverable', value: 'Mobile app for a gym', tier: 'CONFIRMED', quote: 'mobile app' }),
      quoted(APP_MESSAGE, { id: 'm2', category: 'FEATURE', label: 'Class booking', value: 'Members can book classes', tier: 'CONFIRMED', quote: 'book classes' }),
      quoted(APP_MESSAGE, { id: 'm3', category: 'CONSTRAINT', label: 'First platform', value: 'iOS first', tier: 'CONFIRMED', quote: 'iOS first' }),
      quoted(APP_MESSAGE, { id: 'm4', category: 'CONSTRAINT', label: 'Android', value: 'Conditional on "if it goes well"', tier: 'UNCLEAR', quote: 'Android later if it goes well' }),
      quoted(APP_MESSAGE, { id: 'm5', category: 'CONSTRAINT', label: 'Ease and speed', value: '"simple and fast" has no measure', tier: 'UNCLEAR', quote: 'simple and fast', vagueTerm: 'simple' }),
      missing('m6', 'RESPONSIBILITY', 'Who manages the class schedule'),
      missing('m7', 'DATE', 'Launch date'),
      missing('m8', 'FEATURE', 'Paying for classes'),
    ],
    questions: [
      question('mq1', 'm7', 'HIGH', 'When does the app need to be in the App Store?', 'date_picker'),
      question('mq2', 'm4', 'HIGH', 'What has to happen for Android to start?', 'text', undefined, 'Android later if it goes well'),
      question('mq3', 'm6', 'MEDIUM', 'Who adds and edits classes after launch?', 'option_pills', ['Gym staff', 'You', 'Not decided']),
    ],
  },
];

const SCOPE_BASELINE =
  'Five pages: Home, Projects, About, Journal, Contact. Contact form included. Client supplies all content and images.';
const SCOPE_NEW_MESSAGE =
  'Can you route the contact form to two inboxes? Also add a blog with comments, and an online store for prints.';

const SCOPE_BASELINE_SPECS: Omit<QuotedSpec, 'tier'>[] = [
  { id: 'sb1', category: 'DELIVERABLE', label: 'Pages', value: 'Home, Projects, About, Journal, Contact', quote: 'Five pages: Home, Projects, About, Journal, Contact' },
  { id: 'sb2', category: 'FEATURE', label: 'Contact form', value: 'Included', quote: 'Contact form included' },
  { id: 'sb3', category: 'RESPONSIBILITY', label: 'Content & images', value: 'Client supplies all content and images', quote: 'Client supplies all content and images' },
];
const SCOPE_BASELINE_ITEMS: AuditItem[] = SCOPE_BASELINE_SPECS.map((spec) =>
  quoted(SCOPE_BASELINE, { ...spec, tier: 'CONFIRMED' })
);

const SCOPE_DIFFS: ScopeDiffItem[] = [
  {
    id: 'sg1',
    requestedText: 'Send the contact form to two inboxes',
    verdict: 'IN_SCOPE',
    newMessageQuote: 'route the contact form to two inboxes',
    baselineQuote: 'Contact form included',
    rationale: 'The agreed contact form already exists; routing its destination is configuration, not a new feature.',
    suggestedImpact: 'No change order',
  },
  {
    id: 'sg2',
    requestedText: 'Blog with comments',
    verdict: 'GREY_AREA',
    newMessageQuote: 'a blog with comments',
    baselineQuote: 'Journal',
    rationale: 'A Journal page is agreed. Comment moderation, user accounts and a post archive were not scoped.',
    suggestedImpact: 'Clarify before quoting',
  },
  {
    id: 'sg3',
    requestedText: 'Online store for prints',
    verdict: 'OUT_OF_SCOPE',
    newMessageQuote: 'an online store for prints',
    baselineQuote: null,
    rationale: 'Nothing in the agreed five pages or contact form covers e-commerce checkout or print fulfilment.',
    suggestedImpact: 'Needs a change order',
  },
];

export const SCOPE_GUARD_DEMO = {
  projectId: CANONICAL_DEMO_PROJECT_ID,
  projectTitle: CANONICAL_DEMO_TITLE,
  baseline: SCOPE_BASELINE,
  baselineItems: SCOPE_BASELINE_ITEMS,
  newMessage: SCOPE_NEW_MESSAGE,
  diffs: SCOPE_DIFFS,
  changeOrderReply:
    'Thanks for the ideas. Routing the contact form to two inboxes is covered by our agreed Portfolio Website scope, so I will include it. A blog with comments goes beyond the Journal page we scoped, and an online store for prints is outside the locked baseline. I can send a short change order with pricing and timeline for both — would you like me to draft it?',
};
