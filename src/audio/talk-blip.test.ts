import { describe, expect, it } from 'vitest';
import { shouldBlip } from './talk-blip';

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
