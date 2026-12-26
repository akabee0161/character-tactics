import { readItems } from './stage-items';
import type { StageItemDef } from './stage-items';
import { footCorners } from '../footprint';
import { CELL_PX } from './base';
import type { Vec2 } from './base';
import { readIntroLine, readTalk, readJoins, readPersuasions, readVillages } from './stage-events';
import type { IntroLine, PersuasionDef, RecruitDef, VillageDef } from './stage-events';
import { DEFAULT_LEGEND, MAX_DARKNESS, isWalkableCell, readLegend, readMapRows } from './stage-map';
import type { Legend } from './stage-map';
import { readAiDef, readDefeat, readPlacement, readVictory, readWaves } from './stage-rules';
import type { DefeatCond, EnemyPlacement, PlacementDef, VictoryCond, WaveDef } from './stage-rules';
import { fail, finish, makeCtx, requireArray, requireNumber, requireObject, requireString, requireVec2 } from './validate';
import type { Ctx, Validated } from './validate';

/** クリアの時間（秒）の目安。この秒以下で金・銀・銅。金 < 銀 < 銅 */
export type ParTimes = { gold: number; silver: number; bronze: number };

export type StageDef = {
  /** ファイル名と一致させる。セーブのキーになる */
  id: string;
  /** ステージの並び順。昇順に並べる。欠番は許すが重複は不可 */
  order: number;
  name: string;
  cell: number;
  /** 1文字 = 1マス。文字の意味は legend（省略時は DEFAULT_LEGEND） */
  mapRows: string[];
  /** mapRows の文字の意味。省略時は DEFAULT_LEGEND */
  legend?: Legend;
  /** 暗い膜の濃さ（0 より大きく MAX_DARKNESS 以下）。書かないステージは暗くしない */
  darkness?: number;
  placement: PlacementDef;
  roster: string[];
  /** このステージでは出撃できない仲間（候補に出さない）。roster・joins の仲間は書けない。省略時は [] */
  barred: string[];
  /** このステージの敵（配置・時間湧き・説得の相手）のレベル。1 以上の整数。必須 */
  enemyLevel: number;
  /** そのステージに挑むときの、出撃する仲間の平均レベルの目安（バランステストが、ここから測る）。1 以上の整数。必須 */
  expectedLevel: number;
  /** クリアの時間（秒）の金・銀・銅の目安。整数で 金 < 銀 < 銅。必須。直すと前の記録の評価も変わる */
  parTimes: ParTimes;
  enemies: EnemyPlacement[];
  /** 時間で出る敵の波。at の昇順（読み込みで保証する）。省略時は [] */
  waves: WaveDef[];
  victory: VictoryCond;
  defeat: DefeatCond[];
  intro?: IntroLine[];
  outro?: IntroLine[];
  /** 不足の結末の後、アイテムが 3 つそろったときの話（もう一度このステージへ）。ステージ 10 だけ */
  returnTalk?: IntroLine[];
  /** 開始時にすでに加わっている仲間 */
  joins: RecruitDef[];
  persuasions: PersuasionDef[];
  villages: VillageDef[];
  /** 戦場に落ちているアイテム。省略時は [] */
  items: StageItemDef[];
};

function readStringArray(ctx: Ctx, path: string, v: unknown, min: number): string[] {
  const arr = requireArray(ctx, path, v, { min });
  if (!arr) return [];
  const out: string[] = [];
  arr.forEach((item, i) => {
    const s = requireString(ctx, `${path}[${i}]`, item);
    if (s !== null) out.push(s);
  });
  return out;
}

function readParTimes(ctx: Ctx, v: unknown): ParTimes {
  const o = requireObject(ctx, 'parTimes', v);
  const read = (key: keyof ParTimes): number | null => (o ? requireNumber(ctx, `parTimes.${key}`, o[key], { min: 1, int: true }) : null);
  const gold = read('gold');
  const silver = read('silver');
  const bronze = read('bronze');
  if (gold !== null && silver !== null && bronze !== null && !(gold < silver && silver < bronze)) {
    fail(ctx, 'parTimes', 'gold < silver < bronze の じゅんに おおきく する');
  }
  return { gold: gold ?? 1, silver: silver ?? 2, bronze: bronze ?? 3 };
}

