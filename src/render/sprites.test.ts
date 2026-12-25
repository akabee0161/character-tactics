import { describe, expect, it } from 'vitest';
import { FOOT_BELOW } from '../engine/footprint';
import { FOOT_INSET, bodyCenter, faceImageFor, smoothFor } from './sprites';
import type { SpriteDef } from './sprites';

const ANIM = { frames: 1, fps: 1 };
function withSheet(frame: number): SpriteDef {
  return {
    color: '#ffffff', role: '',
    sprites: { role: null, face: null, faceSmall: null, map: { sheet: 'x.png', frame, idle: ANIM, walk: ANIM, attack: ANIM } },
  };
}
const NO_SHEET: SpriteDef = { color: '#ffffff', role: '', sprites: { role: null, face: null, faceSmall: null, map: null } };

describe('bodyCenter', () => {
  it('32px のコマでは、足元の行（y=30）が足元に来るよう、中心は 14px 上', () => {
    expect(FOOT_INSET).toBe(2);
    expect(bodyCenter({ x: 100, y: 200 }, withSheet(32), 11)).toEqual({ x: 100, y: 186 });
  });

  it('48px のコマ（ガルム）では 22px 上', () => {
    expect(bodyCenter({ x: 100, y: 200 }, withSheet(48), 11)).toEqual({ x: 100, y: 178 });
  });

  it('シートが無ければ、丸の下端が足元に来るよう fallback ぶん上', () => {
    expect(bodyCenter({ x: 100, y: 200 }, NO_SHEET, 11)).toEqual({ x: 100, y: 189 });
  });
});

describe('smoothFor', () => {
  it('64px の顔を 32px の枠に出すときはぼかす', () => {
    expect(smoothFor(64, 32)).toBe(true);
  });

  it('等倍ではぼかさない', () => {
    expect(smoothFor(64, 64)).toBe(false);
  });

  it('拡大ではぼかさない（16px の役割アイコンを 32px で出すなど）', () => {
    expect(smoothFor(16, 32)).toBe(false);
  });

  it('差し替え前の 128px の顔は、64px の枠でも 32px の枠でもぼかす', () => {
    expect(smoothFor(128, 64)).toBe(true);
    expect(smoothFor(128, 32)).toBe(true);
  });
});

describe('足元の箱', () => {
  it('下の幅は、足元の行から絵の下端までの FOOT_INSET と同じ', () => {
    expect(FOOT_BELOW).toBe(FOOT_INSET);
  });
});

describe('faceImageFor', () => {
  it('40px 以下は小さい顔、64px は大きい顔', () => {
    const s = { face: 'a-face.png', faceSmall: 'a-face-small.png' };
    expect(faceImageFor(s, 64)).toBe('a-face.png');
    expect(faceImageFor(s, 40)).toBe('a-face-small.png');
    expect(faceImageFor(s, 32)).toBe('a-face-small.png');
  });

  it('小さい顔が無ければ どの大きさでも 大きい顔', () => {
    expect(faceImageFor({ face: 'a-face.png', faceSmall: null }, 32)).toBe('a-face.png');
    expect(faceImageFor({ face: null, faceSmall: null }, 32)).toBeNull();
  });
});
