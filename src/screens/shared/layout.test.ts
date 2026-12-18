import { describe, expect, it } from 'vitest';
import { MAX_PARTY } from '../../core/constants';
import { testRegistry } from '../../core/testing';
import { inScreen, rectInside, rectsOverlap } from './test-app';
import { FACE_PX } from '../../render/sprites';
import { LOGICAL_H, LOGICAL_W, MAP_ORIGIN } from '../../render/viewport';
import {
  BOTTOM_PANEL_Y, CARD_CLOSE_BTN, ENEMY_LIST, ENEMY_LIST_CLOSE_BTN, MESSAGE_BAR, SORTIE_DECIDE_BTN, SORTIE_MESSAGE_Y,
  SORTIE_LIST_VIEW, SORTIE_SHEET, STAT_CARD, TALK_WINDOW, enemyListRow, hpBarIn, portraitSlot, roleBadgeIn, sortieScrollMax, sortieSlot, sortieStrengthBtn,
} from './layout';


describe('たてがたの レイアウト', () => {
  it('したパネルは マップの したに ある', () => {
    expect(BOTTOM_PANEL_Y).toBe(MAP_ORIGIN.y + 23 * 32);
  });

  it('8 枠とも画面に収まり重ならない', () => {
    for (let i = 0; i < MAX_PARTY; i++) expect(inScreen(portraitSlot(i))).toBe(true);
    for (let i = 1; i < MAX_PARTY; i++) {
      const prev = portraitSlot(i - 1);
      expect(portraitSlot(i).x).toBeGreaterThanOrEqual(prev.x + prev.w);
      expect(portraitSlot(i).y).toBe(prev.y);
    }
  });

  it('かいわウィンドウが がめんに おさまる', () => {
    expect(inScreen(TALK_WINDOW)).toBe(true);
  });

  it('クラスの わくは ポートレートの なかに ある', () => {
    const slot = portraitSlot(0);
    const badge = roleBadgeIn(slot);
    expect(badge.x).toBeGreaterThanOrEqual(slot.x);
    expect(badge.y).toBeGreaterThanOrEqual(slot.y);
    expect(badge.x + badge.w).toBeLessThanOrEqual(slot.x + slot.w);
    expect(badge.y + badge.h).toBeLessThanOrEqual(slot.y + slot.h);
  });

  it('クラスの わくは HPバーと かさならない', () => {
    const slot = portraitSlot(0);
    expect(roleBadgeIn(slot).y + roleBadgeIn(slot).h).toBeLessThanOrEqual(hpBarIn(slot).y);
  });

  it('クラスの わくは 16px の角', () => {
    expect(roleBadgeIn(portraitSlot(0)).h).toBe(16);
    expect(roleBadgeIn(portraitSlot(0)).w).toBe(16);
  });

  it('顔（40px）は枠の内側で、HPバーの上', () => {
    const slot = portraitSlot(0);
    expect(FACE_PX.panel).toBe(40);
    expect(slot.x + 4 + FACE_PX.panel).toBeLessThanOrEqual(slot.x + slot.w);
    expect(slot.y + 6 + FACE_PX.panel).toBeLessThanOrEqual(hpBarIn(slot).y);
  });

  it('HPバーは ポートレートの なかに ある', () => {
    const slot = portraitSlot(0);
    const bar = hpBarIn(slot);
    expect(bar.x).toBeGreaterThanOrEqual(slot.x);
    expect(bar.x + bar.w).toBeLessThanOrEqual(slot.x + slot.w);
    expect(bar.y + bar.h).toBeLessThanOrEqual(slot.y + slot.h);
  });

  it('HPバーは 技の ゲージと かさならない', () => {
    const slot = portraitSlot(0);
    // 技のゲージは HP バーの 1px 下、高さ 5。枠の内側に収まる
    expect(hpBarIn(slot).y + hpBarIn(slot).h + 1 + 5).toBeLessThanOrEqual(slot.y + slot.h);
  });
});

describe('MESSAGE_BAR', () => {
  it('下パネルの中にある', () => {
    expect(MESSAGE_BAR.y).toBeGreaterThanOrEqual(BOTTOM_PANEL_Y);
    expect(MESSAGE_BAR.y + MESSAGE_BAR.h).toBeLessThanOrEqual(LOGICAL_H);
  });

  it('ポートレートと重ならない', () => {
    expect(MESSAGE_BAR.y + MESSAGE_BAR.h).toBeLessThanOrEqual(portraitSlot(0).y);
  });

  it('画面の横幅に収まる', () => {
    expect(MESSAGE_BAR.x).toBeGreaterThanOrEqual(0);
    expect(MESSAGE_BAR.x + MESSAGE_BAR.w).toBeLessThanOrEqual(LOGICAL_W);
  });

  it('64px の顔が枠線（2px）の内側に収まる高さ', () => {
    expect(MESSAGE_BAR.h).toBeGreaterThanOrEqual(FACE_PX.large + 4);
  });
});

