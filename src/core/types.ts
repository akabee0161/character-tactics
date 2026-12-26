export type { AttackKind, StatKey, Vec2 } from '../engine/schema/base';

/** 画面の長方形（論理座標）。レイアウトと当たり判定と描画で共有する */
export type Rect = { x: number; y: number; w: number; h: number };
export type { AiDef, DefeatCond, EnemyPlacement, ReachCond, VictoryCond } from '../engine/schema/stage-rules';
export type { Legend } from '../engine/schema/stage-map';
export type { StageDef } from '../engine/schema/stage';

import type { Registry } from '../engine/registry';
import type { AttackKind, StatKey, Vec2 } from '../engine/schema/base';
import type { StageDef } from '../engine/schema/stage';
import type { ItemId, RecruitDef } from '../engine/schema/stage-events';
import type { AiDef } from '../engine/schema/stage-rules';
import type { FieldCache } from './fields';

export type Grid = {
  cols: number;
  rows: number;
  cell: number;
  walkable: boolean[];
  /** マスごとの移動の速さの倍率（legend の speed。省略時 1） */
  speed: number[];
};

export type FlowField = {
  cols: number;
  rows: number;
  /** ゴールからのセル距離。-1 は到達不能 */
  dist: Int32Array;
};

import type { Rng } from './rng';

export type StatBonus = Record<StatKey, number>;
/** ユニットの能力値 5 つ（札・レベルアップのイベントで使う） */
export type UnitStats = Record<StatKey, number>;
export const NO_BONUS: StatBonus = Object.freeze({ maxHp: 0, power: 0, guard: 0, speed: 0, resist: 0 });

export type CharProgress = { level: number; xp: number; bonus?: StatBonus };

/** 出撃の元になる進行。SaveData はこれを満たす */
export type PartyProgress = { units: Record<string, CharProgress>; members: string[]; claimed: string[]; items?: readonly string[] };

/** 加わる会話の待ち。foeUid は説得の相手の uid（村や開始時の加入なら null） */
/** village は村の加入のとき、どの村にどの仲間が訪れたか（説得は null） */
export type PendingRecruit = {
  recruit: RecruitDef; pos: Vec2; foeUid: string | null;
  village: { villageId: string; visitorDefId: string } | null;
};

export type AiState = {
  def: AiDef;
  mode: 'idle' | 'chase' | 'return';
  /** 一度でも追跡に入ったか（見つけた・攻撃された・引きつけられた）。見張りと待機はこの後、索敵範囲を問わず追い続ける */
  alerted: boolean;
  targetUid: string | null;
  /** 初期位置。sentry の帰還先 */
  home: Vec2;
  /**
   * 直近に chase へ入ったシム時刻。chase でなければ null。
   * 「気づかれた」印を一瞬だけ出すために使う（追跡中ずっと出すと意味を失う）
   */
  spottedAt: number | null;
};

export type Unit = {
  uid: string;
  defId: string;
  /** 種類。敵は定義の kind（無ければ defId）、味方は defId */
  kindId: string;
  side: 'player' | 'enemy';
  controller: 'player' | 'ai';
  /** false なら攻撃しない。狙われはする */
  combat: boolean;

  pos: Vec2;
  hp: number;
  maxHp: number;
  power: number;
  guard: number;
  resist: number;
  /** 通常の攻撃で相手の守備を無視する（斧） */
  ignoresGuard: boolean;
  attack: AttackKind;
  range: number;
  attackInterval: number;
  speed: number;
  bowDamageCap: number | null;
  skillId: string | null;

  level: number;
  xp: number;

  /** 村で上げた能力値の上乗せ。レベルアップで消えない（statsForLevel に渡す） */
  statBonus: StatBonus;
  /** 攻撃力アップの村の加算。そのステージの間だけ */
  stagePower: number;
  /** はげますの効果。シム時刻 cheerUntil 未満の間 cheerPower を攻撃力に足す */
  cheerUntil: number;
  cheerPower: number;
  /** 結界の効果。シム時刻 wardUntil 未満の間 wardResist を魔法防御に足す */
  wardUntil: number;
  wardResist: number;
  /** 歩けないマスの上も一直線に飛ぶ（移動はフローフィールドを使わず、速さの倍率も受けない） */
  flying: boolean;
  /** 引きつけるの効果。シム時刻 tauntUntil 未満の間有効 */
  tauntUntil: number;
  /** 説得の相手なら stage.persuasions の添字 */
  persuasion: number | null;

  goalPos: Vec2 | null;
  goalField: FlowField | null;
  /** 交戦中の相手の uid。null なら非交戦 */
  engagedWith: string | null;
  /** 自動で詰め寄っている相手の uid。null なら詰め寄っていない。goalPos（プレイヤーの移動指示）とは別に持つ */
  closingOn: string | null;
  attackCooldown: number;
  retired: boolean;
  /** 経験値の倍率（xpRate）で出た端数。戦闘の間だけ持ち、セーブしない */
  xpCarry: number;

  /** 攻撃を出してからダメージが入るまでの秒数。攻撃モーションの最後のコマが出る時刻。シートが無ければ 0 */
  windup: number;
  pendingHit: PendingHit | null;

  /** controller === 'ai' のときだけ入る */
  ai: AiState | null;

  /** シム時刻の絶対値。この値未満は使用不可（0 なら開始時点で使用可） */
  skillCooldownUntil: number;
  funbaruUntil: number;
  neraiuchiArmed: boolean;
  pinchShown: boolean;
  /** このステージで交戦したことのある相手の kindId */
  seenDefIds: string[];
  lastHitBy: string | null;
  /** このユニットにダメージを与えた相手の uid（重複なし）。撃破時のアシスト配分に使う */
  damagedBy: string[];
};