export function validateStageDef(file: string, raw: unknown): Validated<StageDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };

  // walkable 検証に使うので、cell / legend / mapRows を先に読む
  // マスは 32px だけ。足元の箱（幅12px）の四隅だけで調べる判定（footCorners）は、箱より大きいマスでないと
  // 箱の真ん中にかかる壁を見逃す。地面のタイル（16px）も 32px のマスを割り切る前提
  const cellRaw = requireNumber(ctx, 'cell', o.cell, { int: true });
  if (cellRaw !== null && cellRaw !== CELL_PX) fail(ctx, 'cell', `${CELL_PX} だけ つかえる`);
  const cell = CELL_PX;
  const legend = readLegend(ctx, o.legend);
  const effectiveLegend = legend ?? DEFAULT_LEGEND;
  const mapRows = readMapRows(ctx, o.mapRows, effectiveLegend);
  const checkWalkable = (path: string, pos: Vec2): void => {
    if (mapRows.length === 0) return;
    // ユニットは足元の箱（engine/footprint.ts）で立つので、四隅がすべて通れるマスにあること
    if (!footCorners(pos).every((c) => isWalkableCell(cell, mapRows, effectiveLegend, c))) {
      fail(ctx, path, '足元が 通れない マスに かかる');
    }
  };

  // 村のマス。マップの外なら null、通れないマスなら true、通れるマスなら false
  const isBlockedCell = (col: number, row: number): boolean | null => {
    const line = mapRows[row];
    if (line === undefined || col >= line.length) return null;
    return effectiveLegend[line[col]!]?.walkable === false;
  };

  const placement = readPlacement(ctx, o.placement, mapRows, cell, checkWalkable);
  // placement 自体が読めなかった、または minY が無効（欠落・非数値・範囲外）だったときは
  // minY がフォールバックの 0 になり、すべての敵が「線より下」と誤検出される。
  // その場合はこの検査を止める（placement 自体のエラーは readPlacement 側で報告済み）
  const zoneMinY = placement.minYValid ? placement.minY : null;
  const checkAboveLine = (path: string, pos: Vec2): void => {
    if (zoneMinY !== null && pos.y >= zoneMinY) {
      fail(ctx, path, `placement.minY（${zoneMinY}）より うえに ないと いけない`);
    }
  };

  const enemiesRaw = requireArray(ctx, 'enemies', o.enemies) ?? [];
  const enemies = enemiesRaw.map((item, i) => {
    const path = `enemies[${i}]`;
    const e = requireObject(ctx, path, item);
    const pos = (e && requireVec2(ctx, `${path}.pos`, e.pos)) ?? { x: 0, y: 0 };
    checkWalkable(`${path}.pos`, pos);
    checkAboveLine(`${path}.pos`, pos);
    const ai = readAiDef(ctx, `${path}.ai`, e?.ai);
    if (ai.kind === 'guard') checkWalkable(`${path}.ai.post`, ai.post);
    return {
      defId: (e && requireString(ctx, `${path}.defId`, e.defId)) ?? '',
      pos,
      ai,
    };
  });

  if (o.spawners !== undefined) fail(ctx, 'spawners', 'waves に 書きかえる');

  const stage: StageDef = {
    id: requireString(ctx, 'id', o.id) ?? '',
    order: requireNumber(ctx, 'order', o.order, { min: 1, int: true }) ?? 1,
    name: requireString(ctx, 'name', o.name) ?? '',
    cell,
    mapRows,
    placement: { minY: placement.minY, starts: placement.starts },
    roster: readStringArray(ctx, 'roster', o.roster, 1),
    barred: o.barred === undefined ? [] : readStringArray(ctx, 'barred', o.barred, 0),
    enemyLevel: requireNumber(ctx, 'enemyLevel', o.enemyLevel, { min: 1, int: true }) ?? 1,
    expectedLevel: requireNumber(ctx, 'expectedLevel', o.expectedLevel, { min: 1, int: true }) ?? 1,
    parTimes: readParTimes(ctx, o.parTimes),
    enemies,
    waves: readWaves(ctx, o.waves, checkWalkable),
    victory: readVictory(ctx, o.victory),
    defeat: readDefeat(ctx, o.defeat),
    joins: readJoins(ctx, o.joins),
    persuasions: readPersuasions(ctx, o.persuasions, checkWalkable, checkAboveLine),
    villages: readVillages(ctx, o.villages, isBlockedCell),
    items: readItems(ctx, o.items, checkWalkable, checkAboveLine),
  };

  if (stage.victory.type === 'annihilate' && stage.enemies.length === 0 && stage.waves.length === 0) {
    fail(ctx, 'victory', 'annihilate には 最初の 敵か 波が ひつよう（さいしょから 勝ってしまう）');
  }

  // 相手が読めなかった（defId が無い）ときのエラーは readVictory が積んでいる
  if (stage.victory.type === 'boss' && stage.victory.defId !== '') {
    const { defId } = stage.victory;
    if (stage.enemies.filter((e) => e.defId === defId).length !== 1) {
      fail(ctx, 'victory.defId', `最初の 敵に ${defId} が ちょうど 1 体 ひつよう`);
    }
    // 波にも同じ defId がいると、最初の 1 体を倒しても勝ちにならない
    if (stage.waves.some((w) => w.enemies.some((e) => e.defId === defId))) {
      fail(ctx, 'victory.defId', `波の 敵に ${defId} は かけない`);
    }
    // 説得の相手は戦闘の開始時に敵として足されるので、同じく 2 体になる
    if (stage.persuasions.some((s) => s.foeId === defId)) {
      fail(ctx, 'victory.defId', `説得の 相手に ${defId} は かけない`);
    }
  }

  if (legend !== undefined) stage.legend = legend;

  if (o.darkness !== undefined) {
    const darkness = requireNumber(ctx, 'darkness', o.darkness, { max: MAX_DARKNESS });
    if (darkness !== null && darkness <= 0) fail(ctx, 'darkness', '0 より おおきい かずが ひつよう');
    else if (darkness !== null) stage.darkness = darkness;
  }
  // 明かりは暗い膜を抜くためのもの。膜が無いと黙って無視されるので、書かれていたら弾く
  if (o.darkness === undefined && legend !== undefined) {
    for (const [key, entry] of Object.entries(legend)) {
      if (entry.light !== undefined) {
        fail(ctx, `legend.${key}.light`, 'darkness の ない ステージには かけない');
      }
    }
  }

  if (o.intro !== undefined) {
    const introRaw = requireArray(ctx, 'intro', o.intro) ?? [];
    stage.intro = introRaw.map((item, i) => readIntroLine(ctx, `intro[${i}]`, item));
  }

  if (o.outro !== undefined) {
    const outroRaw = requireArray(ctx, 'outro', o.outro) ?? [];
    stage.outro = outroRaw.map((item, i) => readIntroLine(ctx, `outro[${i}]`, item));
  }

  if (o.returnTalk !== undefined) stage.returnTalk = readTalk(ctx, 'returnTalk', o.returnTalk);

  return finish(ctx, stage);
}
