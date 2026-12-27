import { describe, expect, it } from 'vitest';
import { inScreen, rectInside, rectsOverlap } from '../shared/test-app';
import { ROSTER_VIEW, SOUND_BTN, STAGE_LIST_VIEW, enemyBtnIn, visitBtnIn, itemSlot, rosterScrollMax, rosterSlot, stageListContentH, stageSlot } from './layout';

describe('ステージ選択のレイアウト', () => {
  it('ステージスロットは 2れつ で がめんに おさまる', () => {
    expect(stageSlot(0).y).toBe(stageSlot(1).y);       // 同じ行
    expect(stageSlot(2).y).toBeGreaterThan(stageSlot(0).y); // 3つめは次の行
    for (let i = 0; i < 6; i++) expect(inScreen(stageSlot(i))).toBe(true);
  });

  it('仲間一覧は 15 人が 3 列で画面に収まり、ステージ一覧と重ならない', () => {
    for (let i = 0; i < 15; i++) expect(inScreen(rosterSlot(i, 0))).toBe(true);
    expect(rosterSlot(1, 0).y).toBe(rosterSlot(0, 0).y);
    expect(rosterSlot(1, 0).x).toBeGreaterThanOrEqual(rosterSlot(0, 0).x + rosterSlot(0, 0).w);
    expect(rosterSlot(3, 0).y).toBeGreaterThanOrEqual(rosterSlot(0, 0).y + rosterSlot(0, 0).h);
    expect(STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h).toBeLessThanOrEqual(rosterSlot(0, 0).y - 24);
  });

  it('だいじなものの 3 つの枠も 6 つの枠も、見出しの中で重ならない', () => {
    for (const count of [3, 6]) {
      const slots = Array.from({ length: count }, (_, i) => itemSlot(i, count));
      slots.forEach((r, i) => {
        expect(inScreen(r)).toBe(true);
        expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(48);
        expect(r.y + r.h).toBeLessThanOrEqual(STAGE_LIST_VIEW.y);
        expect(r.x).toBeGreaterThanOrEqual(64); // 左の地図の絵
        for (const other of [SOUND_BTN, ...slots.slice(i + 1)]) expect(rectsOverlap(r, other)).toBe(false);
      });
    }
  });

  it('敵の顔はステージの枠の内側', () => {
    for (const withVisit of [true, false]) expect(rectInside(enemyBtnIn(stageSlot(0), withVisit), stageSlot(0))).toBe(true);
    expect(rectInside(visitBtnIn(stageSlot(0)), stageSlot(0))).toBe(true);
    expect(rectsOverlap(visitBtnIn(stageSlot(0)), enemyBtnIn(stageSlot(0), true))).toBe(false);
  });
});

describe('ステージ一覧のスクロール', () => {
  it('3本なら 見える範囲に収まる', () => {
    expect(stageListContentH(3)).toBeLessThanOrEqual(STAGE_LIST_VIEW.h);
  });

  it('10本なら あふれる', () => {
    expect(stageListContentH(10)).toBeGreaterThan(STAGE_LIST_VIEW.h);
  });

  it('最終行の下端を含む高さを返す', () => {
    const last = stageSlot(9);
    expect(stageListContentH(10)).toBe(last.y + last.h - STAGE_LIST_VIEW.y);
  });

  it('0本なら 0', () => {
    expect(stageListContentH(0)).toBe(0);
  });

  it('見える範囲は 仲間一覧に かぶらない', () => {
    expect(STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h).toBeLessThanOrEqual(rosterSlot(0, 0).y);
  });
});

describe('仲間一覧の縦送り', () => {
  it('15 人までは送れず、枠の位置は送りのない今の式と同じ', () => {
    expect(rosterScrollMax(0)).toBe(0);
    expect(rosterScrollMax(15)).toBe(0);
    for (let i = 0; i < 15; i++) {
      expect(rosterSlot(i, 0)).toEqual({ x: 12 + (i % 3) * 174, y: 652 + Math.floor(i / 3) * 56, w: 168, h: 50 });
    }
  });

  it('16 人以上は送れる。いちばん下まで送ると最後の枠が見える範囲に入る', () => {
    for (const n of [16, 18, 30]) {
      const max = rosterScrollMax(n);
      expect(max, `${n} 人`).toBeGreaterThan(0);
      expect(rectInside(rosterSlot(n - 1, max), ROSTER_VIEW), `${n} 人の最後の枠`).toBe(true);
      expect(rectInside(rosterSlot(0, 0), ROSTER_VIEW)).toBe(true);
    }
  });

  it('送ると枠はその分だけ上へ動く', () => {
    expect(rosterSlot(4, 30).y).toBe(rosterSlot(4, 0).y - 30);
  });

  it('見える範囲は画面の中に収まり、ステージ一覧に重ならない', () => {
    expect(inScreen(ROSTER_VIEW)).toBe(true);
    expect(STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h).toBeLessThanOrEqual(ROSTER_VIEW.y - 24);
  });
});
