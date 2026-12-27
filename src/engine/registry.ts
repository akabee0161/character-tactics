import { fillNames } from './names';
import { validateBondsFile, validateGrowthFile, validateLinesFile, validateSkillsFile } from './schema/data-files';
import type { BondDef, GrowthDef, SkillDef } from './schema/data-files';
import type { Sprites } from './schema/sprites';
import { validateStageDef } from './schema/stage';
import type { StageDef } from './schema/stage';
import { VISITOR_SPEAKER } from './schema/stage-events';
import type { IntroLine, RecruitDef } from './schema/stage-events';
import { validateEnemyDef, validateNpcDef, validateUnitDef } from './schema/units';
import type { BlipKind, EnemyDef, NpcDef, UnitDef } from './schema/units';
import type { Validated, ValidationError } from './schema/validate';
import { terrainImages } from './schema/terrain';

export type Registry = {
  units: Map<string, UnitDef>;
  enemies: Map<string, EnemyDef>;
  /** 村人（会話の話し手だけ。戦場には出ない） */
  npcs: Map<string, NpcDef>;
  /** 村人の定義を読んだファイルのパス（エラーの出どころ。ファイル名と id が違っても正しく指す） */
  npcFiles: Map<string, string>;
  /** 順序を持つのでこれだけ配列。order の昇順 */
  stages: StageDef[];
  skills: Map<string, SkillDef>;
  bonds: BondDef[];
  lines: Map<string, string>;
  growth: GrowthDef;
};

/**
 * growth.json が無い・壊れているときの仮値。errors が積まれた時点でゲームは
 * 起動しないので実際には使われない（schema/validate.ts のヘルパと同じ流儀）
 */
const FALLBACK_GROWTH: GrowthDef = {
  maxLevel: 1, xpPerLevel: 1, enemyLevelXp: 0,
  hitXp: 0, damagedXp: 0, healXp: 0, assistRatio: 0, clearXp: 0, hpScale: 1,
};

/** 'assets/units/<id>.json' → '<id>' */
function baseName(path: string): string {
  const last = path.split('/').pop() ?? '';
  return last.replace(/\.json$/, '');
}

function inDir(path: string, dir: string): boolean {
  return path.includes(`/${dir}/`);
}

