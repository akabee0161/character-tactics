import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import { partyIds } from '../core/party';
import { parseShotMode, shotAllyIds, withShotAllies } from './shot-mode';

describe('parseShotMode', () => {
  it('?shot が無ければ null', () => {
    expect(parseShotMode('')).toBeNull();
    expect(parseShotMode('?debug')).toBeNull();
  });
  it('?shot だけなら種は 1', () => {
    expect(parseShotMode('?shot')).toEqual({ seed: 1, allies: null });
  });
  it('?shot=42 なら種は 42', () => {
    expect(parseShotMode('?shot=42')).toEqual({ seed: 42, allies: null });
  });
  it('種が数でなければ null', () => {
    expect(parseShotMode('?shot=abc')).toBeNull();
  });
  it('ほかの指定と並んでいても読める', () => {
    expect(parseShotMode('?debug&shot=7')).toEqual({ seed: 7, allies: null });
  });
  it('allies=18 なら仲間の数 18 を読む。数でなければ null', () => {
    expect(parseShotMode('?shot&allies=18')).toEqual({ seed: 1, allies: 18 });
    expect(parseShotMode('?shot&allies=x')).toBeNull();
  });
  it('?shot が無ければ allies だけでは撮影にならない', () => {
    expect(parseShotMode('?allies=18')).toBeNull();
  });
});

describe('withShotAllies', () => {
  const reg = testRegistry();
  it('既存の定義を写して、仲間を指定の人数にする。元の registry は変えない', () => {
    const r = withShotAllies(reg, reg.units.size + 3);
    expect(r.units.size).toBe(reg.units.size + 3);
    expect(reg.units.size).toBe(15);
    const ids = shotAllyIds(reg, reg.units.size + 3);
    expect(ids).toHaveLength(3);
    for (const id of ids) expect(r.units.get(id)?.id).toBe(id);
  });
  it('写した仲間は members に入れると一覧に並ぶ', () => {
    const r = withShotAllies(reg, 18);
    expect(partyIds(r, [...r.units.keys()])).toHaveLength(18);
  });
  it('今の人数以下を指定したら何も足さない', () => {
    expect(withShotAllies(reg, 10).units.size).toBe(15);
    expect(shotAllyIds(reg, 10)).toEqual([]);
  });
});

describe('撮影の台本と写した仲間の id', () => {
  it('台本 full18 の members にある shot-ally* は、withShotAllies が足す id と同じ（本物の仲間が増えて番号がずれたら落ちる）', async () => {
    const { SAVES } = await import('../../tools/shots-scenario');
    const members = (SAVES.full18 as { members: string[] }).members.filter((id) => id.startsWith('shot-ally'));
    expect(members).toEqual(shotAllyIds(testRegistry(), 18));
  });
});
