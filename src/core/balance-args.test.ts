import { describe, expect, it } from 'vitest';
import { parseBalanceArgs } from './balance-args';
import { MAX_SEED } from './balance-measure';

const IDS = ['stage1', 'stage2', 'stage3', 'stage7'];

describe('parseBalanceArgs', () => {
  it('既定は全ステージ・40 シード（1〜40）・通しなし', () => {
    expect(parseBalanceArgs([], IDS)).toEqual({
      ok: true,
      value: { stages: IDS, seeds: 40, seedFrom: 1, noStages: false, through: false, json: null, check: false },
    });
  });

  it('先頭の -- は読み飛ばす', () => {
    const r = parseBalanceArgs(['--', '--seeds', '3'], IDS);
    expect(r.ok && r.value.seeds).toBe(3);
  });

  it('--stages stage3,stage7 --seeds 20 --seed-from 21 --through --json out.json --check', () => {
    const r = parseBalanceArgs(
      ['--stages', 'stage3,stage7', '--seeds', '20', '--seed-from', '21', '--through', '--json', 'out.json', '--check'], IDS,
    );
    expect(r).toEqual({
      ok: true,
      value: { stages: ['stage3', 'stage7'], seeds: 20, seedFrom: 21, noStages: false, through: true, json: 'out.json', check: true },
    });
  });

  it('--no-stages は通しだけの束に使う', () => {
    const r = parseBalanceArgs(['--no-stages', '--through'], IDS);
    expect(r.ok && r.value.noStages).toBe(true);
  });

  it('数だけの引数は、これまでどおりシード数', () => {
    const r = parseBalanceArgs(['2'], IDS);
    expect(r.ok && r.value.seeds).toBe(2);
  });

  it('最後のシードが MAX_SEED を超えるとエラー（seed*1000+k が 32 ビットに収まらなくなる）', () => {
    expect(parseBalanceArgs(['--seed-from', String(MAX_SEED), '--seeds', '1'], IDS).ok).toBe(true);
    expect(parseBalanceArgs(['--seed-from', String(MAX_SEED), '--seeds', '2'], IDS).ok).toBe(false);
    expect(parseBalanceArgs(['--seed-from', String(MAX_SEED + 1)], IDS).ok).toBe(false);
  });

  it('知らないステージ ID・0 や小数のシード数・知らないフラグ・値の無いフラグはエラー', () => {
    const bad = [
      ['--stages', 'stage99'], ['--stages', ''], ['--seeds', '0'], ['--seeds', '1.5'], ['--seeds', 'x'], ['--seeds'],
      ['--seed-from', '0'], ['--json'], ['--bogus'], ['abc'],
    ];
    for (const argv of bad) {
      const r = parseBalanceArgs(argv, IDS);
      expect(r.ok, argv.join(' ')).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    }
  });

  it('ステージの測定も通しも流さない指定はエラー', () => {
    expect(parseBalanceArgs(['--no-stages'], IDS).ok).toBe(false);
  });
});
