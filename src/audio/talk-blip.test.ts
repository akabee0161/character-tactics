import { describe, expect, it } from 'vitest';
import { BLIP_HZ, BLIP_KINDS, shouldBlip } from './talk-blip';

describe('BLIP_HZ', () => {
  it('種類の並びの順に高くなる', () => {
    const hz = BLIP_KINDS.map((k) => BLIP_HZ[k]);
    expect(hz).toEqual([...hz].sort((a, b) => a - b));
    expect(new Set(hz).size).toBe(hz.length);
  });
});

describe('shouldBlip', () => {
  it('2 文字に 1 回鳴り、空白と約物では鳴らない', () => {
    expect(shouldBlip(['あいう'], 0, 1)).toBe(true);
    expect(shouldBlip(['あいう'], 1, 2)).toBe(false);
    expect(shouldBlip(['あい う'], 2, 3)).toBe(false);
    expect(shouldBlip(['あい', 'うえ'], 2, 3)).toBe(true); // 2 行目へまたぐ
    expect(shouldBlip(['あいう'], 0.2, 0.9)).toBe(false); // 新しい文字が出ていない
    expect(shouldBlip(['あいう'], 0, 3)).toBe(true);
    for (const ch of ['　', '、', '。', '！', '？', '…']) expect(shouldBlip([ch], 0, 1), ch).toBe(false);
  });
});
