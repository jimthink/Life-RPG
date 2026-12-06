// ============================================================
// XP 衰减引擎（纯函数，无副作用，可完全重算）
//
// 规则（对应 PRD 第六部分）：
// 1. 每次正向 XP 事件（活动/挑战，权重>0 且获得 >0 XP）后 48 小时为保护期；
//    再经过完整 24 小时后第一次扣除，即事件后 72 小时首次扣 1 XP，此后每 24 小时扣 1 XP。
// 2. 任意连续 7 天窗口内最多扣 5 XP；超出直接跳过，不累计欠扣、不延迟补扣。
// 3. 当前 XP 为 0 时不继续扣除，不允许负数。
// 4. 暂停区间（关闭衰减 / 休息模式）内不产生扣除；暂停结束重新开始 48 小时保护期。
// 5. 新的正向 XP 事件会取消尚未发生的扣除计划，重新开始保护期。
// 6. 已发生的扣除是历史事实，重算时按确定性时间轴恢复，保证幂等（不重复扣除）。
//
// 实现方式：确定性时间轴模拟。给定完整的“获得事件 + 暂停区间”历史，
// 计算出的扣除计划完全一致，可用于历史补录后的全量重算。
// ============================================================

export interface GainEvent {
  /** 实际发生时间戳（ms） */
  time: number;
  /** 获得 XP（百分之一整数，>0） */
  amount100: number;
}

export interface PauseRange {
  start: number;
  /** null 表示至今仍暂停 */
  end: number | null;
}

export interface DecayEvent {
  /** 扣除发生的确定时间（ms） */
  time: number;
  /** 恒为 -100（-1 XP） */
  amount100: number;
}

export const DECAY_AMOUNT100 = -100; // 每次扣除 1 XP

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** 首次扣除 = 活动后 72 小时（48 小时保护期 + 24 小时） */
const FIRST_DEDUCTION_DELAY = 72 * HOUR;
const DEDUCTION_INTERVAL = DAY;
/** 滚动 7 天窗口 */
const WINDOW_MS = 7 * DAY;
/** 7 天内最多扣除次数 */
const WINDOW_CAP = 5;

/** 合并重叠的暂停区间（多来源：衰减关闭 + 休息模式） */
export function mergePauses(ranges: PauseRange[]): PauseRange[] {
  const sorted = [...ranges]
    .filter((r) => r.end === null || r.end > r.start)
    .sort((a, b) => a.start - b.start);
  const merged: PauseRange[] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && (last.end === null || r.start <= last.end)) {
      if (last.end === null) continue; // 完全处于无限暂停中
      if (r.end === null || r.end > last.end) last.end = r.end; // 延伸
    } else {
      merged.push({ start: r.start, end: r.end });
    }
  }
  return merged;
}

type TimelineEvent =
  | { t: number; kind: 'gain'; amount100: number }
  | { t: number; kind: 'pauseStart'; end: number | null }
  | { t: number; kind: 'pauseEnd' };

/**
 * 计算某属性的衰减扣除计划（截至 now 时刻、已经发生的所有扣除）。
 * 结果按时间升序。相同输入必然产生相同输出（幂等）。
 */
export function computeDecaySchedule(
  gains: GainEvent[],
  pauses: PauseRange[],
  now: number,
): DecayEvent[] {
  const out: DecayEvent[] = [];
  const merged = mergePauses(pauses);

  // 构建事件时间轴
  const evs: TimelineEvent[] = [];
  for (const g of gains) {
    if (g.amount100 > 0) evs.push({ t: g.time, kind: 'gain', amount100: g.amount100 });
  }
  for (const p of merged) {
    evs.push({ t: p.start, kind: 'pauseStart', end: p.end });
    if (p.end !== null) evs.push({ t: p.end, kind: 'pauseEnd' });
  }
  evs.sort((a, b) => a.t - b.t);

  // 模拟状态
  let balance = 0; // 当前 XP（只用于判断是否为 0）
  let inPause = false;
  let candidates: number[] = []; // 待处理的扣除时间（升序，恒在暂停区间之外）
  const emitted: number[] = []; // 已发出的扣除时间（用于滚动 7 天上限）

  const replaceCandidates = (anchor: number) => {
    // 暂停中不生成扣除计划；暂停结束事件会重新锚定
    if (inPause) {
      candidates = [];
      return;
    }
    candidates = [anchor + FIRST_DEDUCTION_DELAY];
  };

  /** 处理所有早于 t 且不晚于 now 的候选扣除 */
  const processCandidatesBefore = (t: number) => {
    while (candidates.length > 0 && candidates[0] < t && candidates[0] <= now) {
      const c = candidates.shift()!;
      // 1) 当前 XP 为 0 不继续扣除
      if (balance <= 0) {
        candidates.unshift(c + DEDUCTION_INTERVAL);
        break; // balance 不会再变化（时间轴内不再有 gain 先于下一候选），后续候选全部跳过即可退出
      }
      // 2) 滚动 7 天窗口上限
      const windowStart = c - WINDOW_MS;
      while (emitted.length > 0 && emitted[0] <= windowStart) emitted.shift();
      if (emitted.length >= WINDOW_CAP) {
        // 超出上限：本次跳过，不欠扣
        candidates.unshift(c + DEDUCTION_INTERVAL);
        continue;
      }
      // 3) 正常扣除
      out.push({ time: c, amount100: DECAY_AMOUNT100 });
      balance += DECAY_AMOUNT100;
      emitted.push(c);
      candidates.unshift(c + DEDUCTION_INTERVAL);
    }
  };

  for (const ev of evs) {
    if (ev.t > now) break;
    processCandidatesBefore(ev.t);
    switch (ev.kind) {
      case 'gain':
        balance += ev.amount100;
        replaceCandidates(ev.t); // 新活动取消未发生的扣除，重新开始保护期
        break;
      case 'pauseStart':
        inPause = true;
        candidates = []; // 暂停取消未发生的扣除
        break;
      case 'pauseEnd':
        inPause = false;
        replaceCandidates(ev.t); // 结束暂停，重新开始 48 小时保护期
        break;
    }
  }
  // 处理时间轴之后、截至 now 的剩余候选
  processCandidatesBefore(Number.POSITIVE_INFINITY);

  // 去掉可能超出 now 的候选（处理循环内已用 <= now 约束，这里防御性过滤）
  return out.filter((d) => d.time <= now).sort((a, b) => a.time - b.time);
}

/**
 * 计算“若无干预，现在应已发生”的衰减扣除是否包含某个时间点。
 * 供测试与展示使用。
 */
export function decayKey(attributeId: number, time: number): string {
  return `decay:${attributeId}:${time}`;
}
