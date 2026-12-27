import type { Vec2 } from '../../core/types';
import type { Registry } from '../../engine/registry';
import type { ClearRecord, XpGain } from '../../save/progression';
import type { TalkSound } from '../../audio/web-audio';
import { newSave, writeSave } from '../../save/save';
import { loadSoundOn, writeSoundOn } from '../../save/sound-setting';
import type { SaveData, StorageLike } from '../../save/save';
import { markTalkRead } from '../../save/progression';
import type { DebugClock } from './debug';
import type { Overlay } from './overlay';
import type { Measure, TalkState } from './talk-state';
import type { SceneId } from './scene';
import type { BattleSession } from './session';

/**
 * 画面が外（ブラウザ）から借りる物。main.ts が本物を、テストが偽物を渡す。
 * 画面の処理（scene.ts）は、これを通してだけ window や Canvas に触れる
 */
export type Services = {
  storage: StorageLike;
  /** 音の設定の保存先。試遊では storage がメモリだけになるので、分けて持つ */
  settings: StorageLike;
  /** 会話の文字幅（TALK_FONT で測る） */
  measure: Measure;
  /** 押した指の以後の入力を、キャンバスの外へ出ても受け取る */
  capture(pointerId: number): void;
  /** ステージを始めるときの乱数の種 */
  seed(): number;
  /** ?debug のとき。戦闘の一時停止・コマ送り・スローが効く */
  debug: boolean;
  debugClock: DebugClock;
  /** 会話の音。?shot では何もしない物を渡す */
  sound: TalkSound;
};

/** ゲーム全体の状態。画面をまたいで使う物はここか、1 回の戦闘（BattleSession）に置く */
export type App = {
  reg: Registry;
  save: SaveData;
  /** タイトルの「続きから」を押せるか。セーブを書けたことがあれば true */
  hasSave: boolean;
  /** 音のあり・なし。開き直しても残る */
  soundOn: boolean;
  scene: SceneId;
  /** タイトルで、セーブを消す前の確認を出しているか */
  confirmNew: boolean;
  /** 今の（または直前の）戦闘。最初のステージを始めるまでは null */
  session: BattleSession | null;
  /** 札や敵の一覧・出撃の一覧を重ねているとき。重ねている間は、下の画面に入力が届かない */
  overlay: Overlay | null;
  /**
   * ステージ選択の縦スクロール。ステージの一覧（scrollY）と下の仲間の一覧（rosterScroll）を別々に送る。
   * drag は今送っている指と、どちらの一覧を送っているか（target）。
   * 盤面のドラッグ（session.pointerStart / dragMap）とは別系統で持つ。1 つに混ぜると、画面ごとに意味の違う値が同じ変数に入って読めなくなる
   */
  select: {
    scrollY: number;
    rosterScroll: number;
    drag: {
      target: 'stages' | 'roster'; pointerId: number; startX: number; startY: number; startScrollY: number;
      /** 一度でも TAP_SLOP を超えて動かしたか。超えたら、開始点へ戻して離してもタップにしない */
      moved: boolean;
    } | null;
  };
  /** 戦わない会話（足りないアイテムの手がかり・村をたずねる）。readKey は読み終えたら覚える鍵 */
  storyTalk: { talk: TalkState; readKey: string | null; retry: number | null } | null;
  /** 勝った後の結果の画面に出す物 */
  result: { gains: XpGain[]; clear: ClearRecord } | null;
  /** 「始める」を押したときの出撃と置き場所。負けて挑み直すとき、同じ出撃・同じ置き場所で始める */
  retryStart: { stageId: string; sortie: string[]; positions: Map<string, Vec2> } | null;
  services: Services;
};

export function createApp(reg: Registry, loaded: SaveData | null, services: Services): App {
  return {
    reg,
    save: loaded ?? newSave(reg),
    hasSave: loaded !== null,
    soundOn: loadSoundOn(services.settings),
    scene: 'title',
    confirmNew: false,
    session: null,
    overlay: null,
    select: { scrollY: 0, rosterScroll: 0, drag: null },
    storyTalk: null,
    result: null,
    retryStart: null,
    services,
  };
}

/** 画面を替える。入るときの準備が要る画面は、その画面の入り口の関数（enterSelect など）を使う */
export function goTo(app: App, id: SceneId): void {
  app.scene = id;
}

/** セーブを書く。書けたら hasSave を true にする。書けない環境（容量・禁止）でも先へ進み、hasSave は前の値を保つ */
export function persist(app: App): void {
  app.hasSave = writeSave(app.services.storage, app.save) || app.hasSave;
}

/** 読んだ会話を覚えてセーブに書く。key が null か、もう覚えていれば何もしない */
export function rememberTalk(app: App, key: string | null): void {
  if (key === null) return;
  const next = markTalkRead(app.save, key);
  if (next === app.save) return;
  app.save = next;
  persist(app);
}

export function toggleSound(app: App): void {
  app.soundOn = !app.soundOn;
  writeSoundOn(app.services.settings, app.soundOn);
}