describe('ステージが マップりょういきに おさまる', () => {
  for (const stage of testRegistry().stages) {
    it(`${stage.id} が はみださない`, () => {
      const w = (stage.mapRows[0]?.length ?? 0) * stage.cell;
      const h = stage.mapRows.length * stage.cell;
      expect(MAP_ORIGIN.x + w).toBeLessThanOrEqual(LOGICAL_W);
      expect(MAP_ORIGIN.y + h).toBeLessThanOrEqual(BOTTOM_PANEL_Y);
    });
  }
});

describe('FACE_PX', () => {
  it('顔の枠は 64px と、その半分の 32px の2通り', () => {
    expect(FACE_PX.large).toBe(64);
    expect(FACE_PX.small).toBe(FACE_PX.large / 2);
  });
});

describe('札と敵の一覧', () => {
  it('札・閉じるボタン・敵の一覧は画面に収まる', () => {
    for (const r of [STAT_CARD, CARD_CLOSE_BTN, ENEMY_LIST, ENEMY_LIST_CLOSE_BTN]) expect(inScreen(r)).toBe(true);
    expect(rectInside(CARD_CLOSE_BTN, STAT_CARD)).toBe(true);
    expect(rectInside(ENEMY_LIST_CLOSE_BTN, ENEMY_LIST)).toBe(true);
  });

  it('敵の一覧は 6 行まで、閉じるボタンと重ならずに入る', () => {
    // 今のステージで敵の名前は最大 5 種類（魔導士の塔）。1 行の余裕を持たせて 6 行
    expect(rectInside(enemyListRow(5), ENEMY_LIST)).toBe(true);
    expect(enemyListRow(5).y + enemyListRow(5).h).toBeLessThanOrEqual(ENEMY_LIST_CLOSE_BTN.y);
    expect(enemyListRow(1).y).toBeGreaterThanOrEqual(enemyListRow(0).y + enemyListRow(0).h);
  });
});

describe('出撃の一覧のレイアウト', () => {
  it('出撃の 15 枠と決めるボタンがシートに収まり、互いに重ならない', () => {
    const slots = Array.from({ length: 15 }, (_, i) => sortieSlot(i));
    for (const s of slots) {
      expect(rectInside(s, SORTIE_SHEET)).toBe(true);
      expect(rectInside(sortieStrengthBtn(s), s)).toBe(true);
    }
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) expect(rectsOverlap(slots[i]!, slots[j]!)).toBe(false);
      expect(rectsOverlap(slots[i]!, SORTIE_DECIDE_BTN)).toBe(false);
    }
    expect(rectInside(SORTIE_DECIDE_BTN, SORTIE_SHEET)).toBe(true);
    // 断りの文の行は、15 枠の下・決めるボタンの上
    const slotsBottom = Math.max(...slots.map((s) => s.y + s.h));
    expect(SORTIE_MESSAGE_Y).toBeGreaterThan(slotsBottom);
    expect(SORTIE_MESSAGE_Y).toBeLessThan(SORTIE_DECIDE_BTN.y);
  });
});

describe('出撃の一覧の縦送り', () => {
  it('15 人までは送れない。枠の位置は送りのない今の式と同じ', () => {
    expect(sortieScrollMax(0)).toBe(0);
    expect(sortieScrollMax(15)).toBe(0);
    for (let i = 0; i < 15; i++) {
      expect(sortieSlot(i, 0)).toEqual({ x: 20 + (i % 3) * 168, y: 210 + Math.floor(i / 3) * 80, w: 160, h: 74 });
    }
  });

  it('見える範囲はシートの中にあり、断りの文の行・「決める」にかからない', () => {
    expect(rectInside(SORTIE_LIST_VIEW, SORTIE_SHEET)).toBe(true);
    expect(SORTIE_LIST_VIEW.y + SORTIE_LIST_VIEW.h).toBeLessThanOrEqual(SORTIE_MESSAGE_Y);
    expect(SORTIE_LIST_VIEW.y + SORTIE_LIST_VIEW.h).toBeLessThanOrEqual(SORTIE_DECIDE_BTN.y);
    expect(rectsOverlap(SORTIE_LIST_VIEW, SORTIE_DECIDE_BTN)).toBe(false);
  });

  it('15 枠は見える範囲に全部収まる', () => {
    for (let i = 0; i < 15; i++) expect(rectInside(sortieSlot(i, 0), SORTIE_LIST_VIEW)).toBe(true);
  });

  it('16 人以上は送れる。いちばん下まで送ると最後の枠が見える範囲に入る', () => {
    for (const n of [16, 18, 30]) {
      const max = sortieScrollMax(n);
      expect(max, `${n} 人`).toBeGreaterThan(0);
      expect(rectInside(sortieSlot(n - 1, max), SORTIE_LIST_VIEW), `${n} 人の最後の枠`).toBe(true);
    }
  });
});
