// 描き方が前提にしている絵の性質（重ね方・影・明るさ）を、書き出した PNG の画素で確かめる
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from '../../engine/png-node';

function load(name: string) {
  const { width, height, data } = readPng(readFileSync(join('assets/images', `${name}.png`)));
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3]!;
  return { width, height, data, alpha };
}

describe('縦の柵の 絵', () => {
  it('32px ずつ 南へ 重ねても、切れ目が 出ない', () => {
    const img = load('stand-fence_v');
    const filled = (y: number) => y >= 0 && y < img.height
      && Array.from({ length: img.width }, (_, x) => img.alpha(x, y)).some((a) => a === 255);
    const top = Array.from({ length: img.height }, (_, y) => y).find(filled)!;
    const gaps = Array.from({ length: 32 }, (_, i) => top + i).filter((y) => !filled(y));
    expect(gaps).toEqual([]);
  });
});

describe('崖の上の面の ふちの 絵', () => {
  // ふちの 外に 地面が 大きく のぞくと、となりの 影が 崖から 離れて 見える
  it.each(['h', 'v'])('cliff_top_%s の 透明な ふちは 2px まで', (shape) => {
    const img = load(`ground-cliff_top_${shape}`);
    for (let i = 0; i < 16; i++) {
      const line = Array.from({ length: 16 }, (_, k) => (shape === 'v' ? img.alpha(k, i) : img.alpha(i, k)));
      const first = line.indexOf(255);
      const last = line.lastIndexOf(255);
      expect(first).toBeLessThanOrEqual(2);
      expect(15 - last).toBeLessThanOrEqual(2);
    }
  });
});

describe('訪れた村の 絵', () => {
  const brightness = (name: string): number => {
    const { data } = load(name);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] !== 255) continue;
      sum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      n++;
    }
    return sum / n;
  };

  // 村は 1 ステージに 1 つで 見比べられないので、はっきり 暗くする
  it('まだの 村より 3 割近く 暗い', () => {
    expect(brightness('stand-village_visited') / brightness('stand-village')).toBeLessThan(0.72);
  });
});
