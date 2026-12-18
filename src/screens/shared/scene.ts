import type { Vec2 } from '../../core/types';
import type { ImageCache } from '../../render/images';
import type { App } from './app';

/** 画面の名前。main.ts の旧 Phase と同じ 10 個 */
export type SceneId =
  | 'title' | 'select' | 'talk' | 'placement' | 'battle' | 'levelup' | 'event' | 'outro' | 'result' | 'defeat';

/** 指（ポインタ）の入力。p は論理座標（540×945） */
export type PointerIn = { p: Vec2; pointerId: number };

/**
 * 画面の部品。毎コマの更新・描画・指の入力を持つ。
 * 入るときの準備が要る画面は、その画面のファイルが入り口の関数（例 enterSelect）を出す
 */
export type Scene = {
  /** realDt は前のコマからの実時間（秒）。?debug のスロー・一時停止を掛けるかは画面が決める（効くのは戦闘だけ） */
  update?(app: App, realDt: number): void;
  draw(app: App, ctx: CanvasRenderingContext2D, images: ImageCache): void;
  pointerDown?(app: App, ev: PointerIn): void;
  pointerMove?(app: App, ev: PointerIn): void;
  pointerUp?(app: App, ev: PointerIn): void;
  pointerCancel?(app: App, ev: PointerIn): void;
};

/** 戦闘の 1 歩の時間（秒）。sim はこの固定の dt で進む。撮影（?shot）も 1 コマをこの長さで進める */
export const FIXED_DT = 1 / 60;
