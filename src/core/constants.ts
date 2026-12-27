/** 近接の間合い。ユニット定義の range とは別に、脅威判定・かけぬけるの当たり判定に使う */
export const MELEE_RANGE = 24;

/** この HP 割合を下回ると、ピンチのセリフを1度だけ出す */
export const PINCH_RATIO = 0.3;

/** 飛翔体の速さ（px/秒）。攻撃種別だけで決まる */
export const PROJECTILE_SPEED: Record<'bow' | 'magic', number> = { bow: 480, magic: 360 };

/**
 * 敵と味方が近づける最小の距離。近接の間合い（MELEE_RANGE）と同じにして、
 * ここまで近づけば近接攻撃が届くようにする
 */
export const MIN_SEPARATION = 24;

/**
 * 射程の判定に足す誤差。最小距離で押し戻した位置は、浮動小数点の誤差で射程を
 * わずかに超えることがあり、そのままだと交戦が成立しないまま止まってしまう
 */
export const RANGE_EPS = 1e-6;

/** 近接の味方が、移動の指示が無いときに自分から敵へ詰め寄る距離（2マス） */
export const AUTO_CLOSE_RANGE = 64;

export { MAX_PARTY } from '../engine/limits';

/** 説得が始まる距離（2マス）。決められた仲間がこの距離以内に入った敵に話しかける */
export const PERSUADE_RANGE = 64;

/**
 * 村の外枠からこの幅だけ外に出ても、訪れたことにする（px）。
 * 村のマスをタップすると、ユニットは隣の歩けるマスの中心（縁から 16px）へ向かうので、それに 2px の余裕を足した
 */
export const VISIT_MARGIN = 18;

/** 波の敵を出す場所から、この距離以内にユニットがいたら、近くの空いたマスへずらして出す（MELEE_RANGE と同じ値） */
export const SPAWN_CLEAR_DIST = MELEE_RANGE;

/** 波が出る何秒前から、出る場所に警告の印を出すか（仮の値。ステージ 1〜3 の調整で見直してよい） */
export const WAVE_WARN_SECONDS = 3;

/** 落ちているアイテムのマスの真ん中から、この距離に仲間が入ると拾う（px） */
export const ITEM_RANGE = 24;
