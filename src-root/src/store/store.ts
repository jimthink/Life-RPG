// ============================================================
// 全局状态管理（zustand）
// 所有数据变更的唯一入口。每次变更后统一执行：
//   写入/替换 XP 条目 → 全量重算（衰减 + 属性累计 + 成就） → 刷新内存状态
// 保证 XP 计算全应用只有一套逻辑（src/lib/xp.ts + src/lib/recompute.ts）。
// ============================================================

import { create } from 'zustand';
import { db, exportAll, importAll, loadSettings, saveSettings } from '../db/db';
import {
  deleteActivityEntries,
  insertQuestEntries,
  recomputeAll,
  replaceActivityEntries,
} from '../lib/recompute';
import { stageOf, STAGES } from '../lib/xp';
import { DEFAULT_ATTRIBUTES, DEFAULT_SETTINGS } from '../lib/defaults';
import { toDateStr, todayStr, weekKeyOf } from '../lib/dates';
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
  RewardPayload,
  StageTransition,
  XP100,
  XPEntry,
} from '../types';

// ------------------------------------------------------------
// 工具函数
// ------------------------------------------------------------

function nowIso(): string {
  return new Date().toISOString();
}

function stageMap(attrs: Attribute[]): Map<number, string> {
  return new Map(attrs.map((a) => [a.id!, stageOf(a.currentXP).key]));
}

function diffTransitions(before: Map<number, string>, after: Attribute[]): StageTransition[] {
  const out: StageTransition[] = [];
  for (const a of after) {
    const prev = before.get(a.id!);
    if (prev === undefined) continue;
    const cur = stageOf(a.currentXP).key;
    if (prev !== cur) {
      const f = STAGES.find((s) => s.key === prev)!;
      const t = STAGES.find((s) => s.key === cur)!;
      out.push({
        attributeId: a.id!,
        fromKey: prev,
        fromLabel: f.label,
        toKey: cur,
        toLabel: t.label,
        up: t.index > f.index,
      });
    }
  }
  return out;
}

function mergeGains(a: Map<number, XP100>, b: Map<number, XP100>): Map<number, XP100> {
  const merged = new Map(a);
  for (const [k, v] of b) merged.set(k, (merged.get(k) ?? 0) + v);
  return merged;
}

interface QuestCompleteResult {
  ok: boolean;
  message?: string;
  challenge?: Challenge;
  completionId?: number;
  gains?: Map<number, XP100>;
}

// ------------------------------------------------------------
// Store
// ------------------------------------------------------------

interface AppStore {
  ready: boolean;
  attributes: Attribute[];
  activityRecords: ActivityRecord[];
  xpHistoryEntries: XPEntry[];
  challenges: Challenge[];
  questCompletions: QuestCompletion[];
  goals: Goal[];
  achievementStates: AchievementState[];
  pauseIntervals: PauseInterval[];
  settings: AppSettings;
  reward: RewardPayload | null;
  notice: string | null;

  init: () => Promise<void>;
  refreshAll: () => Promise<Array<{ id: string; name: string; icon: string }>>;
  setReward: (r: RewardPayload | null) => void;
  showNotice: (text: string) => void;

  addAttribute: (input: Partial<Attribute>) => Promise<void>;
  updateAttribute: (attr: Attribute) => Promise<void>;
  setAttributeActive: (id: number, active: boolean) => Promise<void>;
  moveAttribute: (id: number, dir: -1 | 1) => Promise<void>;
  setRestMode: (id: number, on: boolean) => Promise<void>;

  createActivity: (input: ActivityRecord, questLinkId?: number | null) => Promise<void>;
  updateActivity: (record: ActivityRecord) => Promise<void>;
  deleteActivity: (id: number) => Promise<void>;

  createChallenge: (input: Partial<Challenge>) => Promise<void>;
  updateChallenge: (challenge: Challenge) => Promise<void>;
  deleteChallenge: (id: number) => Promise<void>;
  completeChallenge: (id: number) => Promise<QuestCompleteResult>;

