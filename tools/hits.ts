// 敵 1 体を倒すのに要る通常の攻撃の回数を、ステージの敵ごとに出す。使い方: npm run hits -- <stageId>
import { loadRegistry } from '../src/engine/loader';
import { SKILL_EFFECT_IDS } from '../src/core/skills';
import { hitsToKill } from '../src/core/balance-hits';
import { expectedSave } from '../src/core/balance-party';
import { createBattleState, makeEnemyUnit } from '../src/core/state';

const r = loadRegistry(SKILL_EFFECT_IDS);
if (!r.ok) {
  console.error('assets の よみこみに しっぱい:\n' + r.errors.map((e) => `  ${e.file} ${e.path}: ${e.reason}`).join('\n'));
  process.exit(2);
}
const reg = r.value;
const argv = process.argv.slice(2).filter((a) => a !== '--');
const stageId = argv[0];
const levelArg = argv[1] === undefined ? null : /^[1-9][0-9]*$/.test(argv[1]) ? Number(argv[1]) : NaN;
if (argv.length > 2 || (levelArg !== null && Number.isNaN(levelArg))) {
  console.error('使い方: npm run hits -- <stageId> [enemyLevel]（レベルは 1 以上の整数。引数は 2 つまで。決める前に試す）');
  process.exit(2);
}
const stage = reg.stages.find((s) => s.id === stageId);
if (stage === undefined) {
  console.error(`使い方: npm run hits -- <stageId> [enemyLevel]（${reg.stages.map((s) => s.id).join('・')}）`);
  process.exit(2);
}

const party = expectedSave(reg, stage, stage.expectedLevel, 1);
const state = createBattleState(reg, stage, party, 1);
const attackers = state.units.filter((u) => u.side === 'player' && (u.attack === 'melee' || u.attack === 'bow'));
const defIds = [...new Set([...stage.enemies.map((e) => e.defId), ...stage.waves.flatMap((w) => w.enemies.map((e) => e.defId))])];
const level = levelArg ?? stage.enemyLevel;
console.log(`${stage.id} enemyLevel=${level} 想定Lv=${stage.expectedLevel}（想定レベルの仲間 ${attackers.length} 人の通常の攻撃で倒す回数）`);
for (const defId of defIds) {
  const victim = makeEnemyUnit(reg, 'x', defId, { x: 0, y: 0 }, { kind: 'aggressive' }, level);
  const range = (kind: string): string => {
    const hits = attackers.filter((a) => a.attack === kind).map((a) => hitsToKill(a, victim));
    return hits.length === 0 ? '-' : `${Math.min(...hits)}〜${Math.max(...hits)}`;
  };
  console.log(`${defId.padEnd(18)} HP ${String(victim.hp).padStart(3)} 守備 ${String(victim.guard).padStart(2)}  近接 ${range('melee')} 回  弓 ${range('bow')} 回`);
}