export type Speaker = { side: 'ally' | 'enemy'; id: string };

export type BattlePhase = 'placement' | 'battle' | 'victory' | 'defeat';

export type SimEvent =
  | { type: 'engage'; uid: string; defId: string; targetUid: string; targetDefId: string; firstMeeting: boolean }
  | { type: 'attack'; uid: string; defId: string; pos: Vec2; targetPos: Vec2 }
  | { type: 'skill'; uid: string; defId: string; skillId: string; fromPos: Vec2; toPos: Vec2; aim: Vec2 | null; affected: Vec2[] }
  | { type: 'pinch'; uid: string; defId: string }
  | { type: 'hit'; targetUid: string; targetPos: Vec2; amount: number;
      sourceUid: string; sourceDefId: string; attackKind: AttackKind; sourcePos: Vec2; neraiuchi: boolean;
      /** 黒い霧の守りに、ほとんどはじかれた */
      mist?: true }
  | { type: 'mistBlocked'; uid: string; defId: string }
  | { type: 'heal'; targetPos: Vec2; amount: number; sourceUid: string; sourceDefId: string; sourcePos: Vec2 }
  | { type: 'unitDefeated'; uid: string; defId: string; byUid: string | null; byDefId: string | null; pos: Vec2 }
  | { type: 'unitFled'; uid: string; defId: string; byUid: string | null; byDefId: string | null }
  | { type: 'unitRetired'; uid: string; defId: string }
  | { type: 'bondSupport'; targetUid: string; targetDefId: string; supporterUids: string[]; pos: Vec2 }
  | { type: 'levelUp'; uid: string; defId: string; level: number; fromLevel: number; before: UnitStats; after: UnitStats }
  | { type: 'enemySpawned'; uid: string; defId: string; pos: Vec2 }
  | { type: 'spellLanded'; pos: Vec2; radius: number }
  | { type: 'villageVisited'; uid: string; defId: string; villageId: string; text: string; fresh: boolean }
  | { type: 'itemFound'; uid: string; defId: string; itemId: ItemId };

/** 攻撃を出した時点で固定される攻撃側の値。近接も飛翔体も同じものを通す */
export type HitSource = {
  uid: string;
  defId: string;
  attack: AttackKind;
  /** 攻撃を出した位置。飛翔体では発射地点 */
  pos: Vec2;
  neraiuchi: boolean;
  power: number;
  bondBonus: number;
  ignoresGuard: boolean;
};

/** 振りかぶり中の攻撃。発動時刻になったら、攻撃した側と相手が生きていればダメージか飛翔体になる */
export type PendingHit = {
  targetUid: string;
  /** 攻撃を出した時点で固定した攻撃側の値 */
  source: HitSource;
  /** 発動するシム時刻 */
  at: number;
};

export type Projectile = {
  id: string;
  kind: Exclude<AttackKind, 'melee' | 'heal'>;
  /** 発射時に固定した攻撃側の値。防御側は着弾時に見る */
  source: HitSource;
  targetUid: string;
  pos: Vec2;
};

/** 予告中の大魔法。丸は出した場所から動かない */
export type PendingSpell = {
  casterUid: string;
  pos: Vec2;
  radius: number;
  power: number;
  /** 予告を出したシム時刻と、落ちるシム時刻 */
  startedAt: number;
  landsAt: number;
};

export type BattleState = {
  reg: Registry;
  stage: StageDef;
  grid: Grid;
  /** フローフィールドのキャッシュ（core/fields.ts） */
  fields: FieldCache;
  time: number;
  phase: BattlePhase;
  units: Unit[];
  events: SimEvent[];
  rng: Rng;
  nextEnemyUid: number;
  /** 出し終えた波の数（stage.waves の先頭から数える） */
  wavesSpawned: number;
  projectiles: Projectile[];
  nextProjectileId: number;
  /** 予告中の大魔法。無ければ null */
  spell: PendingSpell | null;
  /** 次の予告を出すシム時刻。使い手が現れるまで null */
  nextSpellAt: number | null;
  /** 黒い霧にはじかれたことを、もう伝えたか */
  mistTold: boolean;
  /** このステージで加わった仲間の ID（クリアしたときだけセーブに残る） */
  joined: string[];
  /** 戦闘の途中で加わったが、場が埋まっていて出なかった仲間（クリアで units に加わったときのレベルを残す） */
  benchedRecruits: { defId: string; level: number }[];
  /** このステージで受け取った一度きりのごほうびの印 */
  claimed: string[];
  /** 訪れた村の id */
  visited: string[];
  /** このステージで拾ったアイテム（クリアしたときだけセーブに残る） */
  itemsFound: ItemId[];
  /** 開始時点で持っているアイテム。戦場には出ない */
  itemsBefore: ReadonlySet<string>;
  pendingRecruit: PendingRecruit | null;
  nextPlayerUid: number;
  /** 開始時点のセーブの claimed */
  claimedBefore: ReadonlySet<string>;
  /** 開始時点のセーブの members（加入済みの仲間。出撃から外していても入っている） */
  membersBefore: ReadonlySet<string>;
};