  createGoal: (input: Partial<Goal>) => Promise<void>;
  updateGoal: (goal: Goal) => Promise<void>;
  deleteGoal: (id: number) => Promise<void>;
  setGoalStatus: (id: number, status: Goal['status']) => Promise<void>;

  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  resetDefaults: () => Promise<void>;
  exportJSON: () => Promise<string>;
  importJSON: (bundle: ExportBundle) => Promise<void>;
}

let noticeTimer: ReturnType<typeof setTimeout> | null = null;

export const useStore = create<AppStore>((set, get) => {
  // ---------- 基础 ----------

  const refreshAll = async () => {
    const { unlocked } = await recomputeAll();
    const [attributes, activityRecords, xpHistoryEntries, challenges, questCompletions, goals, achievementStates, pauseIntervals, settings] =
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
    set({
      attributes,
      activityRecords,
      xpHistoryEntries,
      challenges,
      questCompletions,
      goals,
      achievementStates,
      pauseIntervals,
      settings: settings!,
    });
    return unlocked.map((u) => ({ id: u.id, name: u.name, icon: u.icon }));
  };

  const showNotice = (text: string) => {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ notice: text });
    noticeTimer = setTimeout(() => set({ notice: null }), 3500);
  };

  // ---------- 挑战完成（内部实现，防止重复领取） ----------

  const doCompleteChallenge = async (id: number, atIso: string): Promise<QuestCompleteResult> => {
    const c = await db.challenges.get(id);
    if (!c) return { ok: false, message: '任务不存在' };
    const periodKey =
      c.repeatType === 'DAILY'
        ? toDateStr(new Date(atIso))
        : c.repeatType === 'WEEKLY'
          ? weekKeyOf(new Date(atIso))
          : 'once';
    if (c.repeatType === 'ONCE' || c.repeatType === 'LONG') {
      if (c.status === 'COMPLETED') return { ok: false, message: '该任务已领取过奖励' };
      const existing = await db.questCompletions.where('challengeId').equals(id).count();
      if (existing > 0) return { ok: false, message: '该任务只能领取一次奖励' };
    } else {
      const count = await db.questCompletions
        .where('challengeId')
        .equals(id)
        .filter((q) => q.periodKey === periodKey)
        .count();
      if (count >= (c.targetCount || 1)) {
        return {
          ok: false,
          message: c.repeatType === 'DAILY' ? '今天的任务次数已完成' : '本周任务次数已完成',
        };
      }
    }

    const gains = new Map<number, XP100>();
    let total = 0;
    let completionId = 0;
    await db.transaction('rw', [db.questCompletions, db.xpHistory, db.challenges], async () => {
      completionId = (await db.questCompletions.add({
        challengeId: id,
        periodKey,
        completedAt: atIso,
        rewardXP100: 0,
      })) as number;
      const g = await insertQuestEntries(completionId, c.baseRewardXP, c.attributeAllocations, atIso);
      for (const [k, v] of g) {
        gains.set(k, v);
        total += v;
      }
      await db.questCompletions.update(completionId, { rewardXP100: total });
      if (c.repeatType === 'ONCE' || c.repeatType === 'LONG') {
        await db.challenges.update(id, { status: 'COMPLETED', completedAt: atIso, updatedAt: atIso });
      }
    });
    return { ok: true, challenge: c, completionId, gains };
  };

  // ---------- Store 定义 ----------

  return {
    ready: false,
    attributes: [],
    activityRecords: [],
    xpHistoryEntries: [],
    challenges: [],
    questCompletions: [],
    goals: [],
    achievementStates: [],
    pauseIntervals: [],
    settings: DEFAULT_SETTINGS,
    reward: null,
    notice: null,

    init: async () => {
      const existing = await loadSettings();
      if (!existing) {
        // 首次启动：创建五项默认属性 + 默认设置 + 默认权重模板
        const attrs: Attribute[] = [];
        for (const d of DEFAULT_ATTRIBUTES) {
          const id = await db.attributes.add({
            ...d,
            createdAt: nowIso(),
            updatedAt: nowIso(),
          } as Attribute);
          attrs.push({ ...(d as Attribute), id });
        }
        const settings: AppSettings = { ...DEFAULT_SETTINGS };
        const byName = (en: string) => attrs.find((a) => a.englishName === en)?.id;
        settings.templates = [
          {
            id: 'tpl-exhibition',
            name: '参观展览',
            allocations: [
              { attributeId: byName('Aesthetics')!, weight: 100 },
              { attributeId: byName('Knowledge')!, weight: 50 },
              { attributeId: byName('Creativity')!, weight: 25 },
            ],
          },
        ];
        await saveSettings(settings);
      }
      await refreshAll();
      set({ ready: true });
    },

    refreshAll,
    setReward: (r) => set({ reward: r }),
    showNotice,

    // ---------- 属性 ----------

    addAttribute: async (input) => {
      const { attributes } = get();
      const maxOrder = attributes.reduce((m, a) => Math.max(m, a.sortOrder), -1);
      const attr: Attribute = {
        name: input.name ?? '新属性',
        englishName: input.englishName ?? '',
        description: input.description ?? '',
        icon: input.icon ?? '🌟',
        color: input.color ?? '#8b93a7',
        currentXP: 0,
        totalEarnedXP: 0,
        lastActivityAt: null,
        decayEnabled: input.decayEnabled ?? true,
        isActive: input.isActive ?? true,
        showOnDashboard: input.showOnDashboard ?? true,
        sortOrder: input.sortOrder ?? maxOrder + 1,
        restMode: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      await db.attributes.add(attr);
      await refreshAll();
      showNotice(`属性「${attr.name}」已创建`);
    },

    updateAttribute: async (attr) => {
      const old = await db.attributes.get(attr.id!);
      await db.attributes.put({ ...attr, updatedAt: nowIso() });
      // 衰减开关变化的副作用：打开/关闭暂停区间
      if (old && old.decayEnabled !== attr.decayEnabled) {
        if (attr.decayEnabled) {
          const open = await db.pauseIntervals
            .where('attributeId')
            .equals(attr.id!)
            .filter((p) => p.reason === 'DECAY_DISABLED' && p.endAt === null)
            .toArray();
          for (const p of open) await db.pauseIntervals.update(p.id!, { endAt: nowIso() });
        } else {
          await db.pauseIntervals.add({
            attributeId: attr.id!,
            reason: 'DECAY_DISABLED',
            startAt: nowIso(),
            endAt: null,
          });
        }
      }
      await refreshAll();
      showNotice(`属性「${attr.name}」已保存`);
    },

    setAttributeActive: async (id, active) => {
      await db.attributes.update(id, { isActive: active, updatedAt: nowIso() });
      await refreshAll();
      showNotice(active ? '属性已启用' : '属性已停用（历史记录保留）');
    },

    moveAttribute: async (id, dir) => {
      const { attributes } = get();
      const sorted = [...attributes].sort((a, b) => a.sortOrder - b.sortOrder);
      const idx = sorted.findIndex((a) => a.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= sorted.length) return;
      const [x, y] = [sorted[idx], sorted[target]];
      await db.attributes.update(x.id!, { sortOrder: y.sortOrder });
      await db.attributes.update(y.id!, { sortOrder: x.sortOrder });
      await refreshAll();
    },

    setRestMode: async (id, on) => {
      await db.attributes.update(id, { restMode: on, updatedAt: nowIso() });
      if (on) {
        await db.pauseIntervals.add({
          attributeId: id,
          reason: 'REST',
          startAt: nowIso(),
          endAt: null,
        });
      } else {
        const open = await db.pauseIntervals
          .where('attributeId')
          .equals(id)
          .filter((p) => p.reason === 'REST' && p.endAt === null)
          .toArray();
        for (const p of open) await db.pauseIntervals.update(p.id!, { endAt: nowIso() });
      }
      await refreshAll();
      showNotice(on ? '休息模式已开启：该属性暂停衰减' : '休息模式已结束，重新开始 48 小时保护期');
    },

    // ---------- 活动 ----------

    createActivity: async (input, questLinkId) => {
      const { settings } = get();
      const stagesBefore = stageMap(get().attributes);
      const rec: ActivityRecord = { ...input, createdAt: nowIso(), updatedAt: nowIso() };
      const id = (await db.activityRecords.add(rec)) as number;
      rec.id = id;
      const gains = await replaceActivityEntries(rec, settings.xpMinutesPerXP);

      let questRes: QuestCompleteResult = { ok: false };
      if (questLinkId != null) {
        questRes = await doCompleteChallenge(questLinkId, rec.actualTimestamp);
        if (questRes.ok) {
          rec.questCompletionId = questRes.completionId!;
          await db.activityRecords.put(rec);
        }
      }

      const unlocked = await refreshAll();
      const transitions = diffTransitions(stagesBefore, get().attributes);

      if (gains.size > 0 || (questRes.ok && questRes.gains!.size > 0)) {
        const merged = mergeGains(gains, questRes.ok ? questRes.gains! : new Map());
        const gainList = [...merged.entries()].map(([attributeId, amount100]) => ({
          attributeId,
          amount100,
        }));
        set({
          reward: {
            kind: 'ACTIVITY',
            title: rec.activityName,
            subtitle: questRes.ok ? `同时完成挑战：${questRes.challenge!.title}` : undefined,
            baseLabel:
              rec.effectiveMinutes > 0 ? `有效投入 ${rec.effectiveMinutes} 分钟` : '成果记录',
            gains: gainList,
            transitions,
            unlockedAchievements: unlocked,
          },
        });
      } else {
        showNotice('记录已保存（无时间投入、无任务奖励，不产生 XP）');
      }
    },

    updateActivity: async (record) => {
      const { settings } = get();
      const stagesBefore = stageMap(get().attributes);
      await db.activityRecords.put({ ...record, updatedAt: nowIso() });
      await replaceActivityEntries(record, settings.xpMinutesPerXP);
      await refreshAll();
      const transitions = diffTransitions(stagesBefore, get().attributes);
      if (transitions.length > 0) {
        showNotice(
          transitions
            .map((t) => `${get().attributes.find((a) => a.id === t.attributeId)?.name ?? ''} 阶段变化：${t.fromKey} → ${t.toKey}`)
            .join('；'),
        );
      } else {
        showNotice('活动已更新，经验与衰减已按实际时间重新计算');
      }
    },

    deleteActivity: async (id) => {
      await deleteActivityEntries(id);
      await db.activityRecords.delete(id);
      await refreshAll();
      showNotice('活动已删除，相关经验已重新计算');
    },

    // ---------- 挑战 ----------

    createChallenge: async (input) => {
      const { settings } = get();
      const c: Challenge = {
        title: input.title ?? '',
        description: input.description ?? '',
        difficulty: input.difficulty ?? '普通',
        baseRewardXP:
          input.baseRewardXP ?? settings.defaultRewards[input.difficulty ?? '普通'] ?? 1,
        attributeAllocations: input.attributeAllocations ?? [],
        repeatType: input.repeatType ?? 'ONCE',
        targetCount: input.targetCount ?? 1,
        dueDate: input.dueDate ?? null,
        status: 'ACTIVE',
        completedAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      await db.challenges.add(c);
      await refreshAll();
      showNotice(`挑战「${c.title}」已创建`);
    },

    updateChallenge: async (challenge) => {
      await db.challenges.put({ ...challenge, updatedAt: nowIso() });
      await refreshAll();
      showNotice(`挑战「${challenge.title}」已保存`);
    },

    deleteChallenge: async (id) => {
      await db.challenges.delete(id); // 完成记录与 XP 保留
      await refreshAll();
      showNotice('挑战已删除（历史完成记录与 XP 保留）');
    },

    completeChallenge: async (id) => {
      const stagesBefore = stageMap(get().attributes);
      const res = await doCompleteChallenge(id, nowIso());
      if (!res.ok) {
        showNotice(res.message ?? '无法完成该任务');
        return res;
      }
      const unlocked = await refreshAll();
      const transitions = diffTransitions(stagesBefore, get().attributes);
      const gains = res.gains ?? new Map();
      set({
        reward: {
          kind: 'QUEST',
          title: res.challenge!.title,
          difficulty: res.challenge!.difficulty,
          baseLabel: `基础奖励 ${res.challenge!.baseRewardXP} XP`,
          gains: [...gains.entries()].map(([attributeId, amount100]) => ({
            attributeId,
            amount100,
          })),
          transitions,
          unlockedAchievements: unlocked,
        },
      });
      return res;
    },

    // ---------- 目标 ----------

    createGoal: async (input) => {
      const g: Goal = {
        title: input.title ?? '',
        description: input.description ?? '',
        goalType: input.goalType ?? 'TIME',
        targetValue: input.targetValue ?? 0,
        unit: input.unit ?? '小时',
        attributeIds: input.attributeIds ?? [],
        deadline: input.deadline ?? null,
        priority: input.priority ?? '中',
        status: 'ACTIVE',
        milestones: input.milestones ?? [],
        completedAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      await db.goals.add(g);
      await refreshAll();
      showNotice(`目标「${g.title}」已创建`);
    },

    updateGoal: async (goal) => {
      await db.goals.put({ ...goal, updatedAt: nowIso() });
      await refreshAll();
      showNotice(`目标「${goal.title}」已保存`);
    },

    deleteGoal: async (id) => {
      await db.goals.delete(id);
      await refreshAll();
      showNotice('目标已删除');
    },

    setGoalStatus: async (id, status) => {
      await db.goals.update(id, {
        status,
        completedAt: status === 'COMPLETED' ? nowIso() : null,
        updatedAt: nowIso(),
      });
      await refreshAll();
      showNotice(
        status === 'COMPLETED' ? '目标已标记完成 🎉' : status === 'PAUSED' ? '目标已暂停' : '目标已恢复',
      );
    },

    // ---------- 设置 ----------

    updateSettings: async (partial) => {
      const { settings } = get();
      const next = { ...settings, ...partial };
      await saveSettings(next);
      set({ settings: next });
      await refreshAll();
    },

    resetDefaults: async () => {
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
        },
      );
      set({ reward: null });
      await get().init();
      showNotice('已恢复默认设置（原数据已清除）');
    },

    exportJSON: async () => {
      const bundle = await exportAll();
      return JSON.stringify(bundle, null, 2);
    },

    importJSON: async (bundle) => {
      await importAll(bundle);
      set({ reward: null });
      await get().init();
      showNotice('数据导入成功');
    },
  };
});

/** 供计时器周期刷新使用（应用衰减 + 检测阶段下降） */
export async function tickRefresh(): Promise<void> {
  const store = useStore.getState();
  const before = stageMap(store.attributes);
  await store.refreshAll();
  const after = useStore.getState().attributes;
  const downs = diffTransitions(before, after).filter((t) => !t.up);
  if (downs.length > 0) {
    store.showNotice(
      downs
        .map((t) => {
          const name = after.find((a) => a.id === t.attributeId)?.name ?? '';
          return `${name} 因衰减阶段下降：${t.fromKey} → ${t.toKey}`;
        })
        .join('；'),
    );
  }
}

export { todayStr };
