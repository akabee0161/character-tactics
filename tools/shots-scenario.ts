// 全画面の撮影の台本。`npm run shots` が上から順に実行する。座標は論理座標（540×945）。
// 画面に届くための名前付きセーブと固定のコマ数は、ここに全部書く。
// 種と時計が固定なので、同じ台本は同じ絵になる。戦いの進み方を変える直し（数値・AI など）をしたら、台本のコマ数も見直す。
import type { Vec2 } from '../src/core/types';

export type ShotStep =
  /** allies を付けると、撮影のときだけ仲間を allies 人に増やして開く（?shot&allies=N） */
  | { save: string; allies?: number }
  | { tap: Vec2 }
  | { drag: { from: Vec2; to: Vec2 } }
  | { step: number }
  | { shot: string };

const base = { version: 3, claimed: [], sortie: [], bestTimes: {}, bestFallen: {} };
const lv = (level: number) => ({ level, xp: 0 });

/** 名前付きセーブ（localStorage に入れる中身）。null は「セーブなし」。units を省くと全員 Lv1 */
export const SAVES: Record<string, object | null> = {
  none: null,
  /** 始めたばかり */
  start: { ...base, clearedStageIds: [], readIntroStageIds: [], units: {}, members: [] },
  /** 全員 Lv10。ステージ 1 の会話は読み済み（とばせる）。戦いをすばやく終わらせたい画面に使う */
  strong: {
    ...base, clearedStageIds: [], readIntroStageIds: ['stage1'], members: [],
    units: { roran: lv(10), ines: lv(10), mist: lv(10), gau: lv(10) },
  },
  /** ステージ 8（説得で仲間が加わる）の手前。全員 Lv20 */
  persuade8: {
    ...base, clearedStageIds: ['stage1', 'stage2', 'stage3', 'stage4', 'stage5', 'stage6', 'stage7'], readIntroStageIds: ['stage8'], members: ['ally14'],
    units: { roran: lv(20), ines: lv(20), mist: lv(20), gau: lv(20) },
  },
  /** ステージ 11（ガルムが加わる）の手前。全員 Lv20 */
  garum11: {
    ...base, clearedStageIds: ['stage1', 'stage2', 'stage3', 'stage4', 'stage5', 'stage6', 'stage7', 'stage8', 'stage9', 'stage10'],
    readIntroStageIds: ['stage11'], members: ['ally14', 'ally15'], truthSeen: true,
    units: { roran: lv(20), ines: lv(20), mist: lv(20), gau: lv(20) },
  },
  /** ステージ 20（ボス戦）の手前。仲間は全員 Lv24 */
  boss20: {
    ...base, clearedStageIds: Array.from({ length: 19 }, (_, i) => `stage${i + 1}`), readIntroStageIds: ['stage20'], truthSeen: true, items: ['pendant', 'book', 'flag', 'water', 'bell', 'stone'],
    members: ['ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16', 'ally17'],
    units: Object.fromEntries(
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16', 'ally17']
        .map((id) => [id, lv(24)]),
    ),
  },
  /** ステージ 20 の手前で、霧を破るアイテムが鈴しか無い。ザルバに一度会っている。仲間は全員 Lv10（負けやすい） */
  mist20: {
    ...base, clearedStageIds: Array.from({ length: 19 }, (_, i) => `stage${i + 1}`), readIntroStageIds: ['stage20'], truthSeen: true, items: ['pendant', 'book', 'flag', 'bell'],
    members: ['ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16', 'ally17'],
    units: Object.fromEntries(
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16', 'ally17']
        .map((id) => [id, lv(10)]),
    ),
  },
  /** 仲間が 11 人加わっていて、出撃を選べる。ステージ 2 に入れる */
  full: {
    ...base, clearedStageIds: ['stage1'], readIntroStageIds: ['stage1', 'stage2'],
    members: ['ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16'],
    units: {},
  },
  /** 仲間が 18 人（16 人に、写した 2 人を足す）。ステージ 2 に入れる。仲間の一覧・出撃の一覧が縦に送れる */
  full18: {
    ...base, clearedStageIds: ['stage1'], readIntroStageIds: ['stage1', 'stage2'],
    members: ['ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16', 'ally17', 'shot-ally17', 'shot-ally18'],
    units: {},
  },
  /** ステージ 4（光るペンダント）の手前。バルドの加入まで済んでいる */
  item4: {
    ...base, clearedStageIds: ['stage1', 'stage2', 'stage3'], readIntroStageIds: [], members: ['ally05', 'ally16', 'ally07', 'ally09'],
    units: { roran: lv(10), ines: lv(10), mist: lv(10), gau: lv(10) },
  },
  /** ステージ 6（暗い塔の中の、光る本）の手前 */
  item6: {
    ...base, clearedStageIds: ['stage1', 'stage2', 'stage3', 'stage4', 'stage5'], readIntroStageIds: [],
    members: ['ally05', 'ally16', 'ally07', 'ally09', 'ally12', 'ally10'], items: ['pendant'],
    units: { roran: lv(10), ines: lv(10), mist: lv(10), gau: lv(10) },
  },
  /** 10 をアイテム不足でクリアした後。「だいじなもの」の枠と、村をたずねるボタンが出る */
  falseEnd: {
    ...base, clearedStageIds: Array.from({ length: 10 }, (_, i) => `stage${i + 1}`), readIntroStageIds: [], items: ['pendant'],
    members: ['ally05', 'ally06', 'ally07', 'ally08', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16'], units: {},
  },
  /** 10 をアイテム不足でクリアした後に、3 つそろえた。10 がもう一度金色になる */
  allItems: {
    ...base, clearedStageIds: Array.from({ length: 10 }, (_, i) => `stage${i + 1}`), readIntroStageIds: [], items: ['pendant', 'book', 'flag'],
    members: ['ally05', 'ally07', 'ally09', 'ally10', 'ally11', 'ally12', 'ally14', 'ally15', 'ally16'], units: {},
  },
  /** 全員 Lv1 のままステージ 3 へ。負ける */
  weak: { ...base, clearedStageIds: ['stage1', 'stage2'], readIntroStageIds: ['stage3'], units: {}, members: [] },
};

const tap = (x: number, y: number): ShotStep => ({ tap: { x, y } });
/** 会話を n 行読み進める（文字が出そろうのを待ってから押す） */
const readTalk = (n: number): ShotStep[] => Array.from({ length: n }, () => [{ step: 120 }, tap(270, 800)] as ShotStep[]).flat();
const CLOSE_CARD = tap(470, 170); // カードの ×
const CONTINUE = tap(270, 535); // タイトルの「続きから」（大きいボタン）
const STAGE1 = tap(80, 190);
const STAGE2 = tap(340, 190);
const STAGE3 = tap(80, 330);
const STAGE8 = tap(400, 600);
const SKIP = tap(450, 607); // 会話を飛ばす
const START = tap(270, 822); // 配置の ▶（始める）

export const SCENARIO: ShotStep[] = [
  // ここから、始めたばかりの旅（ステージ 1）
  { save: 'none' },
  { step: 1 },
  { shot: 'title' },
  { save: 'start' },
  { step: 1 },
  { shot: 'title-continue' },
  tap(270, 662), // 「最初から」
  { step: 1 },
  { shot: 'title-confirm' },
  tap(165, 558), // 「もどる」
  CONTINUE,
  { step: 1 },
  { shot: 'select' },
  tap(90, 677), // 仲間の一覧の 1 人目
  { step: 1 },
  { shot: 'select-card' },
  CLOSE_CARD,
  tap(140, 250), // ステージ 1 の敵の顔
  { step: 1 },
  { shot: 'select-enemies' },
  tap(470, 240), // 一覧の ×
  STAGE1,
  { step: 120 },
  { shot: 'talk' },
  ...readTalk(9), // 始まりの会話 9 行
  { step: 1 },
  { shot: 'placement' },
  tap(36, 898), // 顔の枠の 1 人目
  { step: 1 },
  { shot: 'placement-card' },
  CLOSE_CARD,
  START,
  { step: 60 },
  { shot: 'battle' },
  { drag: { from: { x: 158, y: 692 }, to: { x: 126, y: 200 } } },
  { step: 90 }, tap(270, 400),
  { step: 90 }, tap(270, 400),
  { step: 90 },
  { shot: 'levelup' },

  // 全員 Lv10 で、村の会話・勝ち・終わりの会話・結果まで
  { save: 'strong' },
  CONTINUE,
  STAGE1,
  { step: 1 },
  SKIP,
  { step: 1 },
  START,
  { step: 30 },
  { drag: { from: { x: 158, y: 692 }, to: { x: 126, y: 200 } } },
  { step: 720 },
  { shot: 'village' },
  ...readTalk(7), // 村の会話（訪れる仲間で 6〜7 回）
  { drag: { from: { x: 126, y: 200 }, to: { x: 254, y: 98 } } },
  { step: 200 },
  { shot: 'outro' },
  ...readTalk(4),
  { step: 1 },
  { shot: 'result' },

  // 説得で加わる仲間（ステージ 8。ガウがノエルに話しかける）
  { save: 'persuade8' },
  CONTINUE,
  STAGE8,
  { step: 1 },
  ...readTalk(7), // ノエルがまだ仲間でないときの開始の会話 7 行（出る行で鍵が変わるので、読み済みにしない）
  { step: 1 },
  START,
  { step: 30 },
  { drag: { from: { x: 254, y: 628 }, to: { x: 254, y: 470 } } },
  { step: 300 },
  { shot: 'recruit' },

  // ガルムが加わるステージ 11 の戦闘（48px の仲間が場にいる）。一覧を送ってから選ぶ
  { save: 'garum11' },
  CONTINUE,
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 160 } } },
  { step: 1 },
  tap(140, 450),
  { step: 1 },
  ...readTalk(11), // 始まりの会話 3 行とガルムの加入の会話 8 行
  { step: 1 },
  START,
  { step: 120 },
  { shot: 'battle-garum' },

  // ボス戦（ステージ 20）。一覧を一番下まで送ってから選ぶ。10 秒の所で、大魔法の予告の丸と波の警告が出ている
  { save: 'boss20' },
  CONTINUE,
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { step: 1 },
  { shot: 'select-end' }, // 20 本の一覧を一番下まで送った所
  tap(100, 454), // ステージ 17 の敵の顔
  { step: 1 },
  { shot: 'select-enemies-many' },
  tap(200, 310), // 1 行目（盾持ち）
  { step: 1 },
  { shot: 'enemy-card' },
  CLOSE_CARD,
  tap(470, 240), // 一覧の ×
  tap(260, 845), // ピコ（飛行）
  { step: 1 },
  { shot: 'flying-card' },
  CLOSE_CARD,
  tap(400, 560),
  { step: 120 },
  { shot: 'talk-boss' },
  SKIP,
  { step: 1 },
  { shot: 'placement-boss' },
  START,
  { step: 600 },
  { shot: 'battle-boss' },

  // 出撃の一覧（仲間が 15 人いて、ステージ 2 は出撃を選べる）
  { save: 'full' },
  CONTINUE,
  STAGE2,
  { step: 1 },
  SKIP,
  { step: 1 },
  { shot: 'placement-reach' },
  tap(98, 822), // 出撃を選ぶ
  { step: 1 },
  { shot: 'sortie' },
  tap(400, 400), // 出ていない人を押して、上限で断られる
  { step: 3 },
  { shot: 'sortie-refused' },

  // 仲間が 18 人のとき（写した 2 人を足す）。仲間の一覧と出撃の一覧が縦に送れる
  { save: 'full18', allies: 18 },
  CONTINUE,
  { step: 1 },
  { shot: 'select18' },
  { drag: { from: { x: 270, y: 900 }, to: { x: 270, y: 700 } } },
  { step: 1 },
  { shot: 'select18-scrolled' },
  tap(270, 700), // 送った後の 16 人目の枠より上の枠（強さの札が開く）
  { step: 1 },
  { shot: 'select18-card' },
  CLOSE_CARD,
  STAGE2,
  { step: 1 },
  SKIP,
  { step: 1 },
  tap(98, 822), // 出撃を選ぶ
  { step: 1 },
  { shot: 'sortie18' },
  { drag: { from: { x: 270, y: 560 }, to: { x: 270, y: 300 } } },
  { step: 1 },
  { shot: 'sortie18-scrolled' },

  // 戦場のアイテム（明るいステージ 4・暗いステージ 6）。6 は塔の壁に村人の顔の印も出る
  { save: 'item4' },
  CONTINUE,
  tap(340, 330),
  { step: 1 },
  ...readTalk(5), // 開始の会話 5 行
  { step: 1 },
  { shot: 'item-field' },
  { save: 'item6' },
  CONTINUE,
  { step: 1 },
  { shot: 'select-key-items' },
  tap(340, 470),
  { step: 1 },
  ...readTalk(7), // 開始の会話 7 行
  { step: 1 },
  { shot: 'item-dark' },

  // 10 をアイテム不足でクリアした後: 枠を押すと手がかり、家のボタンで村をたずねる
  { save: 'falseEnd' },
  CONTINUE,
  { step: 1 },
  { shot: 'select-false-end' },
  tap(256, 70), // まだの枠（書）
  { step: 120 },
  { shot: 'item-hint' },
  ...readTalk(1),
  { step: 1 },
  tap(221, 254), // ステージ 1 の家
  { step: 1 },
  { shot: 'visit-village' },
  tap(165, 440), // 1 人目の村人
  { step: 120 },
  { shot: 'visit-talk' },

  // 負け（全員 Lv1 でステージ 3 へ。レベルアップの札は押して閉じる）
  { save: 'weak' },
  CONTINUE,
  STAGE3,
  { step: 1 },
  SKIP,
  { step: 1 },
  START,
  ...Array.from({ length: 5 }, () => [{ step: 600 }, tap(270, 400)] as ShotStep[]).flat(),
  { step: 600 },
  { shot: 'defeat' },

  // 霧を破るアイテムが足りないボス戦。真相の後の「だいじなもの」は 6 枠。まだの枠を押すと手がかり、負けた後も手がかりが出る
  { save: 'mist20' },
  CONTINUE,
  { step: 1 },
  { shot: 'select-truth-items' },
  tap(288, 70), // まだの枠（清めの水）
  ...readTalk(2),
  { step: 1 },
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 150 } } },
  { step: 1 },
  tap(400, 560),
  { step: 1 },
  ...readTalk(7), // 開始の会話 7 行（足りないとき）
  { step: 1 },
  START,
  { step: 600 },
  { shot: 'battle-boss-mist' },
  ...Array.from({ length: 12 }, () => [{ step: 600 }, tap(470, 170)] as ShotStep[]).flat(),
  { step: 1 },
  { shot: 'defeat-mist' },
  tap(405, 728), // ステージを選ぶ
  { step: 120 },
  { shot: 'defeat-mist-hint' },

  // 3 つそろった後。10 の枠が次に行く枠と同じ見た目になり、だいじなものを押すと 10 へ戻る話が出る
  { save: 'allItems' },
  CONTINUE,
  { drag: { from: { x: 270, y: 600 }, to: { x: 270, y: 160 } } },
  { step: 1 },
  { shot: 'select-return' },
  tap(180, 70),
  { step: 120 },
  { shot: 'return-talk' },
];
