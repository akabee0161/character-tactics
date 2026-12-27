import { STAT_KEYS } from './base';
import type { StatKey, Vec2 } from './base';
import { readAiDef } from './stage-rules';
import type { AiDef } from './stage-rules';
import { fail, requireArray, requireBoolean, requireEnum, requireNumber, requireObject, requireString, requireVec2 } from './validate';
import type { Ctx } from './validate';

/** 初め／10 をクリア（アイテム不足）／真相の後／20 をクリア。core は engine を読めるので、実体はここに置く */
export const STORY_PHASES = ['start', 'falseEnd', 'truth', 'end'] as const;
export type StoryPhase = (typeof STORY_PHASES)[number];

/** ガルムの呪いを解く 3 つ: ペンダント・書・旗 */
export const GARUM_ITEMS = ['pendant', 'book', 'flag'] as const;
/** ザルバの黒い霧の守りを破る 3 つ: 水・鈴・石 */
export const ZARUBA_ITEMS = ['water', 'bell', 'stone'] as const;
/** セーブや画面に並べる順 */
export const ITEM_IDS = [...GARUM_ITEMS, ...ZARUBA_ITEMS] as const;
export type ItemId = (typeof ITEM_IDS)[number];

/** 村の talk にだけ書ける条件 */
const VILLAGE_ONLY_KEYS: readonly string[] = ['visitor', 'notVisitor', 'visit'];
const ITEM_STATES = ['all', 'short'] as const;
const TALK_WHEN_KEYS = ['phase', 'member', 'notMember', 'notItem', 'garumItems', 'zarubaItems', 'visitor', 'notVisitor', 'visit'] as const;

/** 会話の行を出す条件。書いた条件すべてに合う行だけを出す */
export type TalkWhen = {
  /** どれか */
  phase?: StoryPhase[];
  /** 全員が仲間にいる */
  member?: string[];
  /** この中の誰も仲間にいない */
  notMember?: string[];
  /** この中のどれも持っていない（取り終えた物を「まだある」と言わないために使う） */
  notItem?: ItemId[];
  /** ガルム用のアイテムが 3 つそろっているか */
  garumItems?: (typeof ITEM_STATES)[number];
  /** ザルバ用のアイテムが 3 つそろっているか */
  zarubaItems?: (typeof ITEM_STATES)[number];
  /** 村の talk だけ。訪れたのがこの中の誰か */
  visitor?: string[];
  /** 村の talk だけ。訪れたのがこの中の誰でもない */
  notVisitor?: string[];
  /** 村の talk だけ。true = 戦わずに訪ねたとき、false = 戦いの途中 */
  visit?: boolean;
};

export type IntroLine = {
  /** null なら地の文。ネームプレートと顔の丸を出さない */
  speaker: string | null;
  /** text と lineId は排他。検証で片方だけが埋まることを保証する */
  text: string | null;
  lineId: string | null;
  /** 省略した行は、いつでも出る */
  when?: TalkWhen;
};

/** 仲間が加わるときの定義。talk は加わる会話（intro と同じ行） */
export type RecruitDef = { unitId: string; level: number; talk: IntroLine[] };

/** 説得の相手。普通の敵として置かれ、persuader が 2 マス以内に入ると会話が始まる */
export type PersuasionDef = RecruitDef & { foeId: string; pos: Vec2; ai: AiDef; persuader: string };

export const VILLAGE_EFFECT_TYPES = ['talk', 'heal', 'powerUp', 'xp', 'stat', 'recruit'] as const;

export type VillageEffect =
  | { type: 'talk' }
  | { type: 'heal' }
  | { type: 'powerUp'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'stat'; stat: StatKey; amount: number }
  | { type: 'recruit'; recruit: RecruitDef };

/** 村の talk の話し手にだけ書ける。村を訪れた仲間に話させる（本文の {visitor} は訪れた仲間の名前） */
export const VISITOR_SPEAKER = '$visitor';

/**
 * recruit の村は text が null（会話が text の代わり）。それ以外は必ず text がある。
 * npc は話す村人の ID、talk は村人と訪れた仲間のやりとり（intro と同じ行。どちらも省略できる）
 */
export type VillageDef = {
  id: string; col: number; row: number; text: string | null; npc: string | null; talk: IntroLine[];
  effect: VillageEffect;
};

