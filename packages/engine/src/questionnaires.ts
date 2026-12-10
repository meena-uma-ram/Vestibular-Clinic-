/**
 * Patient-reported outcome measures used for follow-up.
 *
 * DHI: Dizziness Handicap Inventory (Jacobson & Newman 1990). 25 items, yes = 4,
 *   sometimes = 2, no = 0. Subscales P (7 items, /28), E (9, /36), F (9, /36).
 *   Severity bands (Whitney et al. 2004): 16–34 mild, 36–52 moderate, ≥ 54 severe.
 *   Minimal clinically important change: 18 points (Jacobson & Newman 1990).
 * ABC: Activities-specific Balance Confidence scale (Powell & Myers 1995). 16 items,
 *   0–100 % each, score = mean. < 67 % predicts falls in older adults (Lajoie & Gallagher 2004);
 *   < 50 % low functioning, 50–80 % moderate, > 80 % high (Myers et al. 1998).
 */

export type DhiAnswer = 'yes' | 'sometimes' | 'no';
export type DhiSubscale = 'P' | 'E' | 'F';

export const DHI_ITEMS: readonly { n: number; sub: DhiSubscale; text: string }[] = [
  { n: 1, sub: 'P', text: 'Does looking up increase your problem?' },
  { n: 2, sub: 'E', text: 'Because of your problem, do you feel frustrated?' },
  { n: 3, sub: 'F', text: 'Because of your problem, do you restrict your travel for business or recreation?' },
  { n: 4, sub: 'P', text: 'Does walking down the aisle of a supermarket increase your problem?' },
  { n: 5, sub: 'F', text: 'Because of your problem, do you have difficulty getting into or out of bed?' },
  { n: 6, sub: 'F', text: 'Does your problem significantly restrict your participation in social activities?' },
  { n: 7, sub: 'F', text: 'Because of your problem, do you have difficulty reading?' },
  { n: 8, sub: 'P', text: 'Does performing more ambitious activities like sports or dancing increase your problem?' },
  { n: 9, sub: 'E', text: 'Because of your problem, are you afraid to leave your home without someone accompanying you?' },
  { n: 10, sub: 'E', text: 'Because of your problem, have you been embarrassed in front of others?' },
  { n: 11, sub: 'P', text: 'Do quick movements of your head increase your problem?' },
  { n: 12, sub: 'F', text: 'Because of your problem, do you avoid heights?' },
  { n: 13, sub: 'P', text: 'Does turning over in bed increase your problem?' },
  { n: 14, sub: 'F', text: 'Because of your problem, is it difficult for you to do strenuous housework or yard work?' },
  { n: 15, sub: 'E', text: 'Because of your problem, are you afraid people may think you are intoxicated?' },
  { n: 16, sub: 'F', text: 'Because of your problem, is it difficult for you to go for a walk by yourself?' },
  { n: 17, sub: 'P', text: 'Does walking down a sidewalk increase your problem?' },
  { n: 18, sub: 'E', text: 'Because of your problem, is it difficult for you to concentrate?' },
  { n: 19, sub: 'F', text: 'Because of your problem, is it difficult for you to walk around your house in the dark?' },
  { n: 20, sub: 'E', text: 'Because of your problem, are you afraid to stay home alone?' },
  { n: 21, sub: 'E', text: 'Because of your problem, do you feel handicapped?' },
  { n: 22, sub: 'E', text: 'Has your problem placed stress on your relationships with members of your family or friends?' },
  { n: 23, sub: 'E', text: 'Because of your problem, are you depressed?' },
  { n: 24, sub: 'F', text: 'Does your problem interfere with your job or household responsibilities?' },
  { n: 25, sub: 'P', text: 'Does bending over increase your problem?' },
];

const DHI_POINTS: Record<DhiAnswer, number> = { yes: 4, sometimes: 2, no: 0 };

export interface DhiScore {
  total: number;
  physical: number;
  emotional: number;
  functional: number;
  answered: number;
  complete: boolean;
  severity: 'none' | 'mild' | 'moderate' | 'severe';
}

/** answers indexed by item number (1–25) */
export function scoreDhi(answers: Partial<Record<number, DhiAnswer>>): DhiScore {
  const sums: Record<DhiSubscale, number> = { P: 0, E: 0, F: 0 };
  let answered = 0;
  for (const item of DHI_ITEMS) {
    const a = answers[item.n];
    if (!a) continue;
    answered++;
    sums[item.sub] += DHI_POINTS[a];
  }
  const total = sums.P + sums.E + sums.F;
  return {
    total,
    physical: sums.P,
    emotional: sums.E,
    functional: sums.F,
    answered,
    complete: answered === DHI_ITEMS.length,
    severity: dhiSeverity(total),
  };
}

export function dhiSeverity(total: number): DhiScore['severity'] {
  if (total >= 54) return 'severe';
  if (total >= 36) return 'moderate';
  if (total >= 16) return 'mild';
  return 'none';
}

export const DHI_MCID = 18;

export const ABC_ITEMS: readonly string[] = [
  'Walk around the house?',
  'Walk up or down stairs?',
  'Bend over and pick up a slipper from the front of a closet floor?',
  'Reach for a small can off a shelf at eye level?',
  'Stand on your tiptoes and reach for something above your head?',
  'Stand on a chair and reach for something?',
  'Sweep the floor?',
  'Walk outside the house to a car parked in the driveway?',
  'Get into or out of a car?',
  'Walk across a parking lot to the mall?',
  'Walk up or down a ramp?',
  'Walk in a crowded mall where people rapidly walk past you?',
  'Are bumped into by people as you walk through the mall?',
  'Step onto or off an escalator while you are holding onto a railing?',
  'Step onto or off an escalator while holding onto parcels such that you cannot hold onto the railing?',
  'Walk outside on icy sidewalks?',
];

export interface AbcScore {
  percent: number;
  answered: number;
  complete: boolean;
  level: 'low' | 'moderate' | 'high';
  fallRisk: boolean;
}

/** answers: 0–100 confidence per item (index 0–15) */
export function scoreAbc(answers: readonly (number | null | undefined)[]): AbcScore {
  const vals = answers.slice(0, ABC_ITEMS.length).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  for (const v of vals) if (v < 0 || v > 100) throw new RangeError(`ABC item out of range 0–100: ${v}`);
  const percent = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
  return {
    percent,
    answered: vals.length,
    complete: vals.length === ABC_ITEMS.length,
    level: percent < 50 ? 'low' : percent <= 80 ? 'moderate' : 'high',
    fallRisk: percent < 67,
  };
}

export interface OutcomePoint {
  date: string;
  value: number;
}

export interface OutcomeChange {
  baseline: OutcomePoint;
  latest: OutcomePoint;
  change: number;
  /** improvement reached the minimal clinically important change */
  meaningfulImprovement: boolean;
  meaningfulWorsening: boolean;
}

/**
 * Change from the first to the latest measurement.
 * lowerIsBetter: true for DHI (handicap), false for ABC (confidence).
 */
export function outcomeChange(points: readonly OutcomePoint[], mcid: number, lowerIsBetter: boolean): OutcomeChange | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const baseline = sorted[0]!;
  const latest = sorted[sorted.length - 1]!;
  const change = latest.value - baseline.value;
  const improvement = lowerIsBetter ? -change : change;
  return { baseline, latest, change, meaningfulImprovement: improvement >= mcid, meaningfulWorsening: -improvement >= mcid };
}
