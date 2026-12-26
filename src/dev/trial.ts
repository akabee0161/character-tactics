import { expectedSave } from '../balance/party';
import { GARUM_ITEMS } from '../core/story';
import type { Registry } from '../engine/registry';
import type { SaveData } from '../save/save';

/**
 * 試遊（?trial=<ステージ>）。そのステージより前をクリア済みにし、仲間を想定レベルにしたセーブを返す。
 * &items=garum を付けるとガルム用のアイテム 3 つを持って始まる（10 の真相の結末を見る）。
 * 指定が無い・知らないステージなら null。呼ぶ側は、このセーブの書き込みを本物の保存先へ届かせない
 */
export function trialSave(reg: Registry, search: string): SaveData | null {
  const params = new URLSearchParams(search);
  const stage = reg.stages.find((s) => s.id === params.get('trial'));
  if (stage === undefined) return null;
  const save = expectedSave(reg, stage, stage.expectedLevel, 1);
  if (params.get('items') === 'garum') save.items = [...GARUM_ITEMS];
  return save;
}
