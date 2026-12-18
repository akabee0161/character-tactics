import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';

/**
 * 層の向きを守る。下の層（ゲームの規則）が、上の層（画面・測定・開発用）を import してはいけない。
 * 「ゲーム本体（core・engine）は測定（balance）を知らない」「規則の層は画面（ui・render・screens）を知らない」を、import の文字から見る。
 */
const SRC = resolve(__dirname);

/** 層 → その層が import してはいけない層 */
const FORBIDDEN: Record<string, string[]> = {
  engine: ['core', 'save', 'balance', 'ui', 'render', 'screens', 'dev'],
  core: ['save', 'balance', 'ui', 'render', 'screens', 'dev'],
  save: ['balance', 'ui', 'render', 'screens', 'dev'],
  balance: ['ui', 'render', 'screens', 'dev'],
  render: ['ui', 'screens', 'dev'],
};

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sourceFiles(p));
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')) out.push(p);
  }
  return out;
}

/** src の直下のフォルダ名（層）。src 直下のファイル（main.ts など）は null */
function layerOf(file: string): string | null {
  const parts = relative(SRC, file).split(sep);
  return parts.length > 1 ? parts[0]! : null;
}

function violations(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const from = layerOf(file);
    if (from === null) continue;
    const banned = FORBIDDEN[from];
    if (banned === undefined) continue;
    for (const imp of ts.preProcessFile(readFileSync(file, 'utf8')).importedFiles) {
      if (!imp.fileName.startsWith('.')) continue;
      const to = layerOf(resolve(dirname(file), imp.fileName));
      if (to !== null && banned.includes(to)) {
        found.push(`${relative(SRC, file)} (${from}) が ${imp.fileName} (${to}) を import している`);
      }
    }
  }
  return found;
}

describe('層の向き', () => {
  it('下の層が上の層を import しない', () => {
    expect(sourceFiles(SRC).length).toBeGreaterThan(50); // 走査が空振りしていない
    expect(violations()).toEqual([]);
  });
});
