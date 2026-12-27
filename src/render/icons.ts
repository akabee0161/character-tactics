import type { IconName } from '../engine/schema/icon-names';
import { nowMs } from './clock';

/** 24×24 の図形。穴は evenodd で抜く */
const PATHS: Record<IconName, string> = {
  soundOn: 'M3 9v6h4l5 4V5L7 9zM14.5 8.5a5 5 0 0 1 0 7l1.4 1.4a7 7 0 0 0 0-9.8zM17.4 5.6a9 9 0 0 1 0 12.8l1.4 1.4a11 11 0 0 0 0-15.6z',
  soundOff: 'M3 9v6h4l5 4V5L7 9zM15.4 8 14 9.4l2.6 2.6L14 14.6l1.4 1.4 2.6-2.6 2.6 2.6 1.4-1.4-2.6-2.6L22 9.4 20.6 8 18 10.6z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z',
  heart: 'M12 21 3 12a5.5 5.5 0 0 1 9-7 5.5 5.5 0 0 1 9 7z',
  sword: 'M21 3h-5L7.5 11.5 5.5 9.5 4 11l3 3-4 4 3 3 4-4 3 3 1.5-1.5-2-2L21 8z',
  shield: 'M12 2 4 5v6c0 5 3.3 9 8 11 4.7-2 8-6 8-11V5z',
  ward: 'M12 2 4 5v6c0 5 3.3 9 8 11 4.7-2 8-6 8-11V5zm0 4.5 1.5 3.5 3.8.3-2.9 2.5.9 3.7-3.3-2-3.3 2 .9-3.7-2.9-2.5 3.8-.3z',
  halfShield: 'M12 2 4 5v6c0 5 3.3 9 8 11 4.7-2 8-6 8-11V5zm0 2.2 6 2.3V11c0 4-2.5 7-6 8.8z',
  brokenShield: 'M12 2 4 5v6c0 5 3.3 9 8 11l-2-7 3-3-3-3zM14 2.8 12.5 9l3 3-3 3 1.5 6.2c3.6-2 6-5.7 6-10.2V5z',
  boot: 'M6 3h7v8l6 3c2 1 2 2 2 4H6zM6 19.5h15V22H6zM1 6h4v2H1zM0 10h5v2H0zM1 14h4v2H1z',
  play: 'M6 3v18l15-9z',
  check: 'M3 12.5 5.5 10l4 4L19 4.5 21.5 7l-12 12z',
  close: 'M4 6.5 6.5 4 12 9.5 17.5 4 20 6.5 14.5 12l5.5 5.5-2.5 2.5-5.5-5.5L6.5 20 4 17.5 9.5 12z',
  lens: 'M10 2a8 8 0 1 0 4.9 14.3l5 5 2.1-2.1-5-5A8 8 0 0 0 10 2zm0 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  people: 'M8 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM16.5 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM1 20c0-5 3-7.5 7-7.5s7 2.5 7 7.5zM16.5 20H23c0-4.5-2.5-7-6.5-7-.7 0-1.3.1-1.9.2 1.3 1.7 1.9 4 1.9 6.8z',
  person: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-5.5 3-8.5 8-8.5s8 3 8 8.5z',
  join: 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM1 21c0-5.5 3-8.5 8-8.5s8 3 8 8.5zM18 4h3v3h3v3h-3v3h-3v-3h-3V7h3z',
  swap: 'M7 3 2 8l5 5v-3.5h13v-3H7zM17 11v3.5H4v3h13V21l5-5z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1.3 2v5.8l4.3 2.7 1.3-2-3-1.9V7z',
  flag: 'M5 2h2.5v2H20l-3.5 4L20 12H7.5v10H5z',
  skull: 'M12 2a9 9 0 0 0-9 9c0 3 1.5 5.3 4 6.8V21h2.5v-2h1.3v2h2.4v-2h1.3v2H17v-3.2c2.5-1.5 4-3.8 4-6.8a9 9 0 0 0-9-9zM8.5 9a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm7 0a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6z',
  crown: 'M2 6l5 4.5L12 3l5 7.5L22 6l-2 11H4zM4 18.5h16V21H4z',
  retry: 'M12 4V0l7 6-7 6V8a5.5 5.5 0 1 0 5.5 5.5H21A9 9 0 1 1 12 4z',
  map: 'M2 5l6-2.5 8 3 6-2.5v16l-6 2.5-8-3L2 21zm6.8.3v11.2l6.4 2.4V7.7z',
  skip: 'M2 4v16l9-8zM11 4v16l9-8zM20 4h2.5v16H20z',
  up: 'M12 3 3 13h5.5v8h7v-8H21z',
  down: 'M3 7h18L12 19z',
  wing: 'M2 4c8 0 15 1 20 8-2 0-3 0-4-.5.5 1.5.5 2.5 0 4-1.5-.5-2.5-1-3.5-2 0 1.5-.5 2.5-1 3.5C8 15.5 3 11 2 4z',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  fire: 'M13 1c1 5 6 7 6 13a7 7 0 0 1-14 0c0-3 1.5-5 3-6.5.3 1.5 1 2.5 2 3C9.5 7 10.5 3.5 13 1z',
  arrow: 'M2 10h12V5l8 7-8 7v-5H2z',
  medal: 'M6 1h4l2 5 2-5h4l-3.5 8a7 7 0 1 1-5 0z',
  star: 'M12 1l3.2 7.3 7.8.7-6 5.2 1.9 7.8L12 17.8 5.1 22 7 14.2 1 9l7.8-.7z',
  pendant: 'M3 1h2.8L12 9l6.2-8H21l-7 10a6 6 0 1 1-4 0zM12 13l-2.8 3.5L12 20l2.8-3.5z',
  book: 'M1 4c4-1.2 7.5-.8 10 1v15.5c-2.5-1.8-6-2.2-10-1zM23 4c-4-1.2-7.5-.8-10 1v15.5c2.5-1.8 6-2.2 10-1z',
  banner: 'M2 1h2.5v22H2zM6 2h16v16l-8-4-8 4zM14 4.5 11 8l3 3.5L17 8z',
  water: 'M12 1c4.5 6 8 9.8 8 14a8 8 0 1 1-16 0c0-4.2 3.5-8 8-14zM8 14a4.6 4.6 0 0 0 4 5v-2a3 3 0 0 1-2.2-3z',
  bell: 'M10 1h4v2.4c3.4.8 5 3.6 5 7V16l2.5 3h-19L5 16v-5.6c0-3.4 1.6-6.2 5-7zM9 20.5h6a3 3 0 0 1-6 0z',
  gem: 'M6 3h12l5 7-11 12L1 10zM8 5 6.5 9h4L11 5zM13 5l.5 4h4L16 5zM7 11l4 7V11z',
  house: 'M12 2 1 12h3v10h6v-7h4v7h6V12h3l-4-3.6V4h-3v1.6z',
};

/** Path2D はブラウザにしか無いので、使うときに作る */
const cache = new Map<IconName, Path2D>();

function pathOf(name: IconName): Path2D {
  let p = cache.get(name);
  if (p === undefined) {
    p = new Path2D(PATHS[name]);
    cache.set(name, p);
  }
  return p;
}

/** アイコンを描く。x・y は左上、size は一辺（px） */
export function drawIcon(
  ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(pathOf(name), 'evenodd');
  ctx.restore();
}

/** 「ここ」「次へ」の印をゆっくり上下させる量（0〜px）。時計は描画の時計（?shot では決まった値） */
export function bob(px = 6): number {
  return (px / 2) * (1 + Math.sin(nowMs() / 190));
}
