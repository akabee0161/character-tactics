import { describe, expect, it } from 'vitest';
import { TALK_WINDOW } from '../shared/layout';
import { inScreen } from '../shared/test-app';
import { SKIP_BTN } from './layout';

describe('会話のレイアウト', () => {
  it('とばすボタンは画面に収まる', () => {
    expect(inScreen(SKIP_BTN)).toBe(true);
  });

  it('とばすボタンは かいわウィンドウと かさならない', () => {
    expect(SKIP_BTN.y + SKIP_BTN.h).toBeLessThanOrEqual(TALK_WINDOW.y);
  });
});
