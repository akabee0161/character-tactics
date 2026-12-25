// 立っている物とユニットの体を描く順（純粋な関数）
import type { Unit } from '../../core/types';
import type { Stand } from './stand-art';

export type Drawn = { kind: 'stand'; stand: Stand } | { kind: 'unit'; unit: Unit };

/** 奥から描く順。飛ぶユニットは最後。同じ足もとなら物が先、ユニットどうしは元の並び順 */
export function drawOrder(stands: Stand[], units: { unit: Unit; footY: number }[]): Drawn[] {
  const items: { drawn: Drawn; flying: boolean; foot: number }[] = [
    // 物を先に並べておくと、安定した並べ替えで「同じ足もとなら物が先」になる
    ...stands.map((stand) => ({ drawn: { kind: 'stand' as const, stand }, flying: false, foot: stand.foot })),
    ...units.map(({ unit, footY }) => ({ drawn: { kind: 'unit' as const, unit }, flying: unit.flying, foot: footY })),
  ];
  return items.sort((a, b) => Number(a.flying) - Number(b.flying) || a.foot - b.foot).map((i) => i.drawn);
}
