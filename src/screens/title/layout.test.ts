import { describe, expect, it } from 'vitest';
import { inScreen, rectsOverlap } from '../shared/test-app';
import { CONTINUE_BTN, NEW_BTN } from './layout';

describe('タイトルのレイアウト', () => {
  it('ボタンが画面に収まり、重ならない', () => {
    expect(inScreen(NEW_BTN)).toBe(true);
    expect(inScreen(CONTINUE_BTN)).toBe(true);
    expect(rectsOverlap(NEW_BTN, CONTINUE_BTN)).toBe(false);
  });
});
