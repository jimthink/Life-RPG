// ============================================================
// 全量重算引擎集成测试（IndexedDB 内存实现）
// 覆盖：活动写入结算、衰减应用、历史补录锚定、修改重算不重复、
//       幂等性、多属性结算、衰减关闭、XP 零下限。
// ============================================================

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, loadSettings, saveSettings } from '../../db/db';
import { recomputeAll, replaceActivityEntries, deleteActivityEntries } from '../recompute';
import { DEFAULT_SETTINGS } from '../defaults';
import type { ActivityRecord } from '../../types';

const H = 3_600_000;

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function seedAttribute(name = '学识', englishName = 'Knowledge'): Promise<number> {
  const id = await db.attributes.add({
    name,
    englishName,
    description: '',
    icon: '📘',
    color: '#4f8cff',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 0,
    restMode: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await saveSettings({ ...DEFAULT_SETTINGS });
  return id as number;
}

function makeRecord(
  id: number,
  minutes: number,
  attrId: number,
  whenIso: string,
): ActivityRecord {
  return {
    id,
    activityName: '测试活动',
    recordType: 'MANUAL',
    activityDate: whenIso.slice(0, 10),
    actualTimestamp: whenIso,
    effectiveMinutes: minutes,
    isEstimated: false,
    attributeAllocations: [{ attributeId: attrId, weight: 100 }],
    description: '',
    learningNotes: '',
    reflection: '',
    questCompletionId: null,
    createdAt: whenIso,
    updatedAt: whenIso,
  };
}

describe('全量重算引擎', () => {
  it('PRD测试1/2：60分钟活动 → 当前与累计各 +2 XP，生成活动记录', async () => {
    const attrId = await seedAttribute();
    const rec = makeRecord(1, 60, attrId, new Date(Date.now() - H).toISOString());
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const attr = await db.attributes.get(attrId);
    expect(attr!.currentXP).toBe(200);
    expect(attr!.totalEarnedXP).toBe(200);
    expect(attr!.lastActivityAt).toBe(rec.actualTimestamp);
    expect(await db.activityRecords.count()).toBe(1);
  });

  it('PRD测试3：多属性活动分别独立结算', async () => {
    const a1 = await seedAttribute('审美', 'Aesthetics');
    const a2 = await seedAttribute('学识', 'Knowledge2');
    const rec = makeRecord(1, 60, a1, new Date(Date.now() - H).toISOString());
    rec.attributeAllocations = [
      { attributeId: a1, weight: 100 },
      { attributeId: a2, weight: 50 },
    ];
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    expect((await db.attributes.get(a1))!.currentXP).toBe(200);
    expect((await db.attributes.get(a2))!.currentXP).toBe(100);
  });

  it('PRD测试7：超过72小时自动衰减1 XP，历史累计获得不变', async () => {
    const attrId = await seedAttribute();
    const when = new Date(Date.now() - 90 * H).toISOString(); // 90小时前
    const rec = makeRecord(1, 60, attrId, when);
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const attr = await db.attributes.get(attrId);
    expect(attr!.totalEarnedXP).toBe(200); // 衰减不影响历史累计
    expect(attr!.currentXP).toBe(100); // 72小时处扣1 XP
    const decays = await db.xpHistory.where('sourceType').equals('DECAY').toArray();
    expect(decays.length).toBe(1);
    expect(decays[0].changeAmount).toBe(-100);
    expect(new Date(decays[0].occurredAt).getTime()).toBe(new Date(when).getTime() + 72 * H);
  });

  it('PRD测试9：历史补录按实际活动时间锚定衰减（而非录入时间）', async () => {
    const attrId = await seedAttribute();
    const when = new Date(Date.now() - 95 * H).toISOString(); // 95小时前（>72h，<96h）
    const rec = makeRecord(1, 60, attrId, when);
    await db.activityRecords.add(rec); // createdAt 为现在（模拟事后补录）
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const decays = await db.xpHistory.where('sourceType').equals('DECAY').toArray();
    expect(decays.length).toBe(1);
    expect(new Date(decays[0].occurredAt).getTime()).toBe(new Date(when).getTime() + 72 * H);
  });

  it('PRD测试11：活动60→90分钟修改，XP重新计算且不重复发放', async () => {
    const attrId = await seedAttribute();
    const rec = makeRecord(1, 60, attrId, new Date(Date.now() - 1000).toISOString());
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    expect((await db.attributes.get(attrId))!.currentXP).toBe(200);
    // 修改为 90 分钟
    const rec2 = { ...rec, effectiveMinutes: 90 };
    await replaceActivityEntries(rec2, 30);
    await recomputeAll();
    expect((await db.attributes.get(attrId))!.currentXP).toBe(300);
    expect((await db.attributes.get(attrId))!.totalEarnedXP).toBe(300);
    const entries = await db.xpHistory.where('sourceId').equals('act:1').toArray();
    expect(entries.length).toBe(1); // 不重复
    expect(entries[0].changeAmount).toBe(300);
  });

  it('删除活动：经验条目与累计同步清除', async () => {
    const attrId = await seedAttribute();
    const rec = makeRecord(1, 60, attrId, new Date(Date.now() - 1000).toISOString());
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    expect((await db.attributes.get(attrId))!.currentXP).toBe(200);
    await deleteActivityEntries(1);
    await db.activityRecords.delete(1);
    await recomputeAll();
    expect((await db.attributes.get(attrId))!.currentXP).toBe(0);
    expect((await db.attributes.get(attrId))!.totalEarnedXP).toBe(0);
  });

  it('幂等：连续两次重算，属性与衰减条目完全一致（不重复扣除）', async () => {
    const attrId = await seedAttribute();
    const when = new Date(Date.now() - 10 * 24 * H).toISOString();
    const rec = makeRecord(1, 60, attrId, when);
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const snap1 = {
      attr: await db.attributes.get(attrId),
      decays: await db.xpHistory.where('sourceType').equals('DECAY').toArray(),
    };
    await recomputeAll();
    const snap2 = {
      attr: await db.attributes.get(attrId),
      decays: await db.xpHistory.where('sourceType').equals('DECAY').toArray(),
    };
    expect(snap2.attr!.currentXP).toBe(snap1.attr!.currentXP);
    expect(snap2.attr!.totalEarnedXP).toBe(snap1.attr!.totalEarnedXP);
    expect(snap2.decays.map((d) => [d.sourceId, d.changeAmount])).toEqual(
      snap1.decays.map((d) => [d.sourceId, d.changeAmount]),
    );
  });

  it('衰减关闭（DECAY_DISABLED 区间）→ 不产生任何衰减', async () => {
    const attrId = await seedAttribute();
    await db.pauseIntervals.add({
      attributeId: attrId,
      reason: 'DECAY_DISABLED',
      startAt: new Date(Date.now() - 10 * 24 * H).toISOString(),
      endAt: null,
    });
    const when = new Date(Date.now() - 9 * 24 * H).toISOString();
    const rec = makeRecord(1, 60, attrId, when);
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const attr = await db.attributes.get(attrId);
    expect(attr!.currentXP).toBe(200);
    expect(await db.xpHistory.where('sourceType').equals('DECAY').count()).toBe(0);
  });

  it('休息模式结束后重新保护：结束后48小时+24小时才首次扣除', async () => {
    const attrId = await seedAttribute();
    const when = new Date(Date.now() - 30 * 24 * H).toISOString();
    const rec = makeRecord(1, 60, attrId, when);
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await db.pauseIntervals.add({
      attributeId: attrId,
      reason: 'REST',
      startAt: new Date(Date.now() - 28 * 24 * H).toISOString(),
      endAt: new Date(Date.now() - 2 * 24 * H).toISOString(),
    });
    await recomputeAll();
    const decays = await db.xpHistory.where('sourceType').equals('DECAY').toArray();
    expect(decays.length).toBe(0); // 结束后仅2天 → 仍在保护期（2天 < 72h）
  });

  it('当前XP不为负：大量衰减后保持0', async () => {
    const attrId = await seedAttribute();
    const when = new Date(Date.now() - 30 * 24 * H).toISOString();
    const rec = makeRecord(1, 15, attrId, when); // 0.5 XP
    await db.activityRecords.add(rec);
    await replaceActivityEntries(rec, 30);
    await recomputeAll();
    const attr = await db.attributes.get(attrId);
    expect(attr!.currentXP).toBe(0);
    expect(attr!.totalEarnedXP).toBe(50);
  });

  it('设置存在时初始化不会重建（数据保留）', async () => {
    await seedAttribute();
    expect(await db.attributes.count()).toBe(1);
    expect(await loadSettings()).not.toBeNull();
  });
});
