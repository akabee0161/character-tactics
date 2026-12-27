import { CELL_PX } from './base';
import type { Vec2 } from './base';
import { ITEM_IDS, readTalk } from './stage-events';
import type { IntroLine, ItemId } from './stage-events';
import { requireArray, requireEnum, requireNumber, requireObject } from './validate';
import type { Ctx } from './validate';

/** 戦場に落ちているアイテム。仲間が触れると戦闘が止まって talk が出て、勝つとセーブに残る。まだ持っていなければ光る */
export type StageItemDef = {
  id: ItemId;
  col: number;
  row: number;
  /** 触れたときの会話。誰が触れても、進み具合がいつでも読める文にする */
  talk: IntroLine[];
  /** 足りずに 10 をクリアした後の、はっきりした手がかり */
  hint: IntroLine[];
};

/** マスの真ん中（マップの px） */
export function itemPos(item: { col: number; row: number }, cell: number): Vec2 {
  return { x: (item.col + 0.5) * cell, y: (item.row + 0.5) * cell };
}

export function readItems(
  ctx: Ctx,
  v: unknown,
  checkWalkable: (path: string, pos: Vec2) => void,
  checkAboveLine: (path: string, pos: Vec2) => void,
): StageItemDef[] {
  if (v === undefined) return [];
  const out: StageItemDef[] = [];
  (requireArray(ctx, 'items', v) ?? []).forEach((raw, i) => {
    const path = `items[${i}]`;
    const o = requireObject(ctx, path, raw);
    if (!o) return;
    const id = requireEnum(ctx, `${path}.id`, o.id, ITEM_IDS);
    const col = requireNumber(ctx, `${path}.col`, o.col, { min: 0, int: true });
    const row = requireNumber(ctx, `${path}.row`, o.row, { min: 0, int: true });
    if (col !== null && row !== null) {
      const pos = itemPos({ col, row }, CELL_PX);
      checkWalkable(path, pos);
      checkAboveLine(path, pos);
    }
    const talk = readTalk(ctx, `${path}.talk`, o.talk);
    const hint = readTalk(ctx, `${path}.hint`, o.hint);
    if (id !== null) out.push({ id, col: col ?? 0, row: row ?? 0, talk, hint });
  });
  return out;
}
