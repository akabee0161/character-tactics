import { describe, expect, it } from 'vitest';
import { recruitUnitIds } from '../core/party';
import { MAX_PARTY } from '../core/constants';
import { lockedIds, sortieCandidates } from '../core/sortie';
import { expectedSave, membersBefore, randomSortie, throughStartSave } from './party';
import { createBattleState } from '../core/state';
import { applyStageClear, isStageUnlocked } from '../save/progression';
import { partyIds } from '../core/party';
import { testRegistry } from '../core/testing';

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

  it('victory.by が特定のユニットなら、そのユニットも必ず入る', () => {
    const base = stage('stage10');
    const candidates = sortieCandidates(reg, base, allMembers);
    const target = candidates.find((id) => !lockedIds(base).includes(id) && !base.persuasions.some((p) => p.persuader === id))!;
    const s = { ...base, victory: { ...base.victory, by: target } };
    for (let seed = 1; seed <= 30; seed++) {
      expect(randomSortie(reg, s, allMembers, seed)).toContain(target);
    }
  });

  it('必ず入れる仲間が MAX_PARTY 人を超えるなら、黙って切らずエラー（ステージ ID と人数入り）', () => {
    const base = stage('stage10');
    const candidates = sortieCandidates(reg, base, allMembers);
    const s = { ...base, defeat: [{ type: 'unitLost' as const, defIds: candidates.slice(0, MAX_PARTY + 1) }] };
    expect(() => randomSortie(reg, s, allMembers, 1)).toThrow(new RegExp(`必ず出す仲間が ${MAX_PARTY + 1} 人で.*${base.id}`));
  });

  it('必ず出す仲間が上限を超えたらエラー（説得のあるステージの上限は MAX_PARTY − 1）', () => {
    const base = stage('stage8');
    const candidates = sortieCandidates(reg, base, allMembers);
    const limit = MAX_PARTY - 1;
    const s = { ...base, defeat: [{ type: 'unitLost' as const, defIds: candidates.slice(0, MAX_PARTY) }] };
    expect(() => randomSortie(reg, s, allMembers, 1)).toThrow(new RegExp(`上限 ${limit} 人を超え.*${base.id}`));
  });

  it('説得のあるステージは上限の 7 人まで埋める', () => {
    const s = stage('stage8');
    for (let seed = 1; seed <= 10; seed++) expect(randomSortie(reg, s, allMembers, seed)).toHaveLength(MAX_PARTY - 1);
  });

  it('説得役が候補にいれば必ず入る（ステージ 8 の gau）', () => {
    const s = stage('stage8');
    expect(s.persuasions.map((p) => p.persuader)).toEqual(['gau']);
    for (let seed = 1; seed <= 20; seed++) {
      expect(randomSortie(reg, s, allMembers, seed)).toContain('gau');
    }
  });

  it('説得役が候補にいなければ強制しない（例外を投げず上限の 7 人まで選ぶ）', () => {
    const s = { ...stage('stage6'), roster: stage('stage6').roster.filter((id) => id !== 'mist') };
    expect(sortieCandidates(reg, s, allMembers)).not.toContain('mist');
    for (let seed = 1; seed <= 5; seed++) {
      const party = randomSortie(reg, s, allMembers, seed);
      expect(party.length).toBe(MAX_PARTY - 1);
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

describe('membersBefore', () => {
  it('ステージ 1 は空、ステージ 3 には ally05・ally16（ステージ 2 の加入）だけ', () => {
    expect(membersBefore(reg, stage('stage1'))).toEqual([]);
    expect(membersBefore(reg, stage('stage3'))).toEqual(['ally05', 'ally16']);
  });
  it('村で加わる仲間（ステージ 3 の ally07）と、次のステージの加入（ally09）が順に並ぶ', () => {
    expect(membersBefore(reg, stage('stage4'))).toEqual(['ally05', 'ally16', 'ally07']);
    expect(membersBefore(reg, stage('stage5'))).toEqual(['ally05', 'ally16', 'ally07', 'ally09']);
  });
  it('ステージ内は 加入 → 村 → 説得 の順で、重複がない', () => {
    const ids = membersBefore(reg, stage('stage10'));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.indexOf('ally10')).toBeLessThan(ids.indexOf('ally06')); // ステージ 6: joins の ally10 が persuasions の ally06 より先
    for (const id of ids) expect(recruitUnitIds(reg).has(id)).toBe(true);
  });
});

describe('expectedSave', () => {
  const s4 = stage('stage4');
  it('仲間全員が level−1〜level+1、経験値 0、前のステージはクリア済み', () => {
    const members = membersBefore(reg, s4);
    for (let seed = 1; seed <= 10; seed++) {
      const save = expectedSave(reg, s4, 10, seed);
      expect(save.members).toEqual(members);
      expect(save.clearedStageIds).toEqual(['stage1', 'stage2', 'stage3']);
      expect(save.claimed).toEqual([]);
      for (const id of partyIds(reg, members)) {
        const p = save.units[id]!;
        expect(p.level).toBeGreaterThanOrEqual(9);
        expect(p.level).toBeLessThanOrEqual(11);
        expect(p.xp).toBe(0);
      }
    }
  });
  it('シードで ±1 に散る（全員が同じ値にはならない）', () => {
    const levels = new Set<number>();
    for (let seed = 1; seed <= 10; seed++) {
      const save = expectedSave(reg, s4, 10, seed);
      for (const id of partyIds(reg, membersBefore(reg, s4))) levels.add(save.units[id]!.level);
    }
    expect([...levels].sort((a, b) => a - b)).toEqual([9, 10, 11]);
  });
  it('level 1 でも 1 を下回らず、maxLevel を超えない', () => {
    const maxLevel = reg.growth.maxLevel;
    for (let seed = 1; seed <= 10; seed++) {
      for (const [level, ok] of [[1, (v: number) => v >= 1 && v <= 2], [maxLevel, (v: number) => v >= maxLevel - 1 && v <= maxLevel]] as const) {
        const save = expectedSave(reg, s4, level, seed);
        for (const id of partyIds(reg, membersBefore(reg, s4))) expect(ok(save.units[id]!.level)).toBe(true);
      }
    }
  });
  it('同じシードなら同じ', () => {
    expect(expectedSave(reg, s4, 10, 3)).toEqual(expectedSave(reg, s4, 10, 3));
  });
  it('ステージ 1 は前のステージも仲間もいない', () => {
    const save = expectedSave(reg, stage('stage1'), 1, 1);
    expect(save.members).toEqual([]);
    expect(save.clearedStageIds).toEqual([]);
  });
});

describe('randomSortie と barred', () => {
  it('barred の仲間を選ばない', () => {
    const s = { ...stage('stage10'), barred: ['ally06'] };
    const members = membersBefore(reg, stage('stage10'));
    expect(members).toContain('ally06');
    for (let seed = 1; seed <= 40; seed++) {
      expect(randomSortie(reg, s, members, seed)).not.toContain('ally06');
    }
  });
});

describe('ボットの編成にだけ入れない仲間（BOT_EXCLUDED）', () => {
  it('ステージ 19 のピコは、ゲームでは出撃できるが、ボットは選ばない', () => {
    const s = stage('stage19');
    const members = membersBefore(reg, s);
    expect(sortieCandidates(reg, s, members)).toContain('ally11');
    for (let seed = 1; seed <= 40; seed++) {
      expect(randomSortie(reg, s, members, seed)).not.toContain('ally11');
    }
  });

  it('ほかのステージでは、ボットもピコを選ぶ', () => {
    const s = stage('stage18');
    const members = membersBefore(reg, s);
    const picks = Array.from({ length: 40 }, (_, i) => randomSortie(reg, s, members, i + 1));
    expect(picks.some((p) => p.includes('ally11'))).toBe(true);
  });
});

describe('throughStartSave', () => {
  it('6 つのアイテムを持って始まり、ステージ 10 に勝つと 11 が開く', () => {
    const save = throughStartSave(reg);
    expect([save.items, save.truthSeen, save.clearedStageIds]).toEqual([['pendant', 'book', 'flag', 'water', 'bell', 'stone'], false, []]);
    const stage10 = reg.stages.find((s) => s.id === 'stage10')!;
    const after = applyStageClear(reg, save, 'stage10', createBattleState(reg, stage10, save, 1)).save;
    expect(after.truthSeen).toBe(true);
    expect(isStageUnlocked(reg, after, reg.stages.indexOf(stage10) + 1)).toBe(true);
  });
});
