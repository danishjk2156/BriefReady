import { describe, expect, it } from 'vitest';
import {
  EMPTY_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  loadPreferences,
  parsePreferences,
  savePreferences,
  type UserPreferences,
} from './preferences';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

const COMPLETE: UserPreferences = {
  role: 'freelancer',
  projectTypes: ['websites', 'ecommerce'],
  requestSources: ['messaging'],
  outputLanguage: 'ta',
  skipped: false,
  completedAt: '2026-12-05T10:00:00.000Z',
};

describe('preferences', () => {
  it('uses a versioned storage key', () => {
    expect(PREFERENCES_STORAGE_KEY).toMatch(/:v\d+$/);
  });

  it('returns empty preferences when nothing is stored', () => {
    expect(loadPreferences(fakeStorage())).toEqual(EMPTY_PREFERENCES);
  });

  it('round-trips saved preferences', () => {
    const storage = fakeStorage();
    expect(savePreferences(COMPLETE, storage)).toBe(true);
    expect(loadPreferences(storage)).toEqual(COMPLETE);
  });

  it('falls back to empty on corrupt JSON', () => {
    expect(parsePreferences('{not json')).toEqual(EMPTY_PREFERENCES);
  });

  it('falls back to empty on a different schema version', () => {
    const raw = JSON.stringify({ version: 99, data: COMPLETE });
    expect(parsePreferences(raw)).toEqual(EMPTY_PREFERENCES);
  });

  it('rejects unknown option values instead of trusting storage', () => {
    const raw = JSON.stringify({
      version: 1,
      data: { ...COMPLETE, role: 'wizard', outputLanguage: 'xx' },
    });
    expect(parsePreferences(raw)).toEqual(EMPTY_PREFERENCES);
  });

  it('survives storage that throws on read or write', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadPreferences(throwing)).toEqual(EMPTY_PREFERENCES);
    expect(savePreferences(COMPLETE, throwing)).toBe(false);
  });

  it('never stores free-text project data', () => {
    const storage = fakeStorage();
    savePreferences(COMPLETE, storage);
    const stored = JSON.parse(storage.data[PREFERENCES_STORAGE_KEY]);
    expect(Object.keys(stored.data).sort()).toEqual(
      ['completedAt', 'outputLanguage', 'projectTypes', 'requestSources', 'role', 'skipped']
    );
  });
});
