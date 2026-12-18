import { defeatScene } from '../defeat/scene';
import { resultScene } from '../result/scene';
import { selectScene } from '../select/scene';
import { eventScene, outroScene, talkScene } from '../talk/scene';
import { titleScene } from '../title/scene';
import type { Scene, SceneId } from './scene';

/** 画面の名前 → 画面の部品。main.ts は今の画面の部品へ入力・更新・描画を渡す */
export const SCENES: Partial<Record<SceneId, Scene>> = {
  title: titleScene,
  select: selectScene,
  talk: talkScene,
  event: eventScene,
  outro: outroScene,
  result: resultScene,
  defeat: defeatScene,
};
