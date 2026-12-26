import { lookupDef } from '../engine/registry';
import type { Registry } from '../engine/registry';
import { VISITOR_SPEAKER } from '../engine/schema/stage-events';
import type { IntroLine, ItemId, RecruitDef, VillageDef } from '../engine/schema/stage-events';
import { GARUM_ITEMS, LAST_STAGE, TRUTH_STAGE, ZARUBA_ITEMS, hasAllGarumItems, hasAllZarubaItems, matchesWhen } from './story';
import type { TalkContext } from './story';
import type { Speaker, SimEvent, StageDef } from './types';

export type DialogueRequest = { uid: string; speaker: Speaker; lineId: string; text: string };

/** 小さいほど先に表示する */
const PRIORITY = ['mist', 'village', 'rival', 'first', 'skill', 'levelup', 'pinch', 'win'] as const;

function ally(id: string): Speaker {
  return { side: 'ally', id };
}

function make(reg: Registry, uid: string, speaker: Speaker, lineId: string): DialogueRequest | null {
  const text = reg.lines.get(lineId);
  if (text === undefined) return null;
  return { uid, speaker, lineId, text };
}

export function pickDialogue(reg: Registry, events: SimEvent[]): DialogueRequest[] {
  const found: { order: number; req: DialogueRequest }[] = [];

  const push = (kind: (typeof PRIORITY)[number], req: DialogueRequest | null) => {
    if (req) found.push({ order: PRIORITY.indexOf(kind), req });
  };

  for (const ev of events) {
    switch (ev.type) {
      case 'engage': {
        if (!ev.firstMeeting) break;
        // rival があればそちらを優先し、なければ first に落ちる。
        // 特定の敵やキャラを名指しする分岐はここに書かない
        const rival = make(reg, ev.uid, ally(ev.defId), `rival:${ev.defId}:${ev.targetDefId}`);
        if (rival) push('rival', rival);
        else push('first', make(reg, ev.uid, ally(ev.defId), `first:${ev.defId}:${ev.targetDefId}`));
        break;
      }
      case 'mistBlocked':
        push('mist', make(reg, ev.uid, ally(ev.defId), `mist:${ev.defId}`));
        break;
      case 'skill':
        push('skill', make(reg, ev.uid, ally(ev.defId), `skill:${ev.defId}`));
        break;
      case 'levelUp':
        push('levelup', make(reg, ev.uid, { side: 'ally', id: ev.defId }, `levelup:${ev.defId}`));
        break;
      case 'pinch':
        push('pinch', make(reg, ev.uid, ally(ev.defId), `pinch:${ev.defId}`));
        break;
      case 'unitFled':
        // 喋るのは撃退した側なので byUid を使う
        if (ev.byDefId && ev.byUid) push('win', make(reg, ev.byUid, ally(ev.byDefId), `win:${ev.byDefId}`));
        break;
      // 仲間が倒れたとき（unitRetired）の最期の言葉は、セリフ欄ではなく帯で出す（ui/fallen.ts）
      case 'villageVisited':
        // 初めての村は戦闘を止めて会話で出す（pickVillageTalk）。セリフ欄に出すのは、止めない村だけ
        if (ev.fresh) break;
        push('village', { uid: ev.uid, speaker: ally(ev.defId), lineId: `village:${ev.villageId}`, text: ev.text });
        break;
      default:
        break;
    }
  }

  return found
    .map((f, i) => ({ ...f, i }))
    .sort((a, b) => a.order - b.order || a.i - b.i)
    .map((f) => f.req);
}

/** 会話フェーズが読む1行。speaker が null なら地の文 */
export type TalkLine = { speaker: string | null; text: string };

/** 会話の共通部分。条件に合う行だけを出す。片方だけ直して食い違うことがないように1本にする */
function pickTalk(
  reg: Registry, lines: IntroLine[] | undefined, ctx: TalkContext, visitor: string | null = null, visit = false,
): TalkLine[] {
  const out: TalkLine[] = [];
  for (const line of lines ?? []) {
    if (!matchesWhen(line.when, ctx, visitor, visit)) continue;
    // 検証で片方だけが埋まることは保証済み。lines に無い lineId も検証で弾かれている
    const text = line.text ?? (line.lineId === null ? undefined : reg.lines.get(line.lineId));
    if (text === undefined) continue;
    out.push({ speaker: line.speaker, text });
  }
  return out;
}

/** 加わる会話 */
export function pickRecruitTalk(reg: Registry, recruit: RecruitDef, ctx: TalkContext): TalkLine[] {
  return pickTalk(reg, recruit.talk, ctx);
}

/** アイテムを拾ったときの会話 */
export function pickItemTalk(reg: Registry, stage: StageDef, itemId: ItemId, ctx: TalkContext): TalkLine[] {
  return pickTalk(reg, stage.items.find((i) => i.id === itemId)?.talk, ctx);
}

/** ids のうちまだ持っていないアイテムの手がかりを、決まった順につなぐ。only を渡すとその 1 つだけ */
export function pickItemHints(reg: Registry, ctx: TalkContext, only?: ItemId, ids: readonly ItemId[] = GARUM_ITEMS): TalkLine[] {
  return ids
    .filter((id) => !ctx.items.has(id) && (only === undefined || only === id))
    .flatMap((id) => reg.stages.flatMap((s) => s.items.filter((i) => i.id === id)))
    .flatMap((item) => pickTalk(reg, item.hint, ctx));
}

