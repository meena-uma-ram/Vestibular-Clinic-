import type { Identity, VisitData } from './schemas.ts';

/** Synthetic teaching cases. Every name is fictional and marked as a teaching case. */
export const TEACHING_CASES: { identity: Identity; daysAgo: number; visit: Partial<VisitData>; dhi?: [number, number][] }[] = [
  {
    identity: { name: 'TEACHING · Case 1 · classic posterior canal', sex: 'female', notes: 'Synthetic case' },
    daysAgo: 21,
    visit: {
      complaint: 'Brief spinning when rolling over in bed and looking up, for 2 weeks.',
      age: 62,
      precautions: [],
      positional: { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60', latencySec: 3, durationSec: 22 }, dhL: { dir: 'none' } },
    },
    dhi: [
      [21, 48],
      [7, 14],
    ],
  },
  {
    identity: { name: 'TEACHING · Case 2 · neck precautions', sex: 'female', notes: 'Synthetic case' },
    daysAgo: 14,
    visit: {
      complaint: 'Positional vertigo; cervical spondylosis with limited neck movement.',
      age: 71,
      precautions: ['neck'],
      positional: { performed: ['slR', 'slL'], slR: { dir: 'none' }, slL: { dir: 'upT', tor: 'L', lat: 'yes', dur: 'lt60' } },
    },
  },
  {
    identity: { name: 'TEACHING · Case 3 · lateral canal, geotropic', sex: 'male', notes: 'Synthetic case' },
    daysAgo: 10,
    visit: {
      complaint: 'Intense vertigo turning in bed to either side, worse to the left.',
      age: 55,
      positional: {
        performed: ['dhR', 'dhL', 'roll'],
        dhR: { dir: 'horiz' },
        dhL: { dir: 'horiz' },
        roll: { dir: 'geo', str: 'L', dur: 'lt60' },
      },
    },
  },
  {
    identity: { name: 'TEACHING · Case 4 · acute vestibular syndrome, peripheral', sex: 'male', notes: 'Synthetic case' },
    daysAgo: 5,
    visit: {
      complaint: 'Sudden continuous vertigo with vomiting since yesterday; no hearing change, no neurological symptoms.',
      age: 44,
      hints: {
        gate: { continuous: 'yes', sinceOnset: '1to7d', nystagmus: 'spontaneous', redFlags: 'none', neckSafe: 'yes' },
        exam: { headImpulseR: 'abnormal', headImpulseL: 'normal', nystagmus: 'unidirectional', nystagmusDir: 'L', skew: 'none', hearing: 'normal', gait: 1 },
      },
    },
  },
  {
    identity: { name: 'TEACHING · Case 5 · acute vestibular syndrome, central', sex: 'female', notes: 'Synthetic case' },
    daysAgo: 2,
    visit: {
      complaint: 'Continuous dizziness and unsteadiness for 10 hours; hypertension and diabetes.',
      age: 68,
      hints: {
        gate: { continuous: 'yes', sinceOnset: 'lt24h', nystagmus: 'spontaneous', redFlags: 'none', neckSafe: 'yes' },
        exam: { headImpulseR: 'normal', headImpulseL: 'normal', nystagmus: 'directionChanging', skew: 'present', hearing: 'normal', gait: 2 },
      },
    },
  },
  {
    identity: { name: 'TEACHING · Case 6 · pure downbeat (refer)', sex: 'male', notes: 'Synthetic case' },
    daysAgo: 1,
    visit: {
      complaint: 'Dizziness lying down; unsteady walking for months.',
      age: 77,
      positional: {
        performed: ['dhR', 'dhL'],
        dhR: { dir: 'pureDown', lat: 'no', dur: 'gt60' },
        dhL: { dir: 'pureDown', lat: 'no', dur: 'gt60' },
      },
    },
  },
];
