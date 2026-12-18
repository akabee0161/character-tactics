import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** PNG の IHDR は先頭24バイトに入っている。幅は 16、高さは 20 バイト目から */
function pngSize(path: string): { w: number; h: number } {
  const b = readFileSync(path);
  if (b.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`PNG では ない: ${path}`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/**
 * ユニット・敵の JSON から、役割アイコン（sprites.role）を集める。
 * role が null や省略の定義は、画像なし（役割名の文字を出す。schema が受け付ける）なので、サイズの検査から外す
 */
function roles(dir: string): { file: string; role: string }[] {
  const out: { file: string; role: string }[] = [];
  for (const n of readdirSync(dir)) {
    if (!n.endsWith('.json')) continue;
    const file = join(dir, n);
    const json = JSON.parse(readFileSync(file, 'utf8')) as { sprites?: { role?: string | null } };
    const role = json.sprites?.role;
    if (typeof role === 'string') out.push({ file, role });
  }
  return out;
}

const ALL = [...roles('assets/units'), ...roles('assets/enemies')];

describe('役割アイコン', () => {
  it('画像を持つユニットと敵が 1 つ以上ある', () => {
    expect(ALL.length).toBeGreaterThan(0);
  });

  it.each(ALL)('$file の $role は 32x32', ({ role }) => {
    const { w, h } = pngSize(join('assets/images', role));
    expect({ w, h }).toEqual({ w: 32, h: 32 });
  });

  it('敵は自分用の仮のアイコン（role-teki*）を使わない', () => {
    const own = ALL.filter(({ file, role }) => file.startsWith('assets/enemies') && role.startsWith('role-teki'));
    expect(own.map((r) => r.file)).toEqual([]);
  });
});
