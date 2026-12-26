import { describe, expect, it } from 'vitest';
import { MAX_PARTY } from '../../core/constants';
import { inScreen } from '../shared/test-app';
import { NEXT_BTN, resultSlot } from './layout';

describe('結果のレイアウト', () => {
  it('「次へ」は画面に収まる', () => {
    expect(inScreen(NEXT_BTN)).toBe(true);
  });

  it('リザルトの 8 行が次へのボタン（NEXT_BTN）にかからない', () => {
    for (let i = 0; i < MAX_PARTY; i++) {
      const r = resultSlot(i);
      expect(inScreen(r)).toBe(true);
      expect(r.y + r.h).toBeLessThanOrEqual(NEXT_BTN.y);
    }
    // 上のメダル・記録（y 270 まで）にかからない
    expect(resultSlot(0).y).toBeGreaterThanOrEqual(280);
    expect(resultSlot(1).x).toBeGreaterThanOrEqual(resultSlot(0).x + resultSlot(0).w);
  });
});
