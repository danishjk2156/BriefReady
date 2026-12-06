import { z } from 'zod';

/** Bump when the stored shape changes; older versions are discarded, not migrated. */
const SCHEMA_VERSION = 1;
export const PREFERENCES_STORAGE_KEY = `briefready:preferences:v${SCHEMA_VERSION}`;

export const WORK_ROLES = [
  { id: 'freelancer', label: 'Independent Freelancer' },
  { id: 'agency', label: 'Agency / Creative Studio' },
  { id: 'software-team', label: 'Software Development Team' },
  { id: 'consultant', label: 'Independent Consultant' },
  { id: 'internal-team', label: 'Internal Project Team' },
  { id: 'other', label: 'Other' },
] as const;

export const PROJECT_TYPES = [
  { id: 'websites', label: 'Websites' },
  { id: 'mobile', label: 'Mobile Applications' },
  { id: 'design', label: 'UI/UX & Product Design' },
  { id: 'ecommerce', label: 'E-commerce' },
  { id: 'software', label: 'Software Development' },
  { id: 'marketing', label: 'Marketing & Content' },
  { id: 'consulting', label: 'Consulting' },
  { id: 'other', label: 'Other' },
] as const;

export const REQUEST_SOURCES = [
  { id: 'messaging', label: 'WhatsApp / Messaging' },
  { id: 'email', label: 'Email' },
  { id: 'documents', label: 'Documents / PDFs' },
  { id: 'voice-notes', label: 'Voice Notes' },
  { id: 'in-person', label: 'In-person discussions followed by text' },
  { id: 'mixed', label: 'Mixed sources' },
] as const;

export const BRIEF_LANGUAGES = ['en', 'ta', 'hi', 'es', 'fr', 'de', 'ar'] as const;

const ids = <T extends readonly { id: string }[]>(list: T) =>
  list.map((item) => item.id) as [T[number]['id'], ...T[number]['id'][]];

const preferencesSchema = z.object({
  role: z.enum(ids(WORK_ROLES)).nullable(),
  projectTypes: z.array(z.enum(ids(PROJECT_TYPES))),
  requestSources: z.array(z.enum(ids(REQUEST_SOURCES))),
  outputLanguage: z.enum(BRIEF_LANGUAGES).nullable(),
  skipped: z.boolean(),
  completedAt: z.string().nullable(),
});

const envelopeSchema = z.object({
  version: z.literal(SCHEMA_VERSION),
  data: preferencesSchema,
});

export type UserPreferences = z.infer<typeof preferencesSchema>;
export type WorkRole = NonNullable<UserPreferences['role']>;

export const EMPTY_PREFERENCES: UserPreferences = {
  role: null,
  projectTypes: [],
  requestSources: [],
  outputLanguage: null,
  skipped: false,
  completedAt: null,
};

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** Untrusted input: anything that fails validation resets to empty. */
export function parsePreferences(raw: string | null): UserPreferences {
  if (!raw) return EMPTY_PREFERENCES;
  try {
    const parsed = envelopeSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.data : EMPTY_PREFERENCES;
  } catch {
    return EMPTY_PREFERENCES;
  }
}

export function loadPreferences(storage: ReadableStorage | undefined = browserStorage()): UserPreferences {
  if (!storage) return EMPTY_PREFERENCES;
  try {
    return parsePreferences(storage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return EMPTY_PREFERENCES;
  }
}

/** Returns false when storage is unavailable; callers continue without persistence. */
export function savePreferences(
  preferences: UserPreferences,
  storage: WritableStorage | undefined = browserStorage()
): boolean {
  if (!storage) return false;
  try {
    const envelope = { version: SCHEMA_VERSION, data: preferences };
    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}
