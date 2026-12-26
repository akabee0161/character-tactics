import { describe, expect, it } from 'vitest';
import { inScreen, rectInside, rectsOverlap } from '../shared/test-app';
import { CONFIRM_BACK_BTN, CONFIRM_BOX, CONFIRM_ERASE_BTN, MAIN_BTN, NEW_BTN, SOUND_BTN } from './layout';

describe('タイトルのレイアウト', () => {
  it('ボタンが画面に収まり、重ならない', () => {
    for (const r of [MAIN_BTN, NEW_BTN, SOUND_BTN, CONFIRM_BOX]) expect(inScreen(r)).toBe(true);
    expect(rectsOverlap(NEW_BTN, MAIN_BTN)).toBe(false);
  });

  it('確認の 2 つのボタンは箱の中で重ならず、「消して始める」は「最初から」の真下の位置に来ない', () => {
    expect(rectInside(CONFIRM_BACK_BTN, CONFIRM_BOX)).toBe(true);
    expect(rectInside(CONFIRM_ERASE_BTN, CONFIRM_BOX)).toBe(true);
    expect(rectsOverlap(CONFIRM_BACK_BTN, CONFIRM_ERASE_BTN)).toBe(false);
    // 「最初から」を続けて 2 回押しても、消えない
    expect(rectsOverlap(CONFIRM_ERASE_BTN, NEW_BTN)).toBe(false);
  });
});
