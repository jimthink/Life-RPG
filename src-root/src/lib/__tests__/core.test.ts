// ============================================================
// 核心逻辑单元测试 —— 对应 PRD 第二十二部分验收标准
// 覆盖：时间XP（测试1/2）、多属性权重（测试3/4/6）、阶段（测试5）、
//       衰减（测试7/8/9）、幂等性、休息模式、零下限。
// ============================================================

import { describe, expect, it } from 'vitest';
import {
  computeAllocationXP,
  minutesToBaseXP100,
  stageOf,
  sumAllocationXP,
  xpToNextStage,
  XP_SCALE,
} from '../xp';
import { computeDecaySchedule, DECAY_AMOUNT100 } from '../decay';
import type { AttributeAllocation } from '../../types';

const H = 3_600_000;
const alloc = (attributeId: number, weight: number): AttributeAllocation => ({ attributeId, weight });

describe('时间经验兑换（PRD 测试1/2）', () => {
  it('60分钟英语学习 → 2 XP', () => {
    expect(minutesToBaseXP100(60, 30)).toBe(2 * XP_SCALE);
  });
  it('15分钟 → 0.5 XP（不足30分钟按比例获得，不向下取整）', () => {
    expect(minutesToBaseXP100(15, 30)).toBe(50);
  });
  it('比例计算：30/45/90/120分钟', () => {
    expect(minutesToBaseXP100(30, 30)).toBe(100);
    expect(minutesToBaseXP100(45, 30)).toBe(150);
    expect(minutesToBaseXP100(90, 30)).toBe(300);
    expect(minutesToBaseXP100(120, 30)).toBe(400);
  });
  it('小数 XP 精确到小数点后两位', () => {
    expect(minutesToBaseXP100(16, 30)).toBe(53); // 0.53 XP
    expect(minutesToBaseXP100(45.5, 30)).toBe(152); // 1.52 XP
  });
  it('0分钟或无效输入 → 0 XP', () => {
    expect(minutesToBaseXP100(0, 30)).toBe(0);
    expect(minutesToBaseXP100(-5, 30)).toBe(0);
  });
});

describe('多属性权重（PRD 测试3/4/6）', () => {
  it('测试3：美术馆60分钟，审美100/学识50/创造力25/勇气10', () => {
    const base = minutesToBaseXP100(60, 30);
    const allocs = [alloc(1, 100), alloc(2, 50), alloc(3, 25), alloc(4, 10)];
    const m = computeAllocationXP(base, allocs);
    expect(m.get(1)).toBe(200); // 审美 +2
    expect(m.get(2)).toBe(100); // 学识 +1
    expect(m.get(3)).toBe(50); // 创造力 +0.5
    expect(m.get(4)).toBe(20); // 勇气 +0.2
    expect(sumAllocationXP(base, allocs)).toBe(370); // 总计 3.70 属性 XP
  });
  it('测试4：摄影60分钟，审美75/创造力35/学识12.5', () => {
    const base = minutesToBaseXP100(60, 30);
    const allocs = [alloc(1, 75), alloc(2, 35), alloc(3, 12.5)];
    const m = computeAllocationXP(base, allocs);
    expect(m.get(1)).toBe(150); // +1.5
    expect(m.get(2)).toBe(70); // +0.7
    expect(m.get(3)).toBe(25); // +0.25
    expect(sumAllocationXP(base, allocs)).toBe(245); // 总计 2.45
  });
  it('测试6：中等难度挑战 2 XP，勇气100/魅力50/学识25', () => {
    const base = 2 * XP_SCALE;
    const allocs = [alloc(1, 100), alloc(2, 50), alloc(3, 25)];
    const m = computeAllocationXP(base, allocs);
    expect(m.get(1)).toBe(200);
    expect(m.get(2)).toBe(100);
    expect(m.get(3)).toBe(50);
  });
  it('多个属性可同时获得100%完整经验', () => {
    const m = computeAllocationXP(200, [alloc(1, 100), alloc(2, 100)]);
    expect(m.get(1)).toBe(200);
    expect(m.get(2)).toBe(200);
  });
  it('权重为0或负数不产生经验', () => {
    const m = computeAllocationXP(200, [alloc(1, 0), alloc(2, -10)]);
    expect(m.size).toBe(0);
  });
});

describe('能力阶段（PRD 测试5）', () => {
  it('19.5 → E 阶段；获得1 XP后 20.5 → D 阶段', () => {
    expect(stageOf(1950).key).toBe('E');
    expect(stageOf(2050).key).toBe('D');
  });
  it('每阶段固定20 XP门槛（不使用递增公式）', () => {
    expect(stageOf(0).key).toBe('E');
    expect(stageOf(2000).key).toBe('D');
    expect(stageOf(4000).key).toBe('C');
    expect(stageOf(6000).key).toBe('B');
    expect(stageOf(8000).key).toBe('A');
    expect(stageOf(10000).key).toBe('S');
  });
  it('超过100 XP仍显示S阶段', () => {
    expect(stageOf(20000).key).toBe('S');
    expect(stageOf(999999).key).toBe('S');
  });
  it('距下一阶段XP计算', () => {
    expect(xpToNextStage(1950)).toBe(50);
    expect(xpToNextStage(0)).toBe(2000);
    expect(xpToNextStage(9999)).toBe(1);
    expect(xpToNextStage(15000)).toBeNull();
  });
  it('衰减导致跨门槛自动降级', () => {
    expect(stageOf(2050 - 100).key).toBe('E');
  });
});

