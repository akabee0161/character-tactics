/**
 * 描画が使う時計（ミリ秒）。ふだんは performance.now()。
 * 撮影（?shot）のときだけ、コマ数から決まる時計に差し替えて、明かりの揺れなどを毎回同じ値にする
 */
let clock: () => number = () => performance.now();

export function nowMs(): number {
  return clock();
}

export function setClock(fn: () => number): void {
  clock = fn;
}
