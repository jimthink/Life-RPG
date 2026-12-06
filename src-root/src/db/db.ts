// IndexedDB 数据层（Dexie）
// 所有核心数据保存在本地，刷新/关闭浏览器后自动恢复。
// 不同设备默认拥有各自独立数据，通过 JSON 导入导出手动迁移。

import Dexie from 'dexie';
import type { Table } from 'dexie';
import type {
  AchievementState,
  ActivityRecord,
  AppSettings,
  Attribute,
  Challenge,
  ExportBundle,
  Goal,
  PauseInterval,
  QuestCompletion,
  XPEntry,
} from '../types';

class LifeRPGDatabase extends Dexie {
  attributes!: Table<Attribute, number>;
  activityRecords!: Table<ActivityRecord, number>;
  xpHistory!: Table<XPEntry, number>;
  challenges!: Table<Challenge, number>;
  questCompletions!: Table<QuestCompletion, number>;
  goals!: Table<Goal, number>;
  achievementState!: Table<AchievementState, string>;
  pauseIntervals!: Table<PauseInterval, number>;
  settings!: Table<{ key: string; value: AppSettings }, string>;

  constructor() {
    super('life-rpg');
    this.version(1).stores({
      attributes: '++id, sortOrder, isActive, showOnDashboard',
      activityRecords: '++id, recordType, activityDate, actualTimestamp, createdAt, updatedAt',
      xpHistory: '++id, attributeId, sourceId, sourceType, occurredAt',
      challenges: '++id, repeatType, status, createdAt',
      questCompletions: '++id, challengeId, periodKey, completedAt',
      goals: '++id, status, deadline, createdAt',
      achievementState: 'id, unlockedAt',
      pauseIntervals: '++id, attributeId, reason, startAt',
      settings: 'key',
    });
  }
}

export const db = new LifeRPGDatabase();

const SETTINGS_KEY = 'main';

export async function loadSettings(): Promise<AppSettings | null> {
  const row = await db.settings.get(SETTINGS_KEY);
  return row ? row.value : null;
}

export async function saveSettings(value: AppSettings): Promise<void> {
  await db.settings.put({ key: SETTINGS_KEY, value });
}

/** 导出全部数据 */
export async function exportAll(): Promise<ExportBundle> {
  const [attributes, activityRecords, xpHistory, challenges, questCompletions, goals, achievementState, pauseIntervals, settings] =
    await Promise.all([
      db.attributes.toArray(),
      db.activityRecords.toArray(),
      db.xpHistory.toArray(),
      db.challenges.toArray(),
      db.questCompletions.toArray(),
      db.goals.toArray(),
      db.achievementState.toArray(),
      db.pauseIntervals.toArray(),
      loadSettings(),
    ]);
  if (!settings) throw new Error('设置不存在');
  return {
    app: 'life-rpg',
    version: 1,
    exportedAt: new Date().toISOString(),
    attributes,
    activityRecords,
    xpHistory,
    challenges,
    questCompletions,
    goals,
    achievementState,
    pauseIntervals,
    settings,
  };
}

/** 校验并导入数据（全量替换） */
export async function importAll(bundle: ExportBundle): Promise<void> {
  if (!bundle || bundle.app !== 'life-rpg' || !Array.isArray(bundle.attributes)) {
    throw new Error('文件格式无效：不是有效的 Life RPG 数据备份');
  }
  const ids = (arr: unknown[]): number[] => {
    const set = new Set<number>();
    for (const item of arr) {
      const id = (item as { id?: number }).id;
      if (typeof id === 'number') set.add(id);
    }
    return [...set];
  };
  const attributeIds = ids(bundle.attributes);
  const checkAllocs = (arr: unknown) =>
    Array.isArray(arr) &&
    (arr as { attributeId?: number }[]).every((a) => typeof a?.attributeId === 'number');

  await db.transaction(
    'rw',
    [
      db.attributes,
      db.activityRecords,
      db.xpHistory,
      db.challenges,
      db.questCompletions,
      db.goals,
      db.achievementState,
      db.pauseIntervals,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.attributes.clear(),
        db.activityRecords.clear(),
        db.xpHistory.clear(),
        db.challenges.clear(),
        db.questCompletions.clear(),
        db.goals.clear(),
        db.achievementState.clear(),
        db.pauseIntervals.clear(),
        db.settings.clear(),
      ]);
      for (const a of bundle.attributes) await db.attributes.add(a);
      for (const r of bundle.activityRecords ?? []) {
        if (!checkAllocs(r.attributeAllocations)) throw new Error('活动记录的属性分配数据无效');
        await db.activityRecords.add(r);
      }
      for (const e of bundle.xpHistory ?? []) {
        if (typeof e.attributeId !== 'number') throw new Error('XP 历史数据无效');
        await db.xpHistory.add(e);
      }
      for (const c of bundle.challenges ?? []) {
        if (!checkAllocs(c.attributeAllocations)) throw new Error('挑战任务的属性分配数据无效');
        await db.challenges.add(c);
      }
      for (const q of bundle.questCompletions ?? []) await db.questCompletions.add(q);
      for (const g of bundle.goals ?? []) {
        if (!Array.isArray(g.attributeIds)) throw new Error('目标数据无效');
        await db.goals.add(g);
      }
      for (const s of bundle.achievementState ?? []) await db.achievementState.add(s);
      for (const p of bundle.pauseIntervals ?? []) {
        if (!attributeIds.includes(p.attributeId)) throw new Error('暂停区间引用了不存在的属性');
        await db.pauseIntervals.add(p);
      }
      await saveSettings(bundle.settings);
    },
  );
}
