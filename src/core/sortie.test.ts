import { describe, expect, it } from 'vitest';
import { canChooseSortie, initialSortie, lockedIds, sortieCandidates, sortieLimit, sortieProgress, toggleSortie } from './sortie';
import { MAX_PARTY } from './constants';
import { testRegistry } from './testing';

const reg = testRegistry();
const stage = (id: string) => reg.stages.find((s) => s.id === id)!;
// s9 の時点で加わっている 8 人（並びは加わった順の例）
const M9 = ['ally05', 'ally07', 'ally09', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16'];

describe('出撃の決め方', () => {
  it('外せない仲間は負けの条件の unitLost の仲間', () => {
    expect(lockedIds(stage('stage8'))).toEqual(['roran']);
    expect(reg.stages.some((s) => lockedIds(s).join() === 'roran,mist')).toBe(true);
  });
  it('候補は roster → 加わった順 → 開始時の加入', () => {
    expect(sortieCandidates(reg, stage('stage8'), M9)).toEqual(
      ['roran', 'ines', 'mist', 'gau', ...M9, 'ally14']);
  });
  it('sortieLimit: 説得か加入の村があるステージは MAX_PARTY から勧誘の数を引く（説得 1 つなら 7）。無ければ MAX_PARTY', () => {
    expect(stage('stage6').persuasions).toHaveLength(1);
    expect(stage('stage8').persuasions).toHaveLength(1);
    expect(sortieLimit(stage('stage6'))).toBe(MAX_PARTY - 1);
    expect(sortieLimit(stage('stage8'))).toBe(MAX_PARTY - 1);
    expect(sortieLimit(stage('stage1'))).toBe(MAX_PARTY);
    expect(sortieLimit({ ...stage('stage1'), persuasions: stage('stage6').persuasions, villages: [] })).toBe(MAX_PARTY - 1);
    const recruitVillages = stage('stage3').villages.filter((v) => v.effect.type === 'recruit').length;
    expect(sortieLimit(stage('stage3'))).toBe(MAX_PARTY - stage('stage3').persuasions.length - recruitVillages);
    expect(sortieLimit({ ...stage('stage1'), persuasions: [], villages: [] })).toBe(MAX_PARTY);
  });
  it('sortieLimit: 下限は 1', () => {
    const many = Array.from({ length: MAX_PARTY + 3 }, () => stage('stage6').persuasions[0]!);
    expect(sortieLimit({ ...stage('stage6'), persuasions: many })).toBe(1);
  });
  it('前回の出撃が無いときは今の自動の 7 人（並びは候補の順。説得のあるステージ）', () => {
    expect(initialSortie(reg, stage('stage8'), M9, [])).toEqual(
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally14']);
  });
  it('前回 8 人でも 7 人に切る', () => {
    const prev = ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09', 'ally12'];
    const out = initialSortie(reg, stage('stage8'), M9, prev);
    expect(out).toHaveLength(MAX_PARTY - 1);
    expect(out).toContain('roran');
    expect(out).toContain('ally14');
  });
  it('前回の出撃を引き継ぎ、外せない仲間と開始時の加入を先に入れ、あふれた分は前回の後ろから外れる', () => {
    const prev = ['roran', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16', 'ines', 'mist'];
    expect(initialSortie(reg, stage('stage8'), M9, prev)).toEqual(
      ['roran', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16', 'ally14']);
  });
  it('前回の出撃のうち候補にいない ID・重複は飛ばし、足りない分を自動の順で埋める', () => {
    expect(initialSortie(reg, stage('stage8'), M9, ['ghost', 'ally16', 'ally16', 'ally08'])).toEqual(
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally16', 'ally14']);
  });
  it('入れる・外す・外せない・満員（説得のあるステージは 7 人）', () => {
    const s = stage('stage8');
    const c = sortieCandidates(reg, s, M9);
    const full = initialSortie(reg, s, M9, []);
    expect(toggleSortie(s, full, 'roran', c)).toEqual({ chosen: full, refusal: 'locked' });
    expect(toggleSortie(s, full, 'ally12', c)).toEqual({ chosen: full, refusal: 'full' });
    const seven = toggleSortie(s, full, 'gau', c);
    expect(seven).toEqual({ chosen: full.filter((id) => id !== 'gau'), refusal: null });
    expect(seven.chosen).toHaveLength(MAX_PARTY - 2);
    expect(toggleSortie(s, seven.chosen, 'ally12', c).chosen).toEqual(
      ['roran', 'ines', 'mist', 'ally05', 'ally07', 'ally12', 'ally14']);
    expect(toggleSortie(s, full, 'ghost', c)).toEqual({ chosen: full, refusal: null });
  });
  it('候補が上限を超えるときだけ選べる（説得のあるステージは 7 人を超えたら）', () => {
    expect(canChooseSortie(stage('stage1'), sortieCandidates(reg, stage('stage1'), []))).toBe(false);
    expect(canChooseSortie(stage('stage8'), sortieCandidates(reg, stage('stage8'), M9))).toBe(true);
    const seven = ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09'];
    expect(canChooseSortie(stage('stage8'), seven)).toBe(false);
    expect(canChooseSortie(stage('stage8'), [...seven, 'ally12'])).toBe(true);
    expect(canChooseSortie(stage('stage1'), [...seven, 'ally12'])).toBe(false);
  });
  it('開始時の加入の進行は加わるときのレベル、それ以外はセーブの値', () => {
    const party = { units: { ines: { level: 6, xp: 3 } }, members: M9, claimed: [] };
    expect(sortieProgress(stage('stage8'), party, 'ally14')).toEqual({ level: stage('stage8').joins[0]!.level, xp: 0 });
    expect(sortieProgress(stage('stage8'), party, 'ines')).toEqual({ level: 6, xp: 3 });
  });
});

describe('barred（出撃できない仲間）', () => {
  const barred = { ...stage('stage10'), barred: ['ally06'] };
  it('barred の仲間は候補に出ない', () => {
    expect(sortieCandidates(reg, barred, M9)).not.toContain('ally06');
  });
  it('前回の出撃に barred の仲間がいても、空いた枠はほかの仲間で埋まる', () => {
    const prev = ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09', 'ally06'];
    const got = initialSortie(reg, barred, M9, prev);
    expect(got).not.toContain('ally06');
    expect(got).toHaveLength(MAX_PARTY);
  });
  it('実際のステージ 10 は、前回の出撃に ガルムが いても 外して 8 人に する', () => {
    const members = [...M9, 'ally17'];
    const prev = ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09', 'ally17'];
    const got = initialSortie(reg, stage('stage10'), members, prev);
    expect(got).not.toContain('ally17');
    expect(got).toHaveLength(MAX_PARTY);
  });
});
