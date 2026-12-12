import { MAX_SEED } from './balance-measure';

/** tools/balance.ts の引数の解釈（純関数。process には触れない） */

export type BalanceArgs = {
  /** 測るステージの ID（既定は全ステージ） */
  stages: string[];
  /** シードの数（既定 40） */
  seeds: number;
  /** 最初のシード（既定 1）。束に分けて流すときに使う。測るのは seedFrom 〜 seedFrom + seeds − 1 */
  seedFrom: number;
  /** ステージごとの測定を流さない（通しだけの束に使う） */
  noStages: boolean;
  /** 通しも流す */
  through: boolean;
  /** 生の結果を書く JSON のパス */
  json: string | null;
  /** 帯の外が 1 つでもあれば終了コード 1 */
  check: boolean;
};

export const BALANCE_USAGE =
  '使い方: npm run balance -- [--stages <id,id,...>] [--seeds <N>] [--seed-from <N>] [--no-stages] [--through] [--json <path>] [--check]';

const isPositiveInt = (s: string): boolean => /^[1-9][0-9]*$/.test(s) && Number.isSafeInteger(Number(s));

export function parseBalanceArgs(
  argv: string[], stageIds: string[],
): { ok: true; value: BalanceArgs } | { ok: false; error: string } {
  const value: BalanceArgs = {
    stages: [...stageIds], seeds: 40, seedFrom: 1, noStages: false, through: false, json: null, check: false,
  };
  const args = argv.filter((a, i) => !(a === '--' && i === 0));
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const next = (): string | null => (i + 1 < args.length ? args[++i]! : null);
    switch (a) {
      case '--check': value.check = true; break;
      case '--through': value.through = true; break;
      case '--no-stages': value.noStages = true; break;
      case '--stages': {
        const v = next();
        const ids = v === null ? [] : v.split(',');
        if (v === null || ids.some((id) => id === '')) return { ok: false, error: '--stages にはステージ ID を , で区切って渡してください' };
        const unknown = ids.filter((id) => !stageIds.includes(id));
        if (unknown.length > 0) return { ok: false, error: `知らないステージ ID: ${unknown.join(', ')}（あるのは ${stageIds.join(', ')}）` };
        value.stages = ids;
        break;
      }
      case '--seeds': {
        const v = next();
        if (v === null || !isPositiveInt(v)) return { ok: false, error: `--seeds には 1 以上の整数を渡してください: ${v ?? '（なし）'}` };
        value.seeds = Number(v);
        break;
      }
      case '--seed-from': {
        const v = next();
        if (v === null || !isPositiveInt(v)) return { ok: false, error: `--seed-from には 1 以上の整数を渡してください: ${v ?? '（なし）'}` };
        value.seedFrom = Number(v);
        break;
      }
      case '--json': {
        const v = next();
        if (v === null || v === '' || v.startsWith('--')) return { ok: false, error: '--json には書き出すファイルのパスを渡してください' };
        value.json = v;
        break;
      }
      default:
        // これまでどおり、数だけの引数はシード数
        if (isPositiveInt(a)) { value.seeds = Number(a); break; }
        return { ok: false, error: `引数が不正です: ${a}` };
    }
  }
  const lastSeed = value.seedFrom + value.seeds - 1;
  if (lastSeed > MAX_SEED) {
    return { ok: false, error: `シードは ${MAX_SEED} までです（最後のシードが ${lastSeed} になります）` };
  }
  if (value.noStages && !value.through) {
    return { ok: false, error: '--no-stages だけでは何も測りません。--through を付けてください' };
  }
  return { ok: true, value };
}
