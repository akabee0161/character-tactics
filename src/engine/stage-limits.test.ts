import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import { sortieSlot } from '../screens/shared/layout';
import { SORTIE_DECIDE_BTN, SORTIE_MESSAGE_Y } from '../screens/shared/layout';
import { MAX_MEMBERS } from './limits';
import { BATTLE_TIME_LIMIT } from '../balance/bot';
import { WAVE_WARN_SECONDS } from '../core/constants';

describe('仲間の数（出撃の一覧の枠）', () => {
  it('仲間の定義は出撃の一覧の枠（15）以下', () => {
    expect(testRegistry().units.size).toBeLessThanOrEqual(MAX_MEMBERS);
    expect(MAX_MEMBERS).toBe(15);
  });

  it('15 番目の枠は断りの文の行・「決める」にかからない', () => {
    const last = sortieSlot(MAX_MEMBERS - 1);
    expect(last.y + last.h).toBeLessThanOrEqual(SORTIE_MESSAGE_Y);
    expect(last.y + last.h).toBeLessThanOrEqual(SORTIE_DECIDE_BTN.y);
  });
});

describe('ステージの敵の総数', () => {
  it('どのステージも最初からいる敵（enemies）は 16 体以下', () => {
    const reg = testRegistry();
    for (const s of reg.stages) {
      expect(s.enemies.length, `${s.id} の最初の敵`).toBeLessThanOrEqual(16);
    }
  });

  it('どのステージも 1 つの波の敵は 8 体以下', () => {
    const reg = testRegistry();
    for (const s of reg.stages) {
      s.waves.forEach((w, i) => {
        expect(w.enemies.length, `${s.id} waves[${i}]`).toBeLessThanOrEqual(8);
      });
    }
  });
});

describe('想定レベル（expectedLevel）', () => {
  it('遊ぶ順に下がらない', () => {
    const reg = testRegistry();
    for (let i = 1; i < reg.stages.length; i++) {
      const prev = reg.stages[i - 1]!;
      const cur = reg.stages[i]!;
      expect(cur.expectedLevel, `${cur.id} は ${prev.id} より後なので想定レベルが下がらない`).toBeGreaterThanOrEqual(prev.expectedLevel);
    }
  });
});

describe('加わったときのレベル', () => {
  it('開始時・村・説得で加わる仲間は、そのステージの expectedLevel で加わる', () => {
    const reg = testRegistry();
    let count = 0;
    for (const stage of reg.stages) {
      const recruits = [
        ...stage.joins,
        ...stage.persuasions,
        ...stage.villages.flatMap((v) => (v.effect.type === 'recruit' ? [v.effect.recruit] : [])),
      ];
      for (const r of recruits) {
        expect(r.level, `${stage.id} の ${r.unitId}`).toBe(stage.expectedLevel);
        count++;
      }
    }
    expect(count).toBe(11);
  });
});

describe('敵のレベル（enemyLevel）', () => {
  it('遊ぶ順に下がらない（進むほど敵は強くなる。カードで見えるレベルが逆戻りしない）', () => {
    const reg = testRegistry();
    for (let i = 1; i < reg.stages.length; i++) {
      const prev = reg.stages[i - 1]!;
      const cur = reg.stages[i]!;
      expect(cur.enemyLevel, `${cur.id} は ${prev.id} より後なのでレベルが下がらない`).toBeGreaterThanOrEqual(prev.enemyLevel);
    }
  });
});

describe('勝ちの条件 survive', () => {
  it('seconds は戦闘の時間切れ（BATTLE_TIME_LIMIT）より小さい', () => {
    const reg = testRegistry();
    for (const s of reg.stages) {
      if (s.victory.type !== 'survive') continue;
      expect(s.victory.seconds, `${s.id} の survive`).toBeLessThan(BATTLE_TIME_LIMIT);
    }
  });
});

describe('波の警告', () => {
  it('どの波も、警告（WAVE_WARN_SECONDS）より前には出ない', () => {
    const reg = testRegistry();
    for (const s of reg.stages) {
      s.waves.forEach((w, i) => {
        expect(w.at, `${s.id} waves[${i}].at`).toBeGreaterThanOrEqual(WAVE_WARN_SECONDS);
      });
    }
  });
});

describe('遠距離の敵（弓兵 yumihei・まじない師 majinaishi）', () => {
  /** defId の末尾の -数字（見た目の変種）を除いた種類 */
  const kindOf = (defId: string): string => defId.replace(/-\d+$/, '');
  const kindsIn = (s: ReturnType<typeof testRegistry>['stages'][number]): Set<string> => new Set([
    ...s.enemies.map((e) => kindOf(e.defId)),
    ...s.waves.flatMap((w) => w.enemies.map((e) => kindOf(e.defId))),
  ]);

  it('1 つのステージ（最初の敵＋全部の波）に、弓兵とまじない師の両方は出ない（物理と魔法の混在はよい）', () => {
    const reg = testRegistry();
    for (const s of reg.stages) {
      const kinds = kindsIn(s);
      expect(kinds.has('yumihei') && kinds.has('majinaishi'), `${s.id} に弓兵とまじない師の両方がいる`).toBe(false);
    }
  });

  it('弓兵・まじない師の変種は、種類ごとに power・growth.power がそろっている', () => {
    const reg = testRegistry();
    for (const kind of ['yumihei', 'majinaishi']) {
      const defs = [...reg.enemies.values()].filter((d) => kindOf(d.id) === kind);
      expect(defs.length, `${kind} の定義`).toBeGreaterThan(0);
      for (const d of defs) {
        expect(d.power, `${d.id}.power`).toBe(defs[0]!.power);
        expect(d.growth.power, `${d.id}.growth.power`).toBe(defs[0]!.growth.power);
      }
    }
  });
});
