import { describe, expect, it } from 'vitest';
import { DHI_ITEMS, outcomeChange, scoreAbc, scoreDhi, DHI_MCID } from '../src/questionnaires.ts';

describe('DHI', () => {
  it('has 25 items in subscales 7 / 9 / 9', () => {
    expect(DHI_ITEMS).toHaveLength(25);
    expect(DHI_ITEMS.filter((i) => i.sub === 'P')).toHaveLength(7);
    expect(DHI_ITEMS.filter((i) => i.sub === 'E')).toHaveLength(9);
    expect(DHI_ITEMS.filter((i) => i.sub === 'F')).toHaveLength(9);
  });
  it('all yes = 100, severe; subscales 28 / 36 / 36', () => {
    const s = scoreDhi(Object.fromEntries(DHI_ITEMS.map((i) => [i.n, 'yes'])));
    expect(s).toMatchObject({ total: 100, physical: 28, emotional: 36, functional: 36, complete: true, severity: 'severe' });
  });
  it('severity bands follow Whitney 2004', () => {
    const mk = (n: number) => scoreDhi(Object.fromEntries(DHI_ITEMS.slice(0, n).map((i) => [i.n, 'sometimes']))).severity;
    expect(mk(7)).toBe('none'); // 14
    expect(mk(8)).toBe('mild'); // 16
    expect(mk(18)).toBe('moderate'); // 36
    expect(mk(25)).toBe('moderate'); // 50
    expect(scoreDhi(Object.fromEntries(DHI_ITEMS.slice(0, 14).map((i) => [i.n, 'yes']))).severity).toBe('severe'); // 56
  });
});

describe('ABC', () => {
  it('mean of items; under 67% flags fall risk', () => {
    const s = scoreAbc(Array(16).fill(60));
    expect(s.percent).toBe(60);
    expect(s.fallRisk).toBe(true);
    expect(s.level).toBe('moderate');
  });
  it('rejects out-of-range values', () => {
    expect(() => scoreAbc([120])).toThrow(RangeError);
  });
});

describe('outcome change', () => {
  it('DHI drop of 18+ is a meaningful improvement', () => {
    const c = outcomeChange(
      [
        { date: '2026-01-01', value: 58 },
        { date: '2026-02-12', value: 30 },
      ],
      DHI_MCID,
      true,
    );
    expect(c?.change).toBe(-28);
    expect(c?.meaningfulImprovement).toBe(true);
  });
});
