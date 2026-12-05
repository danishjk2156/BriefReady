import { describe, expect, it } from 'vitest'
import {
  getSpeechLocale,
  isRtlLanguage,
  OUTPUT_LANGUAGES,
  SPEECH_LANGUAGES,
} from '@/lib/i18n'
import {
  computeReadinessStats,
  countProvenanceSources,
  sliceByVerifiedOffset,
} from '@/lib/readiness'
import type { AuditItem } from '@/types/brief'

const makeItem = (
  id: string,
  tier: AuditItem['tier'],
  source: AuditItem['provenance']['source'] = 'Original Request'
): AuditItem => ({
  id,
  category: 'FEATURE',
  label: `Item ${id}`,
  value: tier === 'MISSING' ? 'To be confirmed' : 'Confirmed detail',
  tier,
  provenance: { source, timestamp: '2026-12-05T10:00:00Z' },
})

describe('computeReadinessStats', () => {
  it('returns 0 when there are no items', () => {
    expect(computeReadinessStats([])).toEqual({
      confirmedCount: 0,
      unclearCount: 0,
      missingCount: 0,
      totalCount: 0,
      score: 0,
    })
  })

  it('computes round((Confirmed / (Confirmed + Unclear + Missing)) * 100)', () => {
    const items = [
      makeItem('1', 'CONFIRMED'),
      makeItem('2', 'CONFIRMED'),
      makeItem('3', 'UNCLEAR'),
      makeItem('4', 'MISSING'),
      makeItem('5', 'MISSING'),
      makeItem('6', 'MISSING'),
    ]
    // 2 / 6 = 33.333... -> rounded 33
    expect(computeReadinessStats(items)).toEqual({
      confirmedCount: 2,
      unclearCount: 1,
      missingCount: 3,
      totalCount: 6,
      score: 33,
    })
  })
})

describe('sliceByVerifiedOffset', () => {
  it('safely slices before, highlighted, and after segments', () => {
    const raw = 'Need a modern 5-page site ASAP.'
    const seg = sliceByVerifiedOffset(raw, { start: 14, end: 25 })
    expect(seg).toEqual({
      before: 'Need a modern ',
      highlighted: '5-page site',
      after: ' ASAP.',
    })
  })

  it('returns null for out-of-bounds or invalid offsets', () => {
    expect(sliceByVerifiedOffset('hello', { start: -1, end: 3 })).toBeNull()
    expect(sliceByVerifiedOffset('hello', { start: 3, end: 10 })).toBeNull()
    expect(sliceByVerifiedOffset('hello', { start: 3, end: 3 })).toBeNull()
  })
})

describe('countProvenanceSources & i18n helpers', () => {
  it('counts all 4 provenance sources accurately', () => {
    const counts = countProvenanceSources([
      makeItem('1', 'CONFIRMED', 'Original Request'),
      makeItem('2', 'CONFIRMED', 'Clarity Link'),
      makeItem('3', 'UNCLEAR', 'Manual Edit'),
      makeItem('4', 'CONFIRMED', 'Change Order'),
    ])
    expect(counts).toEqual({
      'Original Request': 1,
      'Clarity Link': 1,
      'Manual Edit': 1,
      'Change Order': 1,
    })
  })

  it('identifies RTL languages and limits speech-to-text to Tamil, English, and Hindi', () => {
    expect(isRtlLanguage('ar')).toBe(true)
    expect(isRtlLanguage('ar-SA')).toBe(true)
    expect(isRtlLanguage('ta')).toBe(false)
    expect(SPEECH_LANGUAGES.map((l) => l.code)).toEqual(['en', 'ta', 'hi'])
    expect(OUTPUT_LANGUAGES.length).toBeGreaterThan(3)
    expect(getSpeechLocale('ta')).toBe('ta-IN')
    expect(getSpeechLocale('hi')).toBe('hi-IN')
    expect(getSpeechLocale('en')).toBe('en-US')
  })
})
