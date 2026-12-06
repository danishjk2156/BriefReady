import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import { item, makeBrief } from './fixtures';

describe('buildHistory', () => {
  it('groups original-request items into one extraction event', () => {
    const brief = makeBrief({ items: [item({ id: 'a' }), item({ id: 'b' })] });
    const events = buildHistory(brief);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: 'Original Request', title: '2 requirements extracted from the original message' });
  });

  it('uses the singular for one requirement', () => {
    expect(buildHistory(makeBrief())[0].title).toBe('1 requirement extracted from the original message');
  });

  it('counts every item as extracted even after edits overwrote their provenance', () => {
    const edited = item({ id: 'b', provenance: { source: 'Manual Edit', timestamp: '2026-01-02T10:00:00.000Z' } });
    const answered = item({ id: 'c', provenance: { source: 'Clarity Link', timestamp: '2026-01-03T10:00:00.000Z' } });
    const events = buildHistory(makeBrief({ items: [item({ id: 'a' }), edited, answered] }));
    const extraction = events.find((e) => e.source === 'Original Request');
    expect(extraction).toMatchObject({ title: '3 requirements extracted from the original message', at: '2026-01-01T10:00:00.000Z' });
  });

  it('omits the extraction event when no item keeps an original-request time', () => {
    const edited = item({ id: 'b', provenance: { source: 'Manual Edit', timestamp: '2026-01-02T10:00:00.000Z' } });
    expect(buildHistory(makeBrief({ items: [edited] })).map((e) => e.source)).toEqual(['Manual Edit']);
  });

  it('lists manual edits with their own source and time', () => {
    const edited = item({ id: 'b', label: 'Budget', value: '$2k', provenance: { source: 'Manual Edit', timestamp: '2026-01-02T10:00:00.000Z' } });
    const events = buildHistory(makeBrief({ items: [item({ id: 'a' }), edited] }));
    expect(events[0]).toMatchObject({ source: 'Manual Edit', title: 'Budget updated', detail: '$2k', at: '2026-01-02T10:00:00.000Z' });
  });

  it('shows client answers once, from the receipt, not again from item provenance', () => {
    const answered = item({ id: 'b', label: 'Budget', provenance: { source: 'Clarity Link', timestamp: '2026-01-03T10:00:00.000Z' } });
    const brief = makeBrief({
      items: [item({ id: 'a' }), answered],
      clarityReceipt: [{ itemId: 'b', label: 'Budget', question: 'How much?', answer: '$2k', isCustom: false, answeredAt: '2026-01-03T10:00:00.000Z' }],
    });
    const events = buildHistory(brief).filter((e) => e.source === 'Clarity Link');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ title: 'Client answered: Budget', detail: 'How much? → $2k' });
  });

  it('keeps Clarity Link items that have no receipt entry', () => {
    const answered = item({ id: 'b', provenance: { source: 'Clarity Link', timestamp: '2026-01-03T10:00:00.000Z' } });
    expect(buildHistory(makeBrief({ items: [answered] })).map((e) => e.id)).toContain('item:b');
  });

  it('adds link submission and baseline lock events and sorts newest first', () => {
    const brief = makeBrief({
      items: [item({ id: 'a' })],
      activeClarityLink: { token: 't', url: 'u', expiresAt: 'e', status: 'SUBMITTED', submittedAt: '2026-01-03T10:00:00.000Z' },
      isLocked: true,
      lockedAt: '2026-01-04T10:00:00.000Z',
    });
    const events = buildHistory(brief);
    expect(events.map((e) => e.source)).toEqual(['Baseline Lock', 'Clarity Link', 'Original Request']);
    expect(events[1].title).toBe('Client submitted the Clarity Link');
  });

  it('ignores a link that was not submitted and unparseable times', () => {
    const brief = makeBrief({
      items: [item({ id: 'a', provenance: { source: 'Original Request', timestamp: 'nope' } })],
      activeClarityLink: { token: 't', url: 'u', expiresAt: 'e', status: 'ACTIVE', submittedAt: null },
      lockedAt: 'also-bad',
    });
    expect(buildHistory(brief)).toEqual([]);
  });
});
