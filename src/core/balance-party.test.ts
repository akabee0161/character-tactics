import { describe, expect, it } from 'vitest';
import { recruitUnitIds } from './party';
import { MAX_PARTY } from './constants';
import { lockedIds, sortieCandidates } from './sortie';
import { randomSortie } from './balance-party';
import { testRegistry } from './testing';

const reg = testRegistry();
const stage = (id: string) => reg.stages.find((s) => s.id === id)!;
const allMembers = [...recruitUnitIds(reg)];

describe('randomSortie', () => {
  it('候補が 8 人未満なら全員（ステージ 1 は 4 人）', () => {
    expect([...randomSortie(reg, stage('stage1'), [], 1)].sort()).toEqual(['gau', 'ines', 'mist', 'roran']);
  });

  it('8 人まで埋め、重複がなく、候補の中だけ', () => {
    const s = stage('stage10');
    const candidates = sortieCandidates(reg, s, allMembers);
    expect(candidates.length).toBeGreaterThan(MAX_PARTY);
    for (let seed = 1; seed <= 20; seed++) {
      const party = randomSortie(reg, s, allMembers, seed);
      expect(party.length).toBe(MAX_PARTY);
      expect(new Set(party).size).toBe(MAX_PARTY);
      for (const id of party) expect(candidates).toContain(id);
    }
  });

  it('返す並びは sortieCandidates の並び', () => {
    const s = stage('stage10');
    const candidates = sortieCandidates(reg, s, allMembers);
    const party = randomSortie(reg, s, allMembers, 5);
    expect(party).toEqual(candidates.filter((id) => party.includes(id)));
  });

  it('外せない仲間は必ず入る（ステージ 10 は roran と mist）', () => {
    const s = stage('stage10');
    expect(lockedIds(s)).toEqual(['roran', 'mist']);
    for (let seed = 1; seed <= 20; seed++) {
      expect(randomSortie(reg, s, allMembers, seed)).toEqual(expect.arrayContaining(['roran', 'mist']));
    }
  });

  it('説得役が候補にいれば必ず入る（ステージ 8 の gau）', () => {
    const s = stage('stage8');
    expect(s.persuasions.map((p) => p.persuader)).toEqual(['gau']);
    for (let seed = 1; seed <= 20; seed++) {
      expect(randomSortie(reg, s, allMembers, seed)).toContain('gau');
    }
  });

  it('説得役が候補にいなければ強制しない（例外を投げず 8 人まで選ぶ）', () => {
    const s = { ...stage('stage6'), roster: stage('stage6').roster.filter((id) => id !== 'mist') };
    expect(sortieCandidates(reg, s, allMembers)).not.toContain('mist');
    for (let seed = 1; seed <= 5; seed++) {
      const party = randomSortie(reg, s, allMembers, seed);
      expect(party.length).toBe(MAX_PARTY);
      expect(party).not.toContain('mist');
    }
  });

  it('同じシードなら同じ、シードが違えば顔ぶれが変わる', () => {
    const s = stage('stage10');
    expect(randomSortie(reg, s, allMembers, 7)).toEqual(randomSortie(reg, s, allMembers, 7));
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) kinds.add(randomSortie(reg, s, allMembers, seed).join(','));
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });
});
