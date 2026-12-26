import { describe, expect, it } from 'vitest';
import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR, RANK_LABEL } from './clear-time';

const par = { gold: 60, silver: 90, bronze: 120 };

describe('formatClearTime', () => {
  it('1 分未満は秒だけ。端数は切り捨てる', () => {
    expect(formatClearTime(48.9)).toBe('48秒');
    expect(formatClearTime(0.4)).toBe('0秒');
  });
  it('1 分以上は分と秒。秒は 0 埋めしない', () => {
    expect(formatClearTime(60.9)).toBe('1分0秒');
    expect(formatClearTime(125)).toBe('2分5秒');
    expect(formatClearTime(134.2)).toBe('2分14秒');
  });
});

describe('rankFor', () => {
  it('画面に出す秒（切り捨て）で比べ、目安ちょうどを含む', () => {
    expect(rankFor(60.9, par)).toBe('gold');
    expect(rankFor(61, par)).toBe('silver');
    expect(rankFor(90.99, par)).toBe('silver');
    expect(rankFor(120.5, par)).toBe('bronze');
    expect(rankFor(121, par)).toBeNull();
  });
  it('金より速ければ金', () => {
    expect(rankFor(5, par)).toBe('gold');
  });
});

describe('RANK_LABEL / RANK_COLOR', () => {
  it('金・銀・銅の文字と色がある', () => {
    expect(RANK_LABEL).toEqual({ gold: '金', silver: '銀', bronze: '銅' });
    for (const k of ['gold', 'silver', 'bronze'] as const) expect(RANK_COLOR[k]).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('hasTimeRank（時間で評価を出すか）', () => {
  it('survive は時間が制限時間そのものになるので出さない。reach・annihilate は出す', () => {
    expect(hasTimeRank({ type: 'survive', seconds: 240 })).toBe(false);
    expect(hasTimeRank({ type: 'reach', pos: { x: 0, y: 0 }, radius: 10, by: 'any' })).toBe(true);
    expect(hasTimeRank({ type: 'annihilate' })).toBe(true);
    expect(hasTimeRank({ type: 'boss', defId: 'boss01' })).toBe(true);
  });
});

describe('rankForFallen（守り切るの評価）', () => {
  it('倒れた仲間 0 人で金、1 人で銀、2 人で銅、3 人以上は評価なし', () => {
    expect(rankForFallen(0)).toBe('gold');
    expect(rankForFallen(1)).toBe('silver');
    expect(rankForFallen(2)).toBe('bronze');
    expect(rankForFallen(3)).toBeNull();
    expect(rankForFallen(5)).toBeNull();
  });
});
