import { describe, expect, it } from 'vitest';
import { findCanal, planFor, remaining, type PositionalFindings, candidateById } from '../src/bppv.ts';

const ids = (f: PositionalFindings) => findCanal(f).working.map((c) => c.id);

describe('BPPV canal finder: standard cases', () => {
  it('right posterior canal canalolithiasis (classic Dix-Hallpike)', () => {
    const f: PositionalFindings = {
      performed: ['dhR', 'dhL'],
      dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' },
      dhL: { dir: 'none' },
    };
    expect(ids(f)).toEqual(['pccaR']);
  });

  it('left posterior canal cupulolithiasis (no latency, over a minute)', () => {
    const f: PositionalFindings = {
      performed: ['dhL', 'dhR'],
      dhL: { dir: 'upT', tor: 'L', lat: 'no', dur: 'gt60' },
      dhR: { dir: 'none' },
    };
    expect(ids(f)).toEqual(['pccuL']);
  });

  it('v85 example: neck precaution, side-lying right positive', () => {
    const f: PositionalFindings = { performed: ['slR', 'slL'], slR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, slL: { dir: 'none' } };
    expect(ids(f)).toEqual(['pccaR']);
  });

  it('right lateral canal geotropic: stronger turning right', () => {
    const f: PositionalFindings = { performed: ['dhR', 'dhL', 'roll'], dhR: { dir: 'none' }, dhL: { dir: 'none' }, roll: { dir: 'geo', str: 'R', dur: 'lt60' } };
    expect(ids(f)).toEqual(['lcgR']);
  });

  it('left lateral canal apogeotropic cupulolithiasis: weaker turning left = stronger right', () => {
    const f: PositionalFindings = { performed: ['roll'], roll: { dir: 'apo', str: 'R', dur: 'gt60' } };
    expect(ids(f)).toEqual(['lcacuL']);
  });

  it('geotropic, equal both sides: side undetermined, finder asks for bow-and-lean', () => {
    const f: PositionalFindings = { performed: ['dhR', 'dhL', 'roll'], dhR: { dir: 'none' }, dhL: { dir: 'none' }, roll: { dir: 'geo', str: 'eq' } };
    const r = findCanal(f);
    expect(r.working.map((c) => c.id)).toEqual(['lcgq']);
  });

  it('pure downbeat flags possible central positional nystagmus (refer)', () => {
    const f: PositionalFindings = { performed: ['dhR', 'dhL'], dhR: { dir: 'pureDown', lat: 'no', dur: 'gt60' }, dhL: { dir: 'pureDown', lat: 'no', dur: 'gt60' } };
    const r = findCanal(f);
    expect(r.working.map((c) => c.id)).toEqual(['central']);
    expect(planFor(r.working[0]!, { precautions: [] }).refer).toBe(true);
  });

  it('persistent downbeat without latency: anterior cupulolithiasis or central, refer', () => {
    const f: PositionalFindings = { performed: ['dhR', 'dhL'], dhR: { dir: 'downT', tor: 'unclear', lat: 'no', dur: 'gt60' }, dhL: { dir: 'none' } };
    expect(remaining(f).map((c) => c.id)).toEqual(['acp']);
  });

  it('no nystagmus with positional vertigo: possible BPPV; without vertigo: probable, resolved', () => {
    const partial: PositionalFindings = { performed: ['dhR', 'dhL', 'roll'], dhR: { dir: 'none' }, dhL: { dir: 'none' }, roll: { dir: 'none' }, vertigo: 'yes' };
    // anterior canal BPPV is still possible until the head-hanging test is done
    expect(remaining(partial).map((c) => c.id).sort()).toEqual(['acL', 'acR', 'poss']);
    expect(findCanal(partial).next).toEqual({ kind: 'test', test: 'hang' });
    const base: PositionalFindings = { ...partial, performed: ['dhR', 'dhL', 'roll', 'hang'], hang: { dir: 'none' } };
    delete base.vertigo;
    expect(ids({ ...base, vertigo: 'yes' })).toEqual(['poss']);
    expect(ids({ ...base, vertigo: 'no' })).toEqual(['prob']);
  });

  it('multi-canal: right posterior plus right lateral geotropic', () => {
    const f: PositionalFindings = {
      performed: ['dhR', 'dhL', 'roll'],
      dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' },
      dhL: { dir: 'none' },
      roll: { dir: 'geo', str: 'R', dur: 'lt60' },
    };
    const r = findCanal(f);
    expect(r.multiCanal).toBe(true);
    expect(r.working.map((c) => c.id).sort()).toEqual(['lcgR', 'pccaR']);
  });

  it('suggests the next test that splits the candidates', () => {
    const r = findCanal({ performed: [] });
    expect(r.next).toEqual({ kind: 'test', test: 'dhR' });
    const neck = findCanal({ performed: [] }, { neck: true });
    expect(neck.next).toEqual({ kind: 'test', test: 'slR' });
  });

  it('asks for the torsion when upbeat is recorded without it', () => {
    const r = findCanal({ performed: ['dhR'], dhR: { dir: 'upT' } });
    expect(r.next?.kind).toBe('field');
  });
});

describe('BPPV treatment planner', () => {
  const pcR = candidateById('pccaR')!;
  it('no precautions: Epley first, Semont alternative', () => {
    const p = planFor(pcR, { precautions: [] });
    expect(p.primary?.key).toBe('epley');
    expect(p.primary?.side).toBe('R');
    expect(p.alternatives.map((a) => a.key)).toContain('semont');
  });
  it('neck precaution: Semont, avoid Epley', () => {
    const p = planFor(pcR, { precautions: ['neck'] });
    expect(p.primary?.key).toBe('semont');
    expect(p.avoid.map((a) => a.what).join()).toMatch(/Epley/);
  });
  it('neck and mobility limits: modified Epley on a tilting couch', () => {
    const p = planFor(pcR, { precautions: ['neck'], age: 84 });
    expect(p.primary?.key).toBe('mepley');
    expect(p.primary?.modified).toBe(true);
  });
  it('lateral geotropic in pregnancy: Gufoni, avoid face-down BBQ roll', () => {
    const p = planFor(candidateById('lcgL')!, { precautions: ['preg'] });
    expect(p.primary?.key).toBe('gufoniGeo');
    expect(p.avoid[0]?.what).toBe('BBQ roll');
  });
  it('apogeotropic: Appiani then Gufoni', () => {
    expect(planFor(candidateById('lcacuR')!, { precautions: [] }).primary?.key).toBe('appGuf');
  });
  it('anterior canal with neck precaution: modified Yacovino', () => {
    expect(planFor(candidateById('acR')!, { precautions: ['vasc'] }).primary?.key).toBe('myac');
  });
  it('side unknown: no maneuver until the side is found', () => {
    const p = planFor(candidateById('lcgq')!, { precautions: [] });
    expect(p.primary).toBeNull();
  });
  it('repositioning is stated as first line over rehabilitation', () => {
    expect(planFor(pcR, { precautions: [] }).notes.join(' ')).toMatch(/first-line/);
  });
});
