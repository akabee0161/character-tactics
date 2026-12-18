import { lookupDef } from '../engine/registry';
import type { Registry, Speaker } from '../engine/registry';

/**
 * 定義が見つからない id を描くときの代わり。灰色の丸で、名前は id のまま出す。
 * 読み込みの確認で弾かれるので本番では出ないが、描画は落とさずに続ける
 */
export function fallbackDef(name: string): Speaker {
  return { name, color: '#888888', role: '', sprites: { role: null, face: null, faceSmall: null, map: null } };
}

/** 仲間か敵の定義。見つからなければ fallbackDef（名前は id） */
export function defOrFallback(reg: Registry, defId: string): Speaker {
  return lookupDef(reg, defId) ?? fallbackDef(defId);
}
