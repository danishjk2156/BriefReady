import { describe, expect, it } from 'vitest';
import { ATLAS_STATUS, ATLAS_STATUS_ORDER } from './status';

describe('ATLAS_STATUS', () => {
  it('defines all seven statuses', () => {
    expect([...ATLAS_STATUS_ORDER].sort()).toEqual(
      ['CONFIRMED', 'CONFLICT', 'EXCLUDED', 'MISSING', 'PROPOSED', 'SUPERSEDED', 'UNCLEAR']
    );
  });

  it('never gives Missing and Excluded the same treatment', () => {
    const { MISSING, EXCLUDED } = ATLAS_STATUS;
    expect(MISSING.label).not.toBe(EXCLUDED.label);
    expect(MISSING.hex).not.toBe(EXCLUDED.hex);
    expect(MISSING.pattern).toBe('dashed');
    expect(EXCLUDED.pattern).toBe('hatched');
    expect(MISSING.marker).not.toBe(EXCLUDED.marker);
  });

  it('uses the Forest Ink / Verdigris / Copper spec colours for the core statuses', () => {
    expect(ATLAS_STATUS.CONFIRMED.hex).toBe('#246B59');
    expect(ATLAS_STATUS.UNCLEAR.hex).toBe('#D0B17C');
    expect(ATLAS_STATUS.MISSING.hex).toBe('#7C7E77');
    expect(ATLAS_STATUS.CONFLICT.hex).toBe('#BF7658');
    expect(ATLAS_STATUS.PROPOSED.hex).toBe('#58738E');
  });
});
