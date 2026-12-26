import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import type { StageDef } from '../engine/schema/stage';
import { linesOf, storyPage, whenLabels } from './story-page';

const reg = testRegistry();
const own = (over: Partial<StageDef>) => ({ ...reg, stages: [{ ...reg.stages[0]!, ...over }] });

describe('会話の通し読みのページ', () => {
  it('範囲の全部の会話の行が、ステージ順に 1 度ずつ出る', () => {
    const html = storyPage(reg, 1, 10);
    const shown = [...html.matchAll(/data-at="([^"]+)"/g)].map((m) => m[1]!);
    const want = reg.stages.slice(0, 10).flatMap((s) => linesOf(s).map((l) => l.at));
    expect(want.length).toBeGreaterThan(300);
    expect(new Set(shown).size).toBe(shown.length);
    expect([...shown].sort()).toEqual([...want].sort());
    const stages = shown.filter((at) => !at.includes('hint')).map((at) => Number(/^stage(\d+)/.exec(at)![1]));
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    // 段階 3 の手がかりは、ステージ 10 の後にまとめる
    expect(html.indexOf('.hint[0]"')).toBeGreaterThan(html.lastIndexOf('data-at="stage10 outro'));
  });

  it('範囲の外のステージは出ない', () => {
    const html = storyPage(reg, 2, 3);
    expect([...new Set([...html.matchAll(/data-at="stage(\d+) /g)].map((m) => m[1]))]).toEqual(['2', '3']);
  });

  it('条件が日本語の札で出る', () => {
    expect(whenLabels(reg, undefined)).toEqual([]);
    expect(whenLabels(reg, { phase: ['falseEnd'], member: ['ally06'] })).toEqual(['10 をクリア（不足）', 'セラがいる']);
    expect(whenLabels(reg, { notMember: ['ally06'], garumItems: 'all' })).toEqual(['セラがいない', 'アイテムが 3 つそろっている']);
    expect(whenLabels(reg, { visitor: ['gau', 'ines'], visit: false })).toEqual(['ガウ・イネスがたずねた', '戦いの途中だけ']);
    expect(whenLabels(reg, { notVisitor: ['roran'], visit: true })).toEqual(['ロラン以外がたずねた', '戦わずにたずねた']);
    expect(storyPage(reg, 1, 10)).toContain('セラがいない');
  });

  it('加入の会話にも、いつ出るかが付く', () => {
    const html = storyPage(reg, 3, 3);
    const recruit = [...html.matchAll(/data-at="stage3 villages\.v1\.recruit\[\d+\]".*?<p>/g)].map((m) => m[0]);
    expect(recruit.length).toBeGreaterThan(0);
    for (const line of recruit) expect(line).toContain('戦いの途中だけ');
    expect(storyPage(reg, 4, 4)).toMatch(/加入: [^<]+<small>まだ仲間でないとき<\/small>/);
  });

  it('文の < や & が、そのまま HTML にならない', () => {
    const intro = [{ speaker: 'gau', text: '<b>a</b> & "b"\n次', lineId: null }];
    const html = storyPage(own({ intro }), 1, 1);
    expect(html).toContain('&lt;b&gt;a&lt;/b&gt; &amp; &quot;b&quot;<br>次');
    expect(html).not.toContain('<b>a</b>');
  });
});