/** 10 をアイテム不足でクリアした後の話。まだの物の手がかり（only を渡すとその 1 つだけ）、そろっていれば 10 へもう一度行く話 */
export function pickFalseEndTalk(reg: Registry, ctx: TalkContext, only?: ItemId): TalkLine[] {
  if (!hasAllGarumItems(ctx.items)) return pickItemHints(reg, ctx, only);
  return pickTalk(reg, reg.stages.find((s) => s.id === TRUTH_STAGE)?.returnTalk, ctx);
}

/**
 * ザルバの黒い霧を破る物が足りないときの話。20 の returnTalk（霧を晴らす物を探しに行く話）の後に、足りない物の手がかりが続く。
 * only を渡すとその 1 つの手がかりだけ。そろっていれば空
 */
export function pickMistHints(reg: Registry, ctx: TalkContext, only?: ItemId): TalkLine[] {
  if (hasAllZarubaItems(ctx.items)) return [];
  const lead = only === undefined ? pickTalk(reg, reg.stages.find((s) => s.id === LAST_STAGE)?.returnTalk, ctx) : [];
  return [...lead, ...pickItemHints(reg, ctx, only, ZARUBA_ITEMS)];
}

/** 村の出来事が戦闘を止める会話になるか（初めて受け取るときだけ。受け取り済み・すでに仲間の村は止めない） */
export function villageStops(ev: Extract<SimEvent, { type: 'villageVisited' }>): boolean {
  return ev.fresh;
}

/**
 * 村の会話。村人と訪れた仲間のやりとり（talk）の後に、recruit の村は加入の会話、
 * それ以外は何が起きたかの 1 行（text。地の文）が続く。$visitor は訪れた仲間、{visitor} はその名前
 */
export function pickVillageTalk(
  reg: Registry, stage: StageDef, villageId: string, visitorDefId: string, ctx: TalkContext,
): TalkLine[] {
  const village = stage.villages.find((v) => v.id === villageId);
  if (!village) return [];
  const out = villagerLines(reg, village, visitorDefId, ctx, false);
  if (village.effect.type === 'recruit') out.push(...pickRecruitTalk(reg, village.effect.recruit, ctx));
  else if (village.text !== null) out.push({ speaker: null, text: fillVisitor(reg, village.text, visitorDefId) });
  return out;
}

function fillVisitor(reg: Registry, text: string, visitorDefId: string): string {
  const name = lookupDef(reg, visitorDefId)?.name ?? visitorDefId;
  return text.replaceAll('{visitor}', () => name);
}

/** 村人と訪れた仲間のやりとり。$visitor は訪れた仲間、{visitor} はその名前 */
function villagerLines(reg: Registry, village: VillageDef, visitorDefId: string, ctx: TalkContext, visit: boolean): TalkLine[] {
  return pickTalk(reg, village.talk, ctx, visitorDefId, visit).map((l) => ({
    speaker: l.speaker === VISITOR_SPEAKER ? visitorDefId : l.speaker,
    text: fillVisitor(reg, l.text, visitorDefId),
  }));
}

/** 戦わずに村をたずねたときの会話。効果も加入も起きないので、何が起きたかの行と加入の会話は続けない */
export function pickVisitTalk(
  reg: Registry, stage: StageDef, villageId: string, visitorDefId: string, ctx: TalkContext,
): TalkLine[] {
  const village = stage.villages.find((v) => v.id === villageId);
  return village ? villagerLines(reg, village, visitorDefId, ctx, true) : [];
}

/** 戦わずに村をたずねるときに村人と話す仲間。ガルムだけは会話が違うので、仲間にいればガルム */
export function villageCaller(members: ReadonlySet<string>): string {
  return members.has('ally17') ? 'ally17' : 'roran';
}

/**
 * 村をたずねた会話を覚える鍵。出る行の番号を付けるので、同じ会話になる仲間どうしは同じ鍵になる。
 * アイテムを取ってうわさの行が減っただけでは「まだ読んでいない」に戻さないよう、持ち物は見ない
 */
export function visitKey(stage: StageDef, villageId: string, visitorDefId: string, ctx: TalkContext): string {
  const lines = stage.villages.find((v) => v.id === villageId)?.talk ?? [];
  const noItems = { ...ctx, items: new Set<ItemId>() };
  const shown = lines.flatMap((l, i) => (matchesWhen(l.when, noItems, visitorDefId, true) ? [i] : []));
  return `${stage.id}/${villageId}:${shown.join(',')}`;
}

/** ステージ開始時の会話。intro の後に、まだ仲間でない joins の加入の会話が続く */
export function pickStageIntro(reg: Registry, stage: StageDef, ctx: TalkContext): TalkLine[] {
  const out = pickTalk(reg, stage.intro, ctx);
  for (const j of stage.joins ?? []) {
    if (!ctx.members.has(j.unitId)) out.push(...pickRecruitTalk(reg, j, ctx));
  }
  return out;
}

/** 敵の本拠地に到達したときの会話 */
export function pickStageOutro(reg: Registry, stage: StageDef, ctx: TalkContext): TalkLine[] {
  return pickTalk(reg, stage.outro, ctx);
}

/**
 * 読んだ会話を覚える鍵。条件を持つ行がある会話は、出る行の番号を付ける（中身が変わった会話は初めてになる）。
 * 加入の会話（joins）は数えない。飛ばせるのは加入を済ませた後だけなので、数えると初回と 2 回目で鍵が変わる
 */
export function talkKey(stage: StageDef, kind: 'intro' | 'outro', ctx: TalkContext): string {
  const base = `${stage.id}/${kind}`;
  const lines = stage[kind] ?? [];
  if (!lines.some((l) => l.when !== undefined)) return base;
  const shown = lines.flatMap((l, i) => (matchesWhen(l.when, ctx, null) ? [i] : []));
  return `${base}:${shown.join(',')}`;
}
