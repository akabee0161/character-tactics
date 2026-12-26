import { expectedSave } from '../balance/party';
import { GARUM_ITEMS, ITEM_IDS, ZARUBA_ITEMS } from '../core/story';
import type { Registry } from '../engine/registry';
import type { SaveData } from '../save/save';

/**
 * 試遊（?trial=<ステージ>）。そのステージより前をクリア済みにし、仲間を想定レベルにしたセーブを返す。
 * &items= で持ち物を替える。コンマで並べた ID と、3 つまとめた garum・zaruba が書ける
 * （10 の &items=garum で真相の結末、20 の &items=garum,water でザルバ用が 1 つだけの戦い）。
 * 指定が無い・知らないステージなら null。呼ぶ側は、このセーブの書き込みを本物の保存先へ届かせない
 */
export function trialSave(reg: Registry, search: string): SaveData | null {
  const params = new URLSearchParams(search);
  const stage = reg.stages.find((s) => s.id === params.get('trial'));
  if (stage === undefined) return null;
  const save = expectedSave(reg, stage, stage.expectedLevel, 1);
  const items = params.get('items');
  if (items !== null) {
    const names = items.split(',').flatMap((n): readonly string[] => (n === 'garum' ? GARUM_ITEMS : n === 'zaruba' ? ZARUBA_ITEMS : [n]));
    save.items = ITEM_IDS.filter((id) => names.includes(id));
  }
  return save;
}