describe('XP衰减（PRD 测试7/8/9）', () => {
  it('活动后48小时保护期，72小时首次扣除，之后每24小时一次（测试7）', () => {
    const t0 = Date.UTC(2026, 11, 1, 2, 0, 0); // 12月1日 10:00 (UTC+8)
    const now = t0 + 7 * 24 * H + 10 * H;
    const s = computeDecaySchedule([{ time: t0, amount100: 100000 }], [], now);
    expect(s.map((d) => d.time)).toEqual([
      t0 + 72 * H,
      t0 + 96 * H,
      t0 + 120 * H,
      t0 + 144 * H,
      t0 + 168 * H,
    ]);
    expect(s.every((d) => d.amount100 === DECAY_AMOUNT100)).toBe(true);
  });
  it('48小时保护期内无任何扣除', () => {
    const t0 = 0;
    expect(computeDecaySchedule([{ time: t0, amount100: 200 }], [], t0 + 48 * H)).toEqual([]);
  });
  it('测试8：任意连续7天最多衰减5 XP，滚动窗口，不欠扣', () => {
    const t0 = 0;
    const now = t0 + 30 * 24 * H;
    const s = computeDecaySchedule([{ time: t0, amount100: 100000 }], [], now);
    // 任意 7 天滚动窗口（半开区间 (d-7天, d]）内 ≤ 5 次
    for (let i = 0; i < s.length; i++) {
      let cnt = 1;
      for (let j = i - 1; j >= 0 && s[i].time - s[j].time < 7 * 24 * H; j--) cnt++;
      expect(cnt).toBeLessThanOrEqual(5);
    }
    // 稳态 = 每 7 天恰好 5 次（扣 5 天、跳 2 天，等窗口滑出后继续）。
    // 30 天：首块 5 次（72h~168h）+ 240h~720h 三个完整周期各 5 次 = 20
    expect(s.length).toBe(20);
  });
  it('测试9：历史补录按活动实际时间计算衰减，而非录入时间', () => {
    const activity = Date.UTC(2026, 11, 3, 2, 0, 0); // 活动：12月3日 10:00
    const recorded = Date.UTC(2026, 11, 6, 4, 0, 0); // 录入：12月6日 12:00
    const now = Date.UTC(2026, 11, 10, 4, 0, 0);
    const s = computeDecaySchedule([{ time: activity, amount100: 200 }], [], now);
    expect(s[0].time).toBe(activity + 72 * H); // 首次扣除 = 12月6日 10:00
    expect(s[0].time).not.toBe(recorded + 72 * H);
  });
  it('新活动重置保护期：取消未发生的扣除，保留已发生的扣除', () => {
    const t0 = 0;
    const t1 = 80 * H;
    const s = computeDecaySchedule(
      [
        { time: t0, amount100: 200 },
        { time: t1, amount100: 200 },
      ],
      [],
      t1 + 100 * H,
    );
    expect(s).toContainEqual({ time: 72 * H, amount100: -100 }); // t1 之前已发生
    expect(s).toContainEqual({ time: t1 + 72 * H, amount100: -100 }); // 重新保护后
    expect(s.filter((d) => d.time > t1 && d.time < t1 + 72 * H)).toEqual([]); // 保护期内无
    expect(s.filter((d) => d.time > 72 * H && d.time < t1)).toEqual([]); // 被取消的96h扣除
  });
  it('休息模式：暂停期间不产生扣除，结束后重新开始48小时保护', () => {
    const t0 = 0;
    const pause = { start: 24 * H, end: 200 * H };
    const now = 400 * H;
    const s = computeDecaySchedule([{ time: t0, amount100: 500 }], [pause], now);
    expect(s.every((d) => d.time < pause.start || d.time >= pause.end)).toBe(true);
    expect(s[0].time).toBe(pause.end + 72 * H); // 结束后重新保护
  });
  it('衰减关闭（无限暂停）→ 永不扣除', () => {
    const s = computeDecaySchedule(
      [{ time: 0, amount100: 500 }],
      [{ start: 10 * H, end: null }],
      1000 * H,
    );
    expect(s).toEqual([]);
  });
  it('当前XP为0时不再扣除，且后续不补扣', () => {
    // 获得1.5 XP：72h扣1次（剩0.5），96h扣1次（到0），之后停止
    const s = computeDecaySchedule([{ time: 0, amount100: 150 }], [], 400 * H);
    expect(s.length).toBe(2);
  });
  it('幂等：同一输入两次计算结果完全一致', () => {
    const gains = [
      { time: 0, amount100: 300 },
      { time: 90 * H, amount100: 300 },
    ];
    const pauses = [{ start: 50 * H, end: 180 * H }];
    const a = computeDecaySchedule(gains, pauses, 300 * H);
    const b = computeDecaySchedule(gains, pauses, 300 * H);
    expect(a).toEqual(b);
  });
  it('暂停区间合并：重叠/嵌套区间', () => {
    const t0 = 0;
    const pauses = [
      { start: 20 * H, end: 100 * H },
      { start: 60 * H, end: 80 * H }, // 嵌套
      { start: 90 * H, end: 150 * H }, // 重叠延伸
    ];
    const s = computeDecaySchedule([{ time: t0, amount100: 1000 }], pauses, 400 * H);
    expect(s.every((d) => d.time < 20 * H || d.time >= 150 * H)).toBe(true);
    expect(s[0].time).toBe(150 * H + 72 * H);
  });
});
