import { battleScene } from '../battle/scene';
import { defeatScene } from '../defeat/scene';
import { levelupScene } from '../levelup/scene';
import { placementScene } from '../placement/scene';
import { resultScene } from '../result/scene';
import { selectScene } from '../select/scene';
import { storyTalkScene } from '../story-talk/scene';
import { eventScene, outroScene, talkScene } from '../talk/scene';
import { titleScene } from '../title/scene';
import type { Scene, SceneId } from './scene';

/** 画面の名前 → 画面の部品。main.ts は今の画面の部品へ入力・更新・描画を渡す */
export const SCENES: Record<SceneId, Scene> = {
  title: titleScene,
  select: selectScene,
  talk: talkScene,
  placement: placementScene,
  battle: battleScene,
  levelup: levelupScene,
  event: eventScene,
  outro: outroScene,
  storyTalk: storyTalkScene,
  result: resultScene,
  defeat: defeatScene,
};
