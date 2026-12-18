import { describe, expect, it } from 'vitest';
import { MAX_MEMBERS } from '../../engine/limits';
import { inScreen, rectInside } from '../shared/test-app';
import { STAGE_LIST_VIEW, enemyBtnIn, rosterSlot, stageListContentH, stageSlot } from './layout';

describe('ステージ選択のレイアウト', () => {
  it('ステージスロットは 2れつ で がめんに おさまる', () => {
    expect(stageSlot(0).y).toBe(stageSlot(1).y);       // 同じ行
    expect(stageSlot(2).y).toBeGreaterThan(stageSlot(0).y); // 3つめは次の行
    for (let i = 0; i < 6; i++) expect(inScreen(stageSlot(i))).toBe(true);
  });

  it('仲間一覧は 15 人が 3 列で画面に収まり、ステージ一覧と重ならない', () => {
    for (let i = 0; i < MAX_MEMBERS; i++) expect(inScreen(rosterSlot(i))).toBe(true);
    expect(rosterSlot(1).y).toBe(rosterSlot(0).y);
    expect(rosterSlot(1).x).toBeGreaterThanOrEqual(rosterSlot(0).x + rosterSlot(0).w);
    expect(rosterSlot(3).y).toBeGreaterThanOrEqual(rosterSlot(0).y + rosterSlot(0).h);
    expect(STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h).toBeLessThanOrEqual(rosterSlot(0).y - 24);
  });

  it('「敵を 見る」はステージの枠の内側', () => {
    expect(rectInside(enemyBtnIn(stageSlot(0)), stageSlot(0))).toBe(true);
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
    expect(STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h).toBeLessThanOrEqual(rosterSlot(0).y);
  });
});
