import type { Identity, VisitData } from './schemas.ts';

/** Synthetic teaching cases. Every name is fictional and marked as a teaching case. */
export const TEACHING_CASES: { identity: Identity; daysAgo: number; visit: Partial<VisitData>; dhi?: [number, number][] }[] = [
  {
    identity: { name: 'TEACHING · Case 1 · classic posterior canal', sex: 'female', notes: 'Synthetic case' },
    daysAgo: 21,
    visit: {
      complaint: 'Brief spinning when rolling over in bed and looking up, for 2 weeks.',
      history: { feel: ['spin'], onset: 'sudden', course: 'recurrent', dur: 'seconds', freq: 'daily', nEp: '10plus', between: 'normal', trig: ['lying', 'lookUp'], ear: ['none'], neuro: ['none'], mig: ['none'], auto: ['nausea'], pre: ['none'], med: ['htn'], falls: 'none' },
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
      history: { feel: ['spin'], onset: 'sudden', course: 'recurrent', dur: 'seconds', trig: ['lying'], ear: ['none'], neuro: ['none'], mig: ['none'], auto: ['nausea'], pre: ['none'], med: ['neck', 'osteo'], falls: 'near' },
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
      history: { feel: ['spin'], onset: 'sudden', course: 'recurrent', dur: 'seconds', trig: ['lying'], ear: ['none'], neuro: ['none'], mig: ['none'], auto: ['nausea'], pre: ['none'], med: ['none'], falls: 'none' },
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
      history: { feel: ['spin'], onset: 'sudden', course: 'single', dur: 'days', trig: ['headMove'], ear: ['none'], neuro: ['none'], mig: ['none'], auto: ['nausea'], pre: ['viral'], med: ['none'], falls: 'none' },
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
      history: { feel: ['spin', 'unsteady'], onset: 'sudden', course: 'single', dur: 'h12to3d', trig: ['spontaneous'], ear: ['none'], neuro: ['none'], mig: ['none'], auto: ['nausea'], pre: ['none'], med: ['htn', 'diabetes', 'smoker'], falls: 'none' },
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
      history: { feel: ['unsteady', 'spin'], onset: 'gradual', course: 'chronic', dur: 'constant', trig: ['lying', 'dark'], ear: ['none'], neuro: ['ataxia'], mig: ['none'], auto: ['none'], pre: ['none'], med: ['none'], falls: 'multiple', aid: 'stick' },
      age: 77,
      positional: {
        performed: ['dhR', 'dhL'],
        dhR: { dir: 'pureDown', lat: 'no', dur: 'gt60' },
        dhL: { dir: 'pureDown', lat: 'no', dur: 'gt60' },
      },
    },
  },
];