export function buildRegistry(
  files: Record<string, unknown>,
  knownSkillIds: readonly string[],
  imageNames: readonly string[] = [],
): Validated<Registry> {
  const errors: ValidationError[] = [];
  const reg: Registry = {
    units: new Map(), enemies: new Map(), npcs: new Map(), npcFiles: new Map(), stages: [],
    skills: new Map(), bonds: [], lines: new Map(),
    growth: FALLBACK_GROWTH,
  };
  let sawGrowth = false;

  const take = <T>(result: Validated<T>, use: (value: T) => void): void => {
    if (result.ok) use(result.value);
    else errors.push(...result.errors);
  };

  // 1) ファイルごとの形を見る
  for (const path of Object.keys(files).sort()) {
    const raw = files[path];
    if (inDir(path, 'units')) {
      take(validateUnitDef(path, raw), (d) => {
        if (reg.units.has(d.id)) {
          errors.push({ file: path, path: 'id', reason: `id が じゅうふくしている: ${d.id}` });
        } else {
          reg.units.set(d.id, d);
        }
      });
    } else if (inDir(path, 'enemies')) {
      take(validateEnemyDef(path, raw), (d) => {
        if (reg.enemies.has(d.id)) {
          errors.push({ file: path, path: 'id', reason: `id が じゅうふくしている: ${d.id}` });
        } else {
          reg.enemies.set(d.id, d);
        }
      });
    } else if (inDir(path, 'npcs')) {
      take(validateNpcDef(path, raw), (d) => {
        if (d.id === VISITOR_SPEAKER) {
          // 村の talk では訪れた仲間を指す予約の話し手なので、村人の id にはできない
          errors.push({ file: path, path: 'id', reason: `${VISITOR_SPEAKER} は よやくされた なまえ` });
        } else if (reg.npcs.has(d.id)) {
          errors.push({ file: path, path: 'id', reason: `id が じゅうふくしている: ${d.id}` });
        } else {
          reg.npcs.set(d.id, d);
          reg.npcFiles.set(d.id, path);
        }
      });
    } else if (inDir(path, 'stages')) {
      take(validateStageDef(path, raw), (d) => {
        if (d.id !== baseName(path)) {
          errors.push({ file: path, path: 'id', reason: `ファイルめいと id が ちがう: ${d.id}` });
        }
        reg.stages.push(d);
      });
    } else if (inDir(path, 'lines')) {
      take(validateLinesFile(path, raw), (d) => {
        for (const [k, v] of Object.entries(d)) {
          if (reg.lines.has(k)) {
            errors.push({ file: path, path: k, reason: `lines の id が じゅうふくしている: ${k}` });
          } else {
            reg.lines.set(k, v);
          }
        }
      });
    } else if (baseName(path) === 'skills') {
      take(validateSkillsFile(path, raw), (d) => {
        for (const s of d) reg.skills.set(s.id, s);
      });
    } else if (baseName(path) === 'bonds') {
      take(validateBondsFile(path, raw), (d) => reg.bonds.push(...d));
    } else if (baseName(path) === 'growth') {
      sawGrowth = true;
      take(validateGrowthFile(path, raw), (d) => { reg.growth = d; });
    } else {
      errors.push({ file: path, path: '', reason: 'どの しゅるいの アセットか わからない' });
    }
  }

  if (!sawGrowth) {
    errors.push({ file: 'assets/growth.json', path: '', reason: 'growth.json が ない' });
  }

  // ステージの並び順は order で決める。ファイルパスの辞書順に依存すると
  // stage9 が stage1 と stage2 の間に入る
  reg.stages.sort((a, b) => a.order - b.order);
  const seenOrder = new Map<number, string>();
  for (const s of reg.stages) {
    const dup = seenOrder.get(s.order);
    if (dup !== undefined) {
      errors.push({
        file: `assets/stages/${s.id}.json`, path: 'order',
        reason: `order が じゅうふくしている: ${s.order}（${dup} と おなじ）`,
      });
    } else {
      seenOrder.set(s.order, s.id);
    }
  }

  // 形が崩れているうちに相互参照を見ても、正しくない指摘が大量に出るだけなので打ち切る
  if (errors.length > 0) return { ok: false, errors };
  if (reg.stages.length === 0) {
    return { ok: false, errors: [{ file: 'assets/stages/', path: '', reason: 'ステージが 1つも ない' }] };
  }

  // 2) 相互参照を見る
  const known = new Set(knownSkillIds);
  for (const id of reg.skills.keys()) {
    if (!known.has(id)) {
      errors.push({ file: 'assets/skills.json', path: id, reason: `こうかの じっそうが ない: ${id}` });
    }
  }

  const checkSkillId = (file: string, path: string, skillId: string | null): void => {
    if (skillId !== null && !reg.skills.has(skillId)) {
      errors.push({ file, path, reason: `skills.json に ない id: ${skillId}` });
    }
  };
  for (const [id, def] of reg.units) checkSkillId(`assets/units/${id}.json`, 'skillId', def.skillId);
  for (const [id, def] of reg.enemies) checkSkillId(`assets/enemies/${id}.json`, 'skillId', def.skillId);

  const images = new Set(imageNames);
  const checkSprites = (file: string, sprites: Sprites): void => {
    for (const key of ['role', 'face', 'faceSmall'] as const) {
      const name = sprites[key];
      if (name !== null && !images.has(name)) {
        errors.push({ file, path: `sprites.${key}`, reason: `assets/images/ に ない ファイル: ${name}` });
      }
    }
    // シートの実寸（frame と行数の整合）は起動時には見られない。images.ts は
    // 読み込みを待たない方針なので、この時点では幅も高さも分からない。
    // 実寸は src/engine/sheet-size.test.ts が見る
    const sheet = sprites.map?.sheet;
    if (sheet !== undefined && !images.has(sheet)) {
      errors.push({ file, path: 'sprites.map.sheet', reason: `assets/images/ に ない ファイル: ${sheet}` });
    }
  };
  // 技の説明に出すクラスの絵（role:bow → role-bow.png）。無いと、カードのその記号だけが空白になる
  for (const [id, def] of reg.skills) {
    def.chips.forEach((chip, i) => {
      if (!chip.icon.startsWith('role:')) return;
      const name = `role-${chip.icon.slice('role:'.length)}.png`;
      if (!images.has(name)) {
        errors.push({ file: 'assets/skills.json', path: `${id}.chips[${i}].icon`, reason: `assets/images/ に ない ファイル: ${name}` });
      }
    });
  }
  const npcFile = (id: string): string => reg.npcFiles.get(id) ?? `assets/npcs/${id}.json`;
  for (const [id, def] of reg.npcs) {
    if (reg.units.has(id) || reg.enemies.has(id)) {
      errors.push({ file: npcFile(id), path: 'id', reason: `仲間・敵の id と かさなっている: ${id}` });
    }
    for (const key of ['face', 'faceSmall'] as const) {
      const name = def.sprites[key];
      if (name !== null && !images.has(name)) {
        errors.push({ file: npcFile(id), path: `sprites.${key}`, reason: `assets/images/ に ない ファイル: ${name}` });
      }
    }
  }
  for (const [id, def] of reg.units) checkSprites(`assets/units/${id}.json`, def.sprites);
  for (const [id, def] of reg.enemies) checkSprites(`assets/enemies/${id}.json`, def.sprites);

  // 全ステージの roster の和集合と、加わる仲間（1 人が加わるのは全ステージを通して 1 か所だけ）
  const rosterAll = new Set<string>();
  for (const stage of reg.stages) for (const id of stage.roster) rosterAll.add(id);
  const recruitedAt = new Map<string, string>();
  /** 1 つのアイテムがあるのは、全ステージを通して 1 か所だけ */
  const itemsSeen = new Set<string>();

  for (const stage of reg.stages) {
    const file = `assets/stages/${stage.id}.json`;
    const roster = new Set(stage.roster);
    for (const [key, entry] of Object.entries(stage.legend ?? {})) {
      const wanted = entry.terrain === null ? [] : terrainImages(entry.terrain);
      for (const image of wanted.filter((n) => !images.has(n))) {
        errors.push({ file, path: `legend.${key}.terrain`, reason: `assets/images/ に ない ファイル: ${image}` });
      }
    }
    if (sawGrowth && stage.expectedLevel > reg.growth.maxLevel) {
      errors.push({
        file, path: 'expectedLevel',
        reason: `expectedLevel が growth.json の maxLevel（${reg.growth.maxLevel}）を こえている: ${stage.expectedLevel}`,
      });
    }
    const joinIds = new Set([
      ...stage.joins.map((j) => j.unitId),
      ...stage.persuasions.map((p) => p.unitId),
      ...stage.villages.flatMap((v) => (v.effect.type === 'recruit' ? [v.effect.recruit.unitId] : [])),
    ]);
    stage.barred.forEach((defId, i) => {
      if (!reg.units.has(defId)) {
        errors.push({ file, path: `barred[${i}]`, reason: `units に ない id: ${defId}` });
      } else if (roster.has(defId) || joinIds.has(defId)) {
        errors.push({ file, path: `barred[${i}]`, reason: `出撃する 仲間は barred に かけない: ${defId}` });
      }
    });
    stage.roster.forEach((defId, i) => {
      if (!reg.units.has(defId)) {
        errors.push({ file, path: `roster[${i}]`, reason: `units に ない id: ${defId}` });
      }
    });
    stage.enemies.forEach((e, i) => {
      if (!reg.enemies.has(e.defId)) {
        errors.push({ file, path: `enemies[${i}].defId`, reason: `enemies に ない id: ${e.defId}` });
      }
    });
    stage.waves.forEach((w, i) => {
      w.enemies.forEach((e, j) => {
        if (!reg.enemies.has(e.defId)) {
          errors.push({ file, path: `waves[${i}].enemies[${j}].defId`, reason: `enemies に ない id: ${e.defId}` });
        }
      });
    });
    if (stage.victory.type === 'reach' && stage.victory.by !== 'any' && !roster.has(stage.victory.by)) {
      errors.push({ file, path: 'victory.by', reason: `roster に ない id: ${stage.victory.by}` });
    }
    stage.defeat.forEach((cond, i) => {
      if (cond.type !== 'unitLost') return;
      cond.defIds.forEach((defId, j) => {
        if (!roster.has(defId)) {
          errors.push({ file, path: `defeat[${i}].defIds[${j}]`, reason: `roster に ない id: ${defId}` });
        }
      });
    });
    const checkLines = (kind: string, lines: IntroLine[] | undefined, allowVisitor = false): void => {
      lines?.forEach((line, i) => {
        if (allowVisitor && line.speaker === VISITOR_SPEAKER) {
          // 訪れた仲間は遊ぶたびに違うので、話し手の ID は引かない
        } else if (line.speaker !== null && lookupSpeaker(reg, line.speaker) === null) {
          errors.push({ file, path: `${kind}[${i}].speaker`, reason: `しらない はなして: ${line.speaker}` });
        }
        for (const key of ['member', 'notMember', 'visitor', 'notVisitor'] as const) {
          for (const id of line.when?.[key] ?? []) {
            if (!reg.units.has(id)) errors.push({ file, path: `${kind}[${i}].when.${key}`, reason: `units に ない id: ${id}` });
          }
        }
        if (line.lineId !== null && !reg.lines.has(line.lineId)) {
          errors.push({ file, path: `${kind}[${i}].lineId`, reason: `lines に ない id: ${line.lineId}` });
        }
      });
    };
    checkLines('intro', stage.intro);
    checkLines('outro', stage.outro);
    checkLines('returnTalk', stage.returnTalk);

    const checkRecruit = (path: string, r: RecruitDef): void => {
      if (!reg.units.has(r.unitId)) {
        errors.push({ file, path: `${path}.unitId`, reason: `units に ない id: ${r.unitId}` });
      } else if (rosterAll.has(r.unitId)) {
        errors.push({ file, path: `${path}.unitId`, reason: `roster に いる なかまは くわえられない: ${r.unitId}` });
      }
      const at = recruitedAt.get(r.unitId);
      if (at !== undefined) {
        errors.push({
          file, path: `${path}.unitId`,
          reason: `なかまに くわわるのは 1 か所だけ: ${r.unitId}（${at} でも くわわる）`,
        });
      } else {
        recruitedAt.set(r.unitId, `${stage.id} ${path}`);
      }
      checkLines(`${path}.talk`, r.talk);
    };
    stage.joins.forEach((j, i) => checkRecruit(`joins[${i}]`, j));
    stage.persuasions.forEach((p, i) => {
      checkRecruit(`persuasions[${i}]`, p);
      if (!reg.enemies.has(p.foeId)) {
        errors.push({ file, path: `persuasions[${i}].foeId`, reason: `enemies に ない id: ${p.foeId}` });
      }
      if (!reg.units.has(p.persuader)) {
        errors.push({ file, path: `persuasions[${i}].persuader`, reason: `units に ない id: ${p.persuader}` });
      }
    });
    stage.villages.forEach((v, i) => {
      if (v.effect.type === 'recruit') checkRecruit(`villages[${i}].effect`, v.effect.recruit);
      if (v.npc !== null && !reg.npcs.has(v.npc)) {
        errors.push({ file, path: `villages[${i}].npc`, reason: `npcs に ない id: ${v.npc}` });
      }
      checkLines(`villages[${i}].talk`, v.talk, true);
    });
    stage.items.forEach((item, i) => {
      if (itemsSeen.has(item.id)) errors.push({ file, path: `items[${i}].id`, reason: `おなじ アイテムが 2 か所に ある: ${item.id}` });
      itemsSeen.add(item.id);
      checkLines(`items[${i}].talk`, item.talk);
      checkLines(`items[${i}].hint`, item.hint);
    });
  }

  reg.bonds.forEach((b, i) => {
    if (!reg.units.has(b.a)) {
      errors.push({ file: 'assets/bonds.json', path: `[${i}].a`, reason: `units に ない id: ${b.a}` });
    }
    if (!reg.units.has(b.b)) {
      errors.push({ file: 'assets/bonds.json', path: `[${i}].b`, reason: `units に ない id: ${b.b}` });
    }
  });

  if (errors.length > 0) return { ok: false, errors };

  // 3) 本文の {id} を名前にする（他の置き換えに左右されないよう、元の名前を引く）
  const originalEnemyNames = new Map([...reg.enemies].map(([id, d]) => [id, d.name]));
  const nameOf = (id: string): string | null =>
    reg.units.get(id)?.name ?? originalEnemyNames.get(id) ?? null;
  const fill = (file: string, path: string, text: string, keep: readonly string[] = []): string => {
    const r = fillNames(text, nameOf, keep);
    for (const id of r.unknown) errors.push({ file, path, reason: `しらない なまえの id: ${id}` });
    return r.text;
  };

  // 以降の書き換えは buildRegistry が読み込みで作った新しいオブジェクト（入力の files とは共有しない）なので安全
  for (const [k, v] of reg.lines) reg.lines.set(k, fill('assets/lines', k, v));
  for (const stage of reg.stages) {
    const file = `assets/stages/${stage.id}.json`;
    const fillLines = (kind: string, lines: IntroLine[] | undefined): void => {
      lines?.forEach((line, i) => {
        if (line.text !== null) line.text = fill(file, `${kind}[${i}].text`, line.text);
      });
    };
    fillLines('intro', stage.intro);
    fillLines('outro', stage.outro);
    fillLines('returnTalk', stage.returnTalk);
    stage.joins.forEach((j, i) => fillLines(`joins[${i}].talk`, j.talk));
    stage.persuasions.forEach((p, i) => fillLines(`persuasions[${i}].talk`, p.talk));
    stage.items.forEach((item, i) => {
      fillLines(`items[${i}].talk`, item.talk);
      fillLines(`items[${i}].hint`, item.hint);
    });
    stage.villages.forEach((v, i) => {
      // 村の talk と text の {visitor} は、訪れた仲間が決まる実行時に置き換える
      const keep = ['visitor'];
      if (v.text !== null) v.text = fill(file, `villages[${i}].text`, v.text, keep);
      v.talk.forEach((line, j) => {
        if (line.text !== null) line.text = fill(file, `villages[${i}].talk[${j}].text`, line.text, keep);
      });
      if (v.effect.type === 'recruit') fillLines(`villages[${i}].effect.talk`, v.effect.recruit.talk);
    });
  }
  for (const [id, def] of reg.enemies) {
    def.name = fill(`assets/enemies/${id}.json`, 'name', def.name);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: reg };
}

/** 味方・敵のどちらでも名前と色を引けるようにする。各種描画とセリフ欄が使う */
export function lookupDef(reg: Registry, defId: string): UnitDef | EnemyDef | null {
  return reg.units.get(defId) ?? reg.enemies.get(defId) ?? null;
}

/** 会話の話し手の名前と絵。仲間 → 敵 → 村人の順に引く。村人は絵の形（SpriteDef）にそろえて返す */
export type Speaker = { name: string; color: string; role: string; sprites: Sprites; blip?: BlipKind };

export function lookupSpeaker(reg: Registry, id: string): Speaker | null {
  const def = lookupDef(reg, id);
  if (def !== null) return def;
  const npc = reg.npcs.get(id);
  if (npc === undefined) return null;
  const { face, faceSmall } = npc.sprites;
  return {
    name: npc.name, color: npc.color, role: '', sprites: { role: null, face, faceSmall, map: null },
    ...(npc.blip ? { blip: npc.blip } : {}),
  };
}

export function skillParam(
  reg: Registry,
  skillId: string,
  key: string,
  fallback: number,
): number {
  return reg.skills.get(skillId)?.params[key] ?? fallback;
}
