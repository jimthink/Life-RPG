// ============================================================
// 专注计时器 —— 基于时间戳计算有效投入时间（不依赖每秒递减计数器）。
// 页面刷新 / 浏览器关闭重开后自动恢复未完成的计时。
// 浏览器限制后台运行时闹钟可能不准时，界面会明确提示。
// ============================================================

import type { AttributeAllocation, TimerState } from '../types';

const KEY = 'liferpg.timer.v1';

export const IDLE_STATE: TimerState = {
  phase: 'idle',
  accumulatedMs: 0,
  segmentStart: null,
  pausedAt: null,
  activityName: '',
  allocations: [],
  targetMinutes: 25,
  mode: 'short',
  startedAtTotal: 0,
};

export function loadTimer(): TimerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...IDLE_STATE };
    const parsed = JSON.parse(raw) as TimerState;
    if (
      parsed.phase !== 'running' &&
      parsed.phase !== 'paused' &&
      parsed.phase !== 'idle'
    ) {
      return { ...IDLE_STATE };
    }
    if (parsed.phase === 'running' && typeof parsed.segmentStart === 'number') {
      // 刷新恢复：运行段持续有效（时间戳计算）
      return parsed;
    }
    if (parsed.phase === 'paused' && typeof parsed.accumulatedMs === 'number') {
      return parsed;
    }
    return { ...IDLE_STATE };
  } catch {
    return { ...IDLE_STATE };
  }
}

export function saveTimer(state: TimerState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 存储失败不影响计时功能 */
  }
}

export function clearTimer(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** 有效投入毫秒数（含当前运行段，按时间戳计算） */
export function effectiveMs(state: TimerState, now: number): number {
  if (state.phase === 'running' && state.segmentStart !== null) {
    return state.accumulatedMs + (now - state.segmentStart);
  }
  return state.accumulatedMs;
}

export function startTimer(input: {
  activityName: string;
  allocations: AttributeAllocation[];
  targetMinutes: number;
  mode: 'short' | 'standard' | 'custom';
}): TimerState {
  const now = Date.now();
  const state: TimerState = {
    phase: 'running',
    accumulatedMs: 0,
    segmentStart: now,
    pausedAt: null,
    activityName: input.activityName,
    allocations: input.allocations,
    targetMinutes: input.targetMinutes,
    mode: input.mode,
    startedAtTotal: now,
  };
  saveTimer(state);
  return state;
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  if (state.phase !== 'running' || state.segmentStart === null) return state;
  const next: TimerState = {
    ...state,
    accumulatedMs: state.accumulatedMs + (now - state.segmentStart),
    segmentStart: null,
    pausedAt: now,
    phase: 'paused',
  };
  saveTimer(next);
  return next;
}

export function resumeTimer(state: TimerState, now: number): TimerState {
  if (state.phase !== 'paused') return state;
  const next: TimerState = {
    ...state,
    segmentStart: now,
    pausedAt: null,
    phase: 'running',
  };
  saveTimer(next);
  return next;
}

export function stopTimer(): TimerState {
  clearTimer();
  return { ...IDLE_STATE };
}
