// ============================================================
// 全量重算引擎（数据一致性的核心）
//
// XPHistory 是唯一事实来源：
// - 正向条目（ACTIVITY / QUEST / ACHIEVEMENT）决定 totalEarnedXP 与衰减保护期；
// - 衰减条目（DECAY）由衰减引擎按确定性时间轴重算，幂等同步（不重复扣除）；
// - 修改/删除活动、历史补录 → 替换对应 sourceId 的条目后全量重算，
//   受影响属性的 XP、衰减、阶段全部自动修正，不污染其他数据。
// ============================================================

import { db } from '../db/db';
import type { AchievementDef } from './achievements';
import { ACHIEVEMENTS, resolveRewardAllocations } from './achievements';
import { computeDecaySchedule, decayKey, type GainEvent, type PauseRange } from './decay';
import { computeAllocationXP } from './xp';
import type { ActivityRecord, XP100 } from '../types';

export interface RecomputeResult {
  unlocked: AchievementDef[];
}

const ACH_SOURCE = (id: string) => `ach:${id}`;

/**
 * 根据数据库当前内容重算所有属性的 XP、衰减与阶段，并检查成就解锁。
 * 幂等：连续调用两次结果一致。
 */
export async function recomputeAll(): Promise<RecomputeResult> {
  const now = Date.now();
  const [attributes, allEntries, pauses] = await Promise.all([
    db.attributes.toArray(),
    db.xpHistory.toArray(),
    db.pauseIntervals.toArray(),
  ]);

  for (const attr of attributes) {
    if (attr.id === undefined) continue;

    // 正向获得（成就奖励不重置衰减计时）
    const positiveEntries = allEntries
      .filter((e) => e.attributeId === attr.id && e.changeAmount > 0)
      .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());

    const gains: GainEvent[] = positiveEntries
      .filter((e) => e.sourceType !== 'ACHIEVEMENT')
      .map((e) => ({ time: new Date(e.occurredAt).getTime(), amount100: e.changeAmount }));

    const ranges: PauseRange[] = pauses
      .filter((p) => p.attributeId === attr.id)
      .map((p) => ({
        start: new Date(p.startAt).getTime(),
        end: p.endAt !== null ? new Date(p.endAt).getTime() : null,
      }));

    const schedule = computeDecaySchedule(gains, ranges, now);

    // 同步衰减条目：删除多余、补充缺失（按确定性时间键去重）
    const storedDecay = allEntries.filter(
      (e) => e.attributeId === attr.id && e.sourceType === 'DECAY',
    );
    const storedKeys = new Set(storedDecay.map((e) => e.sourceId));
    const wanted = new Map(schedule.map((d) => [decayKey(attr.id!, d.time), d]));

    for (const s of storedDecay) {
      if (!wanted.has(s.sourceId)) await db.xpHistory.delete(s.id!);
    }
    for (const [key, d] of wanted) {
      if (!storedKeys.has(key)) {
        await db.xpHistory.add({
          attributeId: attr.id,
          sourceId: key,
          sourceType: 'DECAY',
          changeAmount: d.amount100,
          occurredAt: new Date(d.time).toISOString(),
        });
      }
    }

    // 重算属性累计值（衰减同步后再取一次该属性的全部条目）
    // 注：lastActivityAt 只统计活动/挑战（成就奖励不算“相关活动”，PRD 6.2）
    const fresh = await db.xpHistory.where('attributeId').equals(attr.id).toArray();
    let earned = 0;
    let decayed = 0;
    let lastActivity: string | null = null;
    for (const e of fresh) {
      if (e.changeAmount > 0) {
        earned += e.changeAmount;
        if (e.sourceType !== 'ACHIEVEMENT' && (!lastActivity || e.occurredAt > lastActivity)) {
          lastActivity = e.occurredAt;
        }
      } else {
        decayed += e.changeAmount;
      }
    }
    attr.currentXP = Math.max(0, earned + decayed);
    attr.totalEarnedXP = earned;
    attr.lastActivityAt = lastActivity;
    attr.updatedAt = new Date().toISOString();
    await db.attributes.put(attr);
  }

  // 成就检查（每个成就只解锁一次）
  return checkAchievements();
}

