// ============================================================
// 统一的 XP 计算模块 —— 全应用唯一的经验计算入口。
// 计时活动、事后补录、挑战任务、成就奖励都必须调用本模块。
//
// 存储约定：XP 以“百分之一 XP”整数（XP100）存储，1 XP = 100。
// 禁止向下取整造成经验损失；小数 XP 精确到小数点后两位。
// ============================================================

import type { AttributeAllocation, Difficulty, XP100 } from '../types';

/** 1 XP = 100（百分之一单位） */
export const XP_SCALE = 100;

/** 每提升一个阶段固定需要的 XP（不使用递增式公式） */
export const STAGE_XP = 20;
export const STAGE_XP100 = STAGE_XP * XP_SCALE;

export const XP_TO_100 = (xp: number): XP100 => Math.round(xp * XP_SCALE);
export const XP100_TO_XP = (xp100: XP100): number => xp100 / XP_SCALE;

/**
 * 有效投入分钟数 → 基础 XP（百分之一整数）。
 * 基础规则：每 30 分钟 = 1 XP，比例计算，不足 30 分钟也可获得比例经验。
 * @param minutes 有效投入分钟数（可为小数）
 * @param minutesPerXP 每多少分钟 = 1 XP（设置中可调整，默认 30）
 */
export function minutesToBaseXP100(minutes: number, minutesPerXP: number): XP100 {
  if (minutes <= 0 || minutesPerXP <= 0) return 0;
  return Math.round((minutes * XP_SCALE) / minutesPerXP);
}

/**
 * 基础 XP × 属性权重 → 该属性获得的 XP（百分之一整数）。
 * 各属性独立获得对应权重的经验，不需要把基础 XP 拆分成几份。
 */
export function applyWeight(base100: XP100, weightPercent: number): XP100 {
  if (base100 <= 0 || weightPercent <= 0) return 0;
  return Math.round((base100 * weightPercent) / 100);
}

/**
 * 计算一项活动/任务的所有属性 XP。
 * 返回 Map<attributeId, XP100>。
 * @param base100 基础 XP（百分之一整数）
 */
export function computeAllocationXP(
  base100: XP100,
  allocations: AttributeAllocation[],
): Map<number, XP100> {
  const result = new Map<number, XP100>();
  for (const alloc of allocations) {
    if (!alloc || alloc.weight <= 0) continue;
    const amount = applyWeight(base100, alloc.weight);
    if (amount > 0) result.set(alloc.attributeId, amount);
  }
  return result;
}

/** 分配列表的总 XP（百分之一） */
export function sumAllocationXP(base100: XP100, allocations: AttributeAllocation[]): XP100 {
  let total = 0;
  for (const [, v] of computeAllocationXP(base100, allocations)) total += v;
  return total;
}

// ------------------------------------------------------------
// 能力阶段系统：直接根据当前 XP 计算，每阶段固定 20 XP。
// ------------------------------------------------------------

export interface StageInfo {
  index: number;
  key: 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
  label: string;
}

export const STAGES: StageInfo[] = [
  { index: 0, key: 'E', label: '初始' },
  { index: 1, key: 'D', label: '入门' },
  { index: 2, key: 'C', label: '基础' },
  { index: 3, key: 'B', label: '良好' },
  { index: 4, key: 'A', label: '优秀' },
  { index: 5, key: 'S', label: '巅峰' },
];

/** 当前 XP（百分之一）→ 能力阶段 */
export function stageOf(currentXP100: XP100): StageInfo {
  const i = Math.min(STAGES.length - 1, Math.max(0, Math.floor(currentXP100 / STAGE_XP100)));
  return STAGES[i];
}

/** 阶段内进度 0..1（S 阶段恒为 1） */
export function stageProgress(currentXP100: XP100): number {
  if (currentXP100 >= STAGE_XP100 * (STAGES.length - 1)) return 1;
  if (currentXP100 <= 0) return 0;
  return (currentXP100 % STAGE_XP100) / STAGE_XP100;
}

/** 距下一阶段还需要的 XP（百分之一）；S 阶段返回 null */
export function xpToNextStage(currentXP100: XP100): XP100 | null {
  if (currentXP100 >= STAGE_XP100 * (STAGES.length - 1)) return null;
  return STAGE_XP100 - (currentXP100 % STAGE_XP100);
}

/** 格式化：百分之一整数 → "2.00" / "0.50" 字符串 */
export function fmtXP(xp100: XP100): string {
  return (xp100 / XP_SCALE).toFixed(2);
}

/** 带正负号的格式化，如 "+2.00" / "-1.00" */
export function fmtXPSigned(xp100: XP100): string {
  const s = fmtXP(Math.abs(xp100));
  return xp100 > 0 ? `+${s}` : xp100 < 0 ? `-${s}` : `+0.00`;
}

// ------------------------------------------------------------
// 默认权重分配：第一项 100%，第二项 50%，第三项及之后 25%。
// 仅在创建时自动填入，用户可修改。
// ------------------------------------------------------------

export function defaultWeightForPosition(position: number): number {
  if (position === 0) return 100;
  if (position === 1) return 50;
  return 25;
}

// ------------------------------------------------------------
// 挑战难度默认基础奖励（用户可修改单个任务）
// ------------------------------------------------------------

export const DEFAULT_REWARDS: Record<Difficulty, number> = {
  普通: 1,
  中等: 2,
  高难: 3,
  重大成就: 5,
};