function readWhen(ctx: Ctx, path: string, v: unknown, allowVisitor: boolean): TalkWhen {
  const out: TalkWhen = {};
  const o = requireObject(ctx, path, v);
  if (!o) return out;
  const keys = Object.keys(o);
  if (keys.length === 0) fail(ctx, path, '条件が 1 つも ない');
  for (const key of keys) {
    if (!(TALK_WHEN_KEYS as readonly string[]).includes(key)) fail(ctx, `${path}.${key}`, `しらない 条件: ${key}`);
    else if (!allowVisitor && VILLAGE_ONLY_KEYS.includes(key)) {
      fail(ctx, `${path}.${key}`, `${key} は 村の talk にだけ かける`);
    }
  }
  const list = <T>(key: string, read: (p: string, item: unknown) => T | null): T[] => {
    const arr = requireArray(ctx, `${path}.${key}`, o[key], { min: 1 }) ?? [];
    return arr.map((item, i) => read(`${path}.${key}[${i}]`, item)).filter((x): x is T => x !== null);
  };
  const id = (p: string, item: unknown): string | null => requireString(ctx, p, item);
  if (o.phase !== undefined) out.phase = list('phase', (p, item) => requireEnum(ctx, p, item, STORY_PHASES));
  if (o.member !== undefined) out.member = list('member', id);
  if (o.notMember !== undefined) out.notMember = list('notMember', id);
  if (o.notItem !== undefined) out.notItem = list('notItem', (p, item) => requireEnum(ctx, p, item, ITEM_IDS));
  for (const key of ['garumItems', 'zarubaItems'] as const) {
    if (o[key] !== undefined) out[key] = requireEnum(ctx, `${path}.${key}`, o[key], ITEM_STATES) ?? 'all';
  }
  if (o.visitor !== undefined) out.visitor = list('visitor', id);
  if (o.notVisitor !== undefined) out.notVisitor = list('notVisitor', id);
  if (o.visit !== undefined) out.visit = requireBoolean(ctx, `${path}.visit`, o.visit) ?? false;
  return out;
}

/**
 * text と lineId は排他にする。片方を優先する暗黙のルールを作ると、
 * 直したつもりが効いていない事故が起きるため、両方書いたらエラーにする。
 */
export function readIntroLine(ctx: Ctx, path: string, v: unknown, allowVisitor = false): IntroLine {
  const o = requireObject(ctx, path, v);
  if (!o) return { speaker: null, text: null, lineId: null };

  const hasText = o.text !== undefined;
  const hasLineId = o.lineId !== undefined;
  if (hasText && hasLineId) fail(ctx, path, 'text と lineId は どちらか いっぽうだけ');
  else if (!hasText && !hasLineId) fail(ctx, path, 'text か lineId の どちらかが ひつよう');

  // speaker は「省略」と「明示的な null」を同じ意味（地の文）として扱う
  const speaker = o.speaker == null ? null : requireString(ctx, `${path}.speaker`, o.speaker);
  if (speaker === VISITOR_SPEAKER && !allowVisitor) {
    fail(ctx, `${path}.speaker`, `${VISITOR_SPEAKER} は 村の talk にだけ かける`);
  }
  return {
    speaker,
    text: hasText ? requireString(ctx, `${path}.text`, o.text) : null,
    lineId: hasLineId ? requireString(ctx, `${path}.lineId`, o.lineId) : null,
    ...(o.when === undefined ? {} : { when: readWhen(ctx, `${path}.when`, o.when, allowVisitor) }),
  };
}

export function readTalk(ctx: Ctx, path: string, v: unknown, allowVisitor = false): IntroLine[] {
  const arr = requireArray(ctx, path, v, { min: 1 }) ?? [];
  return arr.map((item, i) => readIntroLine(ctx, `${path}[${i}]`, item, allowVisitor));
}

export function readRecruit(ctx: Ctx, path: string, o: Record<string, unknown>): RecruitDef {
  return {
    unitId: requireString(ctx, `${path}.unitId`, o.unitId) ?? '',
    level: requireNumber(ctx, `${path}.level`, o.level, { min: 1, int: true }) ?? 1,
    talk: readTalk(ctx, `${path}.talk`, o.talk),
  };
}

export function readJoins(ctx: Ctx, v: unknown): RecruitDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'joins', v) ?? [];
  const out: RecruitDef[] = [];
  arr.forEach((item, i) => {
    const o = requireObject(ctx, `joins[${i}]`, item);
    if (o) out.push(readRecruit(ctx, `joins[${i}]`, o));
  });
  return out;
}

