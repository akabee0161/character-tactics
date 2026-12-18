import { describe, expect, it } from 'vitest';
import { inScreen, rectsOverlap } from '../shared/test-app';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';

describe('負けのレイアウト', () => {
  it('ボタンが画面に収まり、重ならない', () => {
    expect(inScreen(RETRY_BTN)).toBe(true);
    expect(inScreen(TO_SELECT_BTN)).toBe(true);
    expect(rectsOverlap(RETRY_BTN, TO_SELECT_BTN)).toBe(false);
  });
});
