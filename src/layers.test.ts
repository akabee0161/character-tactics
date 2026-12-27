import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';

/**
 * 層の向きを守る。下の層（ゲームの規則）が、上の層（画面・測定・開発用）を import してはいけない。
 * 「ゲーム本体（core・engine）は測定（balance）を知らない」「規則と描画の層は画面（screens）を知らない」を、import の文字から見る。
 * 画面（screens）はどの層を import してもよい。ブラウザ（window・document・localStorage）に触れてよいのは main.ts と dev だけ
 */
const SRC = resolve(__dirname);

/** 層 → その層が import してはいけない層 */
const FORBIDDEN: Record<string, string[]> = {
  engine: ['audio', 'core', 'save', 'balance', 'render', 'screens', 'dev'],
  core: ['audio', 'save', 'balance', 'render', 'screens', 'dev'],
  save: ['audio', 'balance', 'render', 'screens', 'dev'],
  balance: ['audio', 'render', 'screens', 'dev'],
  render: ['audio', 'screens', 'dev'],
};

/** ブラウザの物を名前で参照してはいけない層。globalThis から辿るのも、時計・画面の更新の関数を直に呼ぶのも同じに扱う */
const NO_DOM = ['engine', 'core', 'save', 'balance', 'screens'];
const DOM_NAMES = new Set([
  'window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'globalThis',
  'performance', 'requestAnimationFrame',
]);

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

/** コメント・文字列を除いた、名前としての DOM_NAMES の出現 */
function domUses(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const layer = layerOf(file);
    if (layer === null || !NO_DOM.includes(layer)) continue;
    const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && DOM_NAMES.has(node.text)) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
        found.push(`${relative(SRC, file)}:${line + 1} が ${node.text} を参照している`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

describe('層の向き', () => {
  it('下の層が上の層を import しない', () => {
    expect(sourceFiles(SRC).length).toBeGreaterThan(50); // 走査が空振りしていない
    expect(violations()).toEqual([]);
  });

  it('src/ui は無い（画面の物は src/screens に置く）', () => {
    expect(sourceFiles(SRC).some((f) => layerOf(f) === 'ui')).toBe(false);
  });

  it('テスト用の App（screens/shared/test-app.ts）は、テストのファイルからだけ import する', () => {
    const found = sourceFiles(SRC).filter((f) =>
      ts.preProcessFile(readFileSync(f, 'utf8')).importedFiles.some((imp) => /(^|\/)test-app$/.test(imp.fileName)),
    ).map((f) => relative(SRC, f));
    expect(found).toEqual([]);
  });

  it('規則の層と画面の層は、ブラウザ（window・document・localStorage など）に触れない', () => {
    expect(sourceFiles(SRC).filter((f) => layerOf(f) === 'screens').length).toBeGreaterThan(20); // 走査が空振りしていない
    expect(domUses()).toEqual([]);
  });
});
