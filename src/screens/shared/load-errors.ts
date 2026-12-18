import type { ValidationError } from '../../engine/schema/validate';
import { INK, clear } from './widgets';

/** データの読み込みに失敗したときの画面。何が読めなかったかを 20 件まで並べる */
export function drawLoadErrors(ctx: CanvasRenderingContext2D, errors: ValidationError[]): void {
  clear(ctx);
  ctx.fillStyle = '#ff9a9a';
  ctx.font = '28px sans-serif';
  ctx.fillText('データの 読み込みに 失敗しました', 40, 80);
  ctx.fillStyle = INK;
  ctx.font = '13px monospace';
  errors.slice(0, 20).forEach((e, i) => {
    ctx.fillText(`${e.file} ${e.path}: ${e.reason}`, 40, 130 + i * 20);
  });
  if (errors.length > 20) {
    ctx.fillText(`ほか ${errors.length - 20} 件`, 40, 130 + 20 * 20);
  }
}
