import { pickStageIntro, talkKey } from '../../core/dialogue';
import { canSkipIntro, talkContextOf } from '../../save/progression';
import type { TalkLine } from '../../core/dialogue';
import type { SimCommand } from '../../core/sim';
import { initialSortie } from '../../core/sortie';
import { createBattleState, rebuildForSortie } from '../../core/state';
import type { BattleState } from '../../core/types';
import { makeAnimStore } from '../../render/anim';
import type { AnimStore } from '../../render/anim';
import { makeEffectState } from '../../render/effects';
import type { EffectState } from '../../render/effects';
import { escortDefIds } from '../../render/objectives-view';
import { makeFallenState } from './fallen';
import type { FallenState } from './fallen';
import type { PointerStart } from './input';
import { TALK_BODY_X, TALK_MAX_LINES, TALK_PAD, TALK_WINDOW } from './layout';
import type { LevelUpEvent } from './levelup';
import { makeSpeechState } from './speech';
import type { SpeechState } from './speech';
import { makeTalkState } from './talk-state';
import type { TalkState } from './talk-state';
import type { App } from './app';

/** 1 回の戦闘の状態。配置・戦闘・会話（開始・村/加入・終わり）・レベルアップ・負けの画面が共有する */
export type BattleSession = {
  stageIndex: number;
  stageId: string;
  /** beginStage で決めた乱数の種。出撃を選び直して状態を作り直すときに使い直す */
  seed: number;
  battle: BattleState;
  /** 護衛対象の defId。beginStage で 1 度だけ作る */
  escorts: Set<string>;
  selected: string | null;
  /** 行き先を選ぶ必殺技を構えている仲間の uid。次にマップを押した所へ出す */
  pendingSkill: string | null;
  pointerStart: PointerStart | null;
  /** ドラッグ中の指の位置（マップ座標）。プレビュー描画が読む */
  dragMap: { x: number; y: number } | null;
  /** 次の tick で sim に渡す指示 */
  commands: SimCommand[];
  /** 固定 dt で進めるための、まだ進めていない時間 */
  accumulator: number;
  /** 戦闘を止めて札を出す順番待ちのレベルアップ。先頭から 1 人ずつ出す */
  levelUps: LevelUpEvent[];
  talk: TalkState | null;
  /** 今の開始・終わりの会話の鍵（読み終えたら覚える）。村・加入の会話の間は使わない */
  talkKey: string | null;
  /** 開始・終わりの会話を飛ばせるか。会話を始めるときに 1 度だけ決める */
  talkSkippable: boolean;
  /** 'event' の会話が、加入の会話（true）か村の会話（false）か。村と説得が同じ tick に起きても取り違えない */
  eventTalkIsRecruit: boolean;
  effects: EffectState;
  anim: AnimStore;
  speech: SpeechState;
  fallen: FallenState;
};

/** 会話の窓の本文の幅 */
export const TALK_MAX_WIDTH = TALK_WINDOW.w - TALK_BODY_X - TALK_PAD;

/** 会話の行から、窓に合わせて折り返した会話の状態を作る */
export function startTalk(app: App, lines: TalkLine[]): TalkState {
  return makeTalkState(lines, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
}

/**
 * ステージを始める。retry のときは、前に「始める」を押したときの出撃と置き場所で始める。
 * 開始の会話があれば会話へ、無ければ配置へ進む
 */
export function beginStage(app: App, index: number, retry: boolean): void {
  const { reg, save, retryStart } = app;
  const stage = reg.stages[index]!;
  const seed = app.services.seed();
  const battle = retry && retryStart !== null && retryStart.stageId === stage.id
    ? rebuildForSortie(reg, stage, save, seed, retryStart.sortie, retryStart.positions)
    : createBattleState(reg, stage, save, seed, initialSortie(reg, stage, save.members, save.sortie));
  const ctx = talkContextOf(reg, save);
  const talk = startTalk(app, pickStageIntro(reg, battle.stage, ctx));
  app.session = {
    stageIndex: index,
    stageId: stage.id,
    seed,
    battle,
    escorts: new Set(escortDefIds(battle.stage)),
    selected: null,
    pendingSkill: null,
    pointerStart: null,
    dragMap: null,
    commands: [],
    accumulator: 0,
    levelUps: [],
    talk,
    talkKey: talkKey(battle.stage, 'intro', ctx),
    talkSkippable: canSkipIntro(save, battle.stage, ctx),
    eventTalkIsRecruit: false,
    effects: makeEffectState(),
    anim: makeAnimStore(),
    speech: makeSpeechState(),
    fallen: makeFallenState(),
  };
  app.overlay = null;
  app.scene = talk.done ? 'placement' : 'talk';
}