async function checkAchievements(): Promise<RecomputeResult> {
  const [attributes, records, completions, challenges, unlockedRows, settings] =
    await Promise.all([
      db.attributes.toArray(),
      db.activityRecords.toArray(),
      db.questCompletions.toArray(),
      db.challenges.toArray(),
      db.achievementState.toArray(),
      db.settings.get('main'),
    ]);
  if (!settings) return { unlocked: [] };

  const ctx = {
    attributes,
    records,
    completions,
    challenges,
    settings: settings.value,
  };
  const unlockedSet = new Set(unlockedRows.map((u) => u.id));
  const newly: AchievementDef[] = [];

  for (const def of ACHIEVEMENTS) {
    if (unlockedSet.has(def.id)) continue;
    if (!def.condition(ctx)) continue;
    // 并发保护：写入前再确认一次，防止重复解锁
    if (await db.achievementState.get(def.id)) continue;
    const nowIso = new Date().toISOString();
    await db.achievementState.add({ id: def.id, unlockedAt: nowIso });
    const allocs = resolveRewardAllocations(def, attributes);
    const base100 = Math.round(def.baseRewardXP * 100);
    const gains = computeAllocationXP(base100, allocs);
    for (const [attributeId, amount100] of gains) {
      await db.xpHistory.add({
        attributeId,
        sourceId: ACH_SOURCE(def.id),
        sourceType: 'ACHIEVEMENT',
        changeAmount: amount100,
        occurredAt: nowIso,
      });
    }
    newly.push(def);
  }

  if (newly.length > 0) {
    // 成就奖励写入后，重算受影响属性（避免下一轮才生效）
    const affected = new Set<number>();
    for (const def of newly) {
      for (const a of resolveRewardAllocations(def, attributes)) affected.add(a.attributeId);
    }
    for (const id of affected) {
      const attr = await db.attributes.get(id);
      if (!attr) continue;
      const fresh = await db.xpHistory.where('attributeId').equals(id).toArray();
      let earned = 0;
      let decayed = 0;
      for (const e of fresh) {
        if (e.changeAmount > 0) earned += e.changeAmount;
        else decayed += e.changeAmount;
      }
      attr.currentXP = Math.max(0, earned + decayed);
      attr.totalEarnedXP = earned;
      await db.attributes.put(attr);
    }
  }
  return { unlocked: newly };
}

// ------------------------------------------------------------
// 活动 XP 条目的写入 / 替换 / 删除
// ------------------------------------------------------------

const ACT_SOURCE = (id: number) => `act:${id}`;

/** 根据活动记录与 XP 兑换率计算各属性 XP（百分之一） */
export function computeActivityGains(
  record: ActivityRecord,
  minutesPerXP: number,
): Map<number, XP100> {
  if (record.effectiveMinutes <= 0) return new Map();
  const base100 = Math.round((record.effectiveMinutes * 100) / minutesPerXP);
  return computeAllocationXP(base100, record.attributeAllocations);
}

/** 写入（或替换）一条活动记录的 XP 条目。修改活动时先调用 replaceActivityEntries 重建。 */
export async function replaceActivityEntries(
  record: ActivityRecord,
  minutesPerXP: number,
): Promise<Map<number, XP100>> {
  const sourceId = ACT_SOURCE(record.id!);
  await db.xpHistory.where('sourceId').equals(sourceId).delete();
  const gains = computeActivityGains(record, minutesPerXP);
  for (const [attributeId, amount100] of gains) {
    await db.xpHistory.add({
      attributeId,
      sourceId,
      sourceType: 'ACTIVITY',
      changeAmount: amount100,
      occurredAt: record.actualTimestamp,
    });
  }
  return gains;
}

/** 删除一条活动记录的 XP 条目 */
export async function deleteActivityEntries(recordId: number): Promise<void> {
  await db.xpHistory.where('sourceId').equals(ACT_SOURCE(recordId)).delete();
}

const QUEST_SOURCE = (completionId: number) => `quest:${completionId}`;

/** 写入一次挑战完成的 XP 条目 */
export async function insertQuestEntries(
  completionId: number,
  baseRewardXP: number,
  allocations: Array<{ attributeId: number; weight: number }>,
  occurredAt: string,
): Promise<Map<number, XP100>> {
  const base100 = Math.round(baseRewardXP * 100);
  const gains = computeAllocationXP(base100, allocations);
  for (const [attributeId, amount100] of gains) {
    await db.xpHistory.add({
      attributeId,
      sourceId: QUEST_SOURCE(completionId),
      sourceType: 'QUEST',
      changeAmount: amount100,
      occurredAt,
    });
  }
  return gains;
}
