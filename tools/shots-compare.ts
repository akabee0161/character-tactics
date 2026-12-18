// 撮った画面を 2 つのフォルダで比べる CLI。使い方: npm run shots:compare -- <a> <b>
// 終了コード: 0 = 全画面で画素が一致、1 = 違う画面がある、2 = 使い方の誤り・フォルダや PNG が読めない・比べる画面が 0 枚
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { comparePixels } from '../src/dev/shot-compare';
import { readPng } from '../src/engine/png-node';

function pngNames(dir: string): string[] {
  return readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).sort();
}

function main(): number {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  if (args.length !== 2) {
    console.error('使い方: npm run shots:compare -- <a> <b>');
    return 2;
  }
  const [a, b] = args as [string, string];
  let namesA: string[];
  let namesB: string[];
  try {
    namesA = pngNames(a);
    namesB = pngNames(b);
  } catch (e) {
    console.error(`フォルダが読めない: ${e instanceof Error ? e.message : String(e)}`);
    return 2;
  }
  if (namesA.length === 0 || namesB.length === 0) {
    console.error(`比べる画面が無い（${a}: ${namesA.length} 枚、${b}: ${namesB.length} 枚）。撮影が失敗していないか確かめてください`);
    return 2;
  }
  let ng = 0;
  for (const n of namesA) if (!namesB.includes(n)) { console.log(`NG  ${n}: ${b} に無い`); ng++; }
  for (const n of namesB) if (!namesA.includes(n)) { console.log(`NG  ${n}: ${a} に無い`); ng++; }
  const both = namesA.filter((n) => namesB.includes(n));
  for (const n of both) {
    let pa;
    let pb;
    try {
      pa = readPng(readFileSync(join(a, `${n}.png`)));
      pb = readPng(readFileSync(join(b, `${n}.png`)));
    } catch (e) {
      console.error(`${n}.png が読めない: ${e instanceof Error ? e.message : String(e)}`);
      return 2;
    }
    const d = comparePixels(pa, pb);
    if (!d.sameSize) {
      console.log(`NG  ${n}: 大きさが違う（${pa.width}×${pa.height} と ${pb.width}×${pb.height}）`);
      ng++;
    } else if (d.diffPixels > 0) {
      console.log(`NG  ${n}: ${d.diffPixels} 画素が違う`);
      ng++;
    }
  }
  console.log(ng === 0 ? `一致: ${both.length} 枚` : `違いあり: ${ng} 件`);
  return ng === 0 ? 0 : 1;
}

process.exit(main());
