import { expectedSave } from '../balance/party';
import type { Registry } from '../engine/registry';
import type { SaveData } from '../save/save';

/**
 * 試遊（?trial=<ステージ>）。そのステージより前をクリア済みにし、仲間を想定レベルにしたセーブを返す。
 * 指定が無い・知らないステージなら null。呼ぶ側は、このセーブの書き込みを本物の保存先へ届かせない
 */
export function trialSave(reg: Registry, search: string): SaveData | null {
  const id = new URLSearchParams(search).get('trial');
  const stage = reg.stages.find((s) => s.id === id);
  return stage === undefined ? null : expectedSave(reg, stage, stage.expectedLevel, 1);
}
