import { describe, expect, it } from 'vitest';
import { GARUM_ITEMS, ZARUBA_ITEMS, hasAllGarumItems, hasAllZarubaItems, matchesWhen, zarubaItemCount } from './story';
import type { TalkContext } from './story';

describe('hasAllGarumItems', () => {
  it('ガルム用の 3 つがそろったときだけ true', () => {
    expect(hasAllGarumItems(['pendant', 'book'])).toBe(false);
    expect(hasAllGarumItems(['pendant', 'book', 'water'])).toBe(false);
    expect(hasAllGarumItems(['flag', 'book', 'pendant'])).toBe(true);
  });
});

describe('ザルバ用のアイテム', () => {
  it('数えるのはザルバ用だけ', () => {
    expect(zarubaItemCount([...GARUM_ITEMS, 'bell'])).toBe(1);
    expect(hasAllZarubaItems([...GARUM_ITEMS, 'water', 'bell'])).toBe(false);
    expect(hasAllZarubaItems(['stone', 'water', 'bell'])).toBe(true);
  });
});

describe('matchesWhen', () => {
  const ctx: TalkContext = { phase: 'start', members: new Set(['roran']), items: new Set() };

  it('条件なしは出る。書いた条件は全部に合うときだけ出る', () => {
    expect(matchesWhen(undefined, ctx, null)).toBe(true);
    expect(matchesWhen({ phase: ['truth', 'end'] }, ctx, null)).toBe(false);
    expect(matchesWhen({ member: ['roran', 'ally06'] }, ctx, null)).toBe(false);
    expect(matchesWhen({ garumItems: 'short' }, ctx, null)).toBe(true);
    expect(matchesWhen({ garumItems: 'all' }, { ...ctx, items: new Set(GARUM_ITEMS) }, null)).toBe(true);
    expect(matchesWhen({ zarubaItems: 'short' }, ctx, null)).toBe(true);
    expect(matchesWhen({ zarubaItems: 'all' }, ctx, null)).toBe(false);
    expect(matchesWhen({ zarubaItems: 'all' }, { ...ctx, items: new Set(ZARUBA_ITEMS) }, null)).toBe(true);
    expect(matchesWhen({ visitor: ['gau'] }, ctx, 'gau')).toBe(true);
    expect(matchesWhen({ notVisitor: ['gau'] }, ctx, 'gau')).toBe(false);
    expect(matchesWhen({ phase: ['start'], member: ['ally06'] }, ctx, null)).toBe(false);
  });

  it('notItem は、その中のどれかを持っていたら出さない', () => {
    const has = { ...ctx, items: new Set(['pendant'] as const) };
    expect(matchesWhen({ notItem: ['pendant'] }, { ...ctx, items: new Set() }, null)).toBe(true);
    expect(matchesWhen({ notItem: ['book'] }, has, null)).toBe(true);
    expect(matchesWhen({ notItem: ['book', 'pendant'] }, has, null)).toBe(false);
  });

  it('notMember・visit は、書いた条件どおりに行を出し分ける', () => {
    expect(matchesWhen({ notMember: ['ally06', 'ally07'] }, ctx, null)).toBe(true);
    expect(matchesWhen({ notMember: ['ally06', 'roran'] }, ctx, null)).toBe(false);
    // visit を省略した呼び出しは、戦いの途中と同じ
    expect(matchesWhen({ visit: true }, ctx, 'gau')).toBe(false);
    expect(matchesWhen({ visit: false }, ctx, 'gau')).toBe(true);
    expect(matchesWhen({ visit: true }, ctx, 'gau', true)).toBe(true);
    expect(matchesWhen({ visit: false }, ctx, 'gau', true)).toBe(false);
  });
});