export function readPersuasions(
  ctx: Ctx,
  v: unknown,
  checkWalkable: (path: string, pos: Vec2) => void,
  checkAboveLine: (path: string, pos: Vec2) => void,
): PersuasionDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'persuasions', v) ?? [];
  const out: PersuasionDef[] = [];
  arr.forEach((item, i) => {
    const path = `persuasions[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const pos = requireVec2(ctx, `${path}.pos`, o.pos) ?? { x: 0, y: 0 };
    checkWalkable(`${path}.pos`, pos);
    checkAboveLine(`${path}.pos`, pos);
    const ai = readAiDef(ctx, `${path}.ai`, o.ai);
    if (ai.kind === 'guard') checkWalkable(`${path}.ai.post`, ai.post);
    out.push({
      ...readRecruit(ctx, path, o),
      foeId: requireString(ctx, `${path}.foeId`, o.foeId) ?? '',
      pos,
      ai,
      persuader: requireString(ctx, `${path}.persuader`, o.persuader) ?? '',
    });
  });
  return out;
}

function readVillageEffect(ctx: Ctx, path: string, v: unknown): VillageEffect {
  const o = requireObject(ctx, path, v);
  if (!o) return { type: 'talk' };
  const type = requireEnum(ctx, `${path}.type`, o.type, VILLAGE_EFFECT_TYPES);
  const amount = (): number =>
    requireNumber(ctx, `${path}.amount`, o.amount, { min: 1, int: true }) ?? 1;
  switch (type) {
    case 'heal':
      return { type: 'heal' };
    case 'powerUp':
      return { type: 'powerUp', amount: amount() };
    case 'xp':
      return { type: 'xp', amount: amount() };
    case 'stat':
      return {
        type: 'stat',
        stat: requireEnum(ctx, `${path}.stat`, o.stat, STAT_KEYS) ?? 'maxHp',
        amount: amount(),
      };
    case 'recruit':
      return { type: 'recruit', recruit: readRecruit(ctx, path, o) };
    default:
      // 'talk' と、未知の type（エラーは積まれている）
      return { type: 'talk' };
  }
}

export function readVillages(
  ctx: Ctx,
  v: unknown,
  isBlockedCell: (col: number, row: number) => boolean | null,
): VillageDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'villages', v) ?? [];
  const out: VillageDef[] = [];
  const ids = new Set<string>();
  const cells = new Set<string>();
  arr.forEach((item, i) => {
    const path = `villages[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const id = requireString(ctx, `${path}.id`, o.id) ?? '';
    if (id !== '') {
      if (ids.has(id)) fail(ctx, `${path}.id`, `id が じゅうふくしている: ${id}`);
      ids.add(id);
    }
    const colRaw = requireNumber(ctx, `${path}.col`, o.col, { min: 0, int: true });
    const rowRaw = requireNumber(ctx, `${path}.row`, o.row, { min: 0, int: true });
    const col = colRaw ?? 0;
    const row = rowRaw ?? 0;
    // col / row が不正なときは、すでにその報告が出ているので、マスについての報告を重ねない
    if (colRaw !== null && rowRaw !== null) {
      const blocked = isBlockedCell(col, row);
      if (blocked === null) fail(ctx, path, 'マップの そとに おけない');
      else if (!blocked) fail(ctx, path, '村は とおれない マスに おく');
      const key = `${col},${row}`;
      if (cells.has(key)) fail(ctx, path, `おなじ マスに 村が ふたつ ある: ${key}`);
      cells.add(key);
    }
    const effect = readVillageEffect(ctx, `${path}.effect`, o.effect);
    let text: string | null = null;
    if (effect.type === 'recruit') {
      if (o.text !== undefined) fail(ctx, `${path}.text`, 'recruit の村には text を かかない（talk を つかう）');
    } else {
      text = requireString(ctx, `${path}.text`, o.text);
    }
    const npc = o.npc === undefined || o.npc === null ? null : requireString(ctx, `${path}.npc`, o.npc);
    const talk = o.talk === undefined ? [] : readTalk(ctx, `${path}.talk`, o.talk, true);
    out.push({ id, col, row, text, npc, talk, effect });
  });
  return out;
}
