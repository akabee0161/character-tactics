export type StatKey = 'maxHp' | 'power' | 'guard' | 'speed' | 'resist';

export type Vec2 = { x: number; y: number };
export type AttackKind = 'melee' | 'bow' | 'magic' | 'heal';

export const ATTACK_KINDS: readonly AttackKind[] = ['melee', 'bow', 'magic', 'heal'];

/** ステージの1マスの大きさ。これ以外の cell は受け付けない（docs/development.md「アセットの大きさの規約」） */
export const CELL_PX = 32;

export const STAT_KEYS: readonly StatKey[] = ['maxHp', 'power', 'guard', 'speed', 'resist'];
