// 成就定义（固定集合，解锁状态存于数据库）。
// 每个成就可配置奖励：基础 XP × 属性权重（与活动/挑战完全相同的权重系统）。
// 成就奖励不重置衰减计时（衰减只由计时/补录/挑战重置，见 PRD 6.2）。

import type {
  ActivityRecord,
  AppSettings,
  Attribute,
  Challenge,
  QuestCompletion,
} from '../types';
import { XP_SCALE } from './xp';

export interface AchievementCtx {
  attributes: Attribute[];
  records: ActivityRecord[];
  completions: QuestCompletion[];
  challenges: Challenge[];
  settings: AppSettings;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  /** 奖励：基础 XP 数值（如 2 = 2 XP） */
  baseRewardXP: number;
  /** 奖励分配：默认属性英文名 → 权重（百分比）。默认属性不可删除，故可按英文名查找。 */
  rewards: Array<{ englishName: string; weight: number }>;
  /** 是否已满足解锁条件 */
  condition: (ctx: AchievementCtx) => boolean;
}

/** 计算属性权重分配（解决默认属性英文名 → 当前属性 id） */
export function resolveRewardAllocations(
  def: AchievementDef,
  attributes: Attribute[],
): Array<{ attributeId: number; weight: number }> {
  const out: Array<{ attributeId: number; weight: number }> = [];
  for (const r of def.rewards) {
    const attr = attributes.find((a) => a.englishName === r.englishName && a.isActive);
    if (attr && attr.id !== undefined) out.push({ attributeId: attr.id, weight: r.weight });
  }
  return out;
}

const XP = (n: number) => Math.round(n * XP_SCALE);

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-step',
    name: 'FIRST STEP',
    description: '第一次完成计时任务',
    icon: '🎯',
    baseRewardXP: 1,
    rewards: [{ englishName: 'Knowledge', weight: 100 }],
    condition: (ctx) => ctx.records.some((r) => r.recordType === 'TIMER'),
  },
  {
    id: 'first-quest',
    name: 'FIRST QUEST',
    description: '完成第一个挑战任务',
    icon: '📜',
    baseRewardXP: 1,
    rewards: [{ englishName: 'Courage', weight: 100 }],
    condition: (ctx) => ctx.completions.length >= 1,
  },
  {
    id: 'learning-master',
    name: 'LEARNING MASTER',
    description: '学识历史累计获得 100 XP',
    icon: '📘',
    baseRewardXP: 2,
    rewards: [{ englishName: 'Knowledge', weight: 100 }],
    condition: (ctx) =>
      (ctx.attributes.find((a) => a.englishName === 'Knowledge')?.totalEarnedXP ?? 0) >= XP(100),
  },
  {
    id: 'body-builder',
    name: 'BODY BUILDER',
    description: '完成 30 次训练活动',
    icon: '💪',
    baseRewardXP: 2,
    rewards: [{ englishName: 'Charisma', weight: 100 }],
    condition: (ctx) => {
      const charisma = ctx.attributes.find((a) => a.englishName === 'Charisma');
      if (!charisma || charisma.id === undefined) return false;
      return (
        ctx.records.filter(
          (r) =>
            r.effectiveMinutes > 0 &&
            r.attributeAllocations.some((al) => al.attributeId === charisma.id && al.weight > 0),
        ).length >= 30
      );
    },
  },
  {
    id: 'brave-heart',
    name: 'BRAVE HEART',
    description: '完成 10 次勇气挑战',
    icon: '❤️‍🔥',
    baseRewardXP: 2,
    rewards: [{ englishName: 'Courage', weight: 100 }],
    condition: (ctx) => {
      const courage = ctx.attributes.find((a) => a.englishName === 'Courage');
      if (!courage || courage.id === undefined) return false;
      const courageChallenges = new Set(
        ctx.challenges
          .filter((c) =>
            c.attributeAllocations.some((al) => al.attributeId === courage.id && al.weight > 0),
          )
          .map((c) => c.id),
      );
      return ctx.completions.filter((q) => courageChallenges.has(q.challengeId)).length >= 10;
    },
  },
  {
    id: 'creator',
    name: 'CREATOR',
    description: '完成 10 个原创作品',
    icon: '🎨',
    baseRewardXP: 2,
    rewards: [{ englishName: 'Creativity', weight: 100 }],
    condition: (ctx) => {
      const creativity = ctx.attributes.find((a) => a.englishName === 'Creativity');
      if (!creativity || creativity.id === undefined) return false;
      return (
        ctx.records.filter(
          (r) =>
            r.effectiveMinutes > 0 &&
            r.attributeAllocations.some((al) => al.attributeId === creativity.id && al.weight > 0),
        ).length >= 10
      );
    },
  },
  {
    id: 'hours-100',
    name: '100 HOURS',
    description: '累计有效投入 100 小时',
    icon: '⏳',
    baseRewardXP: 1,
    rewards: [
      { englishName: 'Knowledge', weight: 100 },
      { englishName: 'Charisma', weight: 100 },
      { englishName: 'Courage', weight: 100 },
      { englishName: 'Creativity', weight: 100 },
      { englishName: 'Aesthetics', weight: 100 },
    ],
    condition: (ctx) => ctx.records.reduce((sum, r) => sum + r.effectiveMinutes, 0) >= 6000,
  },
];
