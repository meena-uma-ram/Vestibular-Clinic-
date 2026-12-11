import { describe, expect, it } from 'vitest';
import { loadCases, check } from '../validation/run.ts';

// Every clinical case in validation/cases must pass. Add cases there, not here.
describe('clinical validation cases', () => {
  for (const { file, case: c } of loadCases()) {
    it(`${c.id} (${file}): ${c.title}`, () => {
      const r = check(c);
      expect(r.failures).toEqual([]);
    });
  }
});
