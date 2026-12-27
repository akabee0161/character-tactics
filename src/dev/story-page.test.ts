import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import type { StageDef } from '../engine/schema/stage';
import { linesOf, storyPage, whenLabels } from './story-page';

const reg = testRegistry();
const own = (over: Partial<StageDef>) => ({ ...reg, stages: [{ ...reg.stages[0]!, ...over }] });

describe('会話の通し読みのページ', () => {
  it('範囲の全部の会話の行が、ステージ順に 1 度ずつ出る', () => {
    const html = storyPage(reg, 1, 20);
    const shown = [...html.matchAll(/data-at="([^"]+)"/g)].map((m) => m[1]!);
    const want = reg.stages.flatMap((s) => linesOf(s).map((l) => l.at));
    expect(want.length).toBeGreaterThan(300);
    expect(new Set(shown).size).toBe(shown.length);
    expect([...shown].sort()).toEqual([...want].sort());
    const stages = shown.filter((at) => !at.includes('hint')).map((at) => Number(/^stage(\d+)/.exec(at)![1]));
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    // 段階 3 の手がかりは、ガルム用を 10 の後、ザルバ用を 20 の後にまとめる
    for (const [item, after] of [['stage4 items.pendant', 'stage10'], ['stage12 items.water', 'stage20']] as const) {
      expect(html.indexOf(`data-at="${item}.hint[0]"`)).toBeGreaterThan(html.lastIndexOf(`data-at="${after} outro`));
    }
    expect(html.lastIndexOf('stage4 items.pendant.hint')).toBeLessThan(html.indexOf('data-at="stage11 intro'));
  });

  it('範囲の外のステージは出ない', () => {
    const html = storyPage(reg, 2, 3);
    expect([...new Set([...html.matchAll(/data-at="stage(\d+) /g)].map((m) => m[1]))]).toEqual(['2', '3']);
  });

  it('条件が日本語の札で出る', () => {
    expect(whenLabels(reg, undefined)).toEqual([]);
    expect(whenLabels(reg, { phase: ['falseEnd'], member: ['ally06'] })).toEqual(['10 をクリア（不足）', 'セラがいる']);
    expect(whenLabels(reg, { notMember: ['ally06'], garumItems: 'all' })).toEqual(['セラがいない', 'アイテムが 3 つそろっている']);
    expect(whenLabels(reg, { zarubaItems: 'short' })).toEqual(['霧を破る物が足りない']);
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
