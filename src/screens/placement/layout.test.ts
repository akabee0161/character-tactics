import { describe, expect, it } from 'vitest';
import { MESSAGE_BAR } from '../shared/layout';
import { rectInside, rectsOverlap } from '../shared/test-app';
import { CONDITION_CARD_H, CONDITION_CARD_TOP, SORTIE_BTN, START_BTN, conditionCardY } from './layout';

describe('配置のレイアウト', () => {
  it('SORTIE_BTN と START_BTN が MESSAGE_BAR の中で重ならない', () => {
    expect(rectInside(SORTIE_BTN, MESSAGE_BAR)).toBe(true);
    expect(rectInside(START_BTN, MESSAGE_BAR)).toBe(true);
    expect(rectsOverlap(SORTIE_BTN, START_BTN)).toBe(false);
  });
});

describe('conditionCardY（配置の画面の勝ちの条件の札）', () => {
  const foot = (x: number, y: number) => ({ x, y });
  it('敵がいなければマップの一番上（CONDITION_CARD_TOP）', () => {
    expect(conditionCardY([], 578)).toBe(CONDITION_CARD_TOP);
  });
  it('上の敵の絵と重なるなら、その下の重ならない位置まで下げる', () => {
    const foes = [foot(250, 100)]; // 足元 y 100 の敵の絵は y 64〜104
    const y = conditionCardY(foes, 578);
    expect(y).toBeGreaterThanOrEqual(104);
    expect(y + CONDITION_CARD_H).toBeLessThanOrEqual(578);
  });
  it('札は仲間の開始位置（配置の線 maxBottom より下）に掛けない', () => {
    const foes = Array.from({ length: 60 }, (_, i) => foot(270, 70 + i * 9));
    expect(conditionCardY(foes, 578) + CONDITION_CARD_H).toBeLessThanOrEqual(578);
  });
});
