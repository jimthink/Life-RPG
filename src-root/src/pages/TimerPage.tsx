// TIMER —— 专注计时器（Persona 重要菜单仪式感视觉）
// 逻辑层不变：时间戳计算有效投入、刷新恢复、暂停不计入。
// 视觉：计时数字为中心、动态克制背景、启动横扫动画、目标达成金色转场。

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Timer as TimerIcon, X } from 'lucide-react';
import { useStore } from '../store/store';
import { AllocationsEditor } from '../components/AllocationsEditor';
import { Btn, Card, Field, Modal, SectionTitle } from '../components/ui';
import {
  clearTimer,
  effectiveMs,
  loadTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  stopTimer,
} from '../lib/timer';
import type { AttributeAllocation, TimerState } from '../types';
import { DEFAULT_ACTIVITY_SUGGESTIONS } from '../lib/defaults';
import { fmtClock, fmtMinutes, toDateStr } from '../lib/dates';
import { minutesToBaseXP100, fmtXP } from '../lib/xp';
import { playPause, playStart, playComplete } from '../audio/sound';

interface ModeDef {
  key: 'short' | 'standard' | 'custom';
  name: string;
  focus: number;
  break_: number;
}

export function TimerPage() {
  const { attributes, settings, activityRecords, createActivity } = useStore();

  // ---- 表单状态（空闲时） ----
  const [activityName, setActivityName] = useState('');
  const [allocations, setAllocations] = useState<AttributeAllocation[]>([]);
  const [customFocus, setCustomFocus] = useState(45);
  const [customBreak, setCustomBreak] = useState(10);
  const [mode, setMode] = useState<ModeDef['key']>('short');

  // ---- 计时状态 ----
  const [timer, setTimer] = useState<TimerState>(() => loadTimer());
  const [now, setNow] = useState(() => Date.now());
  const [endOpen, setEndOpen] = useState(false);
  const [endMinutes, setEndMinutes] = useState(0);
  const [restored, setRestored] = useState(false);
  const alarmFired = useRef(false);

  useEffect(() => {
    const st = loadTimer();
    if (st.phase !== 'idle' && (st.phase === 'running' || st.accumulatedMs > 0)) {
      setRestored(true);
    }
  }, []);

  // 每秒刷新（显示用），有效时间由时间戳计算
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const modeDefs: ModeDef[] = useMemo(
    () => [
      { key: 'short', name: '短时专注', focus: settings.shortFocusMinutes, break_: settings.shortBreakMinutes },
      { key: 'standard', name: '标准专注', focus: settings.standardFocusMinutes, break_: settings.standardBreakMinutes },
      { key: 'custom', name: '自定义', focus: customFocus, break_: customBreak },
    ],
    [settings, customFocus, customBreak],
  );
  const currentMode = modeDefs.find((m) => m.key === mode)!;
  const targetMs = timer.phase === 'idle' ? currentMode.focus * 60_000 : timer.targetMinutes * 60_000;
  const eff = effectiveMs(timer, now);
  const remaining = targetMs - eff;
  const targetReached = timer.phase !== 'idle' && remaining <= 0;

  // 目标达成提醒（仅一次）
  useEffect(() => {
    if (targetReached && !alarmFired.current) {
      alarmFired.current = true;
      if (settings.soundEnabled) playComplete();
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Life RPG', { body: `「${timer.activityName}」专注目标已达成！` });
        }
      } catch {
        /* 通知失败不影响计时 */
      }
    }
    if (!targetReached && timer.phase === 'running') alarmFired.current = false;
  }, [targetReached, timer.phase, timer.activityName, settings.soundEnabled]);

  // 建议活动名：默认属性建议 + 最近使用
  const suggestions = useMemo(() => {
    const set = new Set<string>();
    for (const alloc of allocations) {
      const attr = attributes.find((a) => a.id === alloc.attributeId);
      if (!attr) continue;
      for (const s of DEFAULT_ACTIVITY_SUGGESTIONS[attr.englishName] ?? []) set.add(s);
    }
    for (const r of activityRecords.slice(-30).reverse()) {
      if (set.size >= 16) break;
      set.add(r.activityName);
    }
    return [...set].slice(0, 16);
  }, [allocations, attributes, activityRecords]);

  const previewBase100 = useMemo(() => {
    if (timer.phase !== 'idle') return undefined;
    return minutesToBaseXP100(currentMode.focus, settings.xpMinutesPerXP);
  }, [timer.phase, currentMode.focus, settings.xpMinutesPerXP]);

  // ---- 操作 ----
  const handleStart = () => {
    if (!activityName.trim()) return;
    const state = startTimer({
      activityName: activityName.trim(),
      allocations,
      targetMinutes: currentMode.focus,
      mode: mode,
    });
    setTimer(state);
    setRestored(false);
    alarmFired.current = false;
    setNow(Date.now());
    if (settings.soundEnabled) playStart();
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    } catch {
      /* ignore */
    }
  };

  const handlePause = () => {
    const next = pauseTimer(timer, Date.now());
    setTimer(next);
    if (settings.soundEnabled) playPause();
  };

  const handleResume = () => {
    const next = resumeTimer(timer, Date.now());
    setTimer(next);
    setNow(Date.now());
    if (settings.soundEnabled) playStart();
  };

  const openEnd = () => {
    const mins = Math.round((eff / 60000) * 100) / 100;
    setEndMinutes(mins > 0 ? mins : 0);
    setEndOpen(true);
  };

  const handleEnd = async () => {
    const mins = Math.max(0, endMinutes);
    setEndOpen(false);
    setTimer(stopTimer());
    alarmFired.current = false;
    await createActivity({
      activityName: timer.activityName,
      recordType: 'TIMER',
      activityDate: toDateStr(new Date()),
      actualTimestamp: new Date().toISOString(),
      effectiveMinutes: mins,
      isEstimated: false,
      attributeAllocations: timer.allocations,
      description: '',
      learningNotes: '',
      reflection: '',
      questCompletionId: null,
      createdAt: '',
      updatedAt: '',
    });
  };

  const handleCancel = () => {
    if (window.confirm('确定取消本次计时？取消后不计入任何记录。')) {
      clearTimer();
      setTimer({ ...loadTimer() });
      alarmFired.current = false;
    }
  };

  // ================= 渲染：空闲（准备） =================

  if (timer.phase === 'idle') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <Card className="p-6 relative overflow-hidden" accent>
          <div className="timer-bg-band" />
          <div className="relative">
            <SectionTitle title="FOCUS TIMER" subtitle="专注计时器 — 开始前选择活动与关联属性" />

            {/* 模式选择：游戏化切角 Tab */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              {modeDefs.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setMode(m.key)}
                  className={`px-3 py-3 text-center transition-all ${
                    mode === m.key ? 'game-tab active' : 'game-tab'
                  }`}
                  style={
                    mode === m.key
                      ? undefined
                      : { border: '1px solid var(--color-edge)', background: 'rgba(10,20,36,0.5)' }
                  }
                >
                  <p className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                    {m.name}
                  </p>
                  <p className="text-[11px] text-[color:var(--color-muted)] mt-0.5">
                    专注 {m.focus} 分 · 休息 {m.break_} 分
                  </p>
                </button>
              ))}
            </div>

            {mode === 'custom' && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label="专注时间（分钟）">
                  <input
                    type="number"
                    min={1}
                    className="rpg-input"
                    value={customFocus}
                    onChange={(e) => setCustomFocus(Math.max(1, Number(e.target.value)))}
                  />
                </Field>
                <Field label="休息时间（分钟）">
                  <input
                    type="number"
                    min={1}
                    className="rpg-input"
                    value={customBreak}
                    onChange={(e) => setCustomBreak(Math.max(1, Number(e.target.value)))}
                  />
                </Field>
              </div>
            )}

            <div className="space-y-4">
              <Field label="活动名称 *">
                <input
                  className="rpg-input"
                  placeholder="例如：英语学习 / 健身 / 参观美术馆"
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                />
                {suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => setActivityName(s)}
                        className="text-xs px-2.5 py-1 transition-colors text-[color:var(--color-muted)] hover:text-[color:var(--color-ice)]"
                        style={{
                          border: '1px solid var(--color-edge)',
                          clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)',
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </Field>

              <AllocationsEditor
                allocations={allocations}
                onChange={setAllocations}
                attributes={attributes}
                base100={previewBase100}
                baseLabel={`本次专注 ${currentMode.focus} 分钟的基础 XP`}
              />
            </div>

            <div className="mt-6 flex flex-col items-center gap-2">
              <Btn
                variant="gold"
                className="px-10 py-3 text-base"
                onClick={handleStart}
                disabled={!activityName.trim() || allocations.length === 0}
              >
                <TimerIcon size={18} /> 开始计时
              </Btn>
              <p className="text-[11px] text-[color:var(--color-muted)] text-center">
                开始后请保持浏览器打开。浏览器限制后台运行时，闹钟提醒可能不准时。
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // ================= 渲染：计时中 =================
  return (
    <div className="max-w-xl mx-auto">
      <div
        className="relative overflow-hidden p-6"
        style={{
          background: `linear-gradient(180deg, ${targetReached ? '#181305' : '#0c1830'} 0%, ${
            targetReached ? '#140f04' : '#0a1224'
          } 100%)`,
          border: `1px solid ${targetReached ? 'rgba(217,182,74,0.5)' : 'var(--color-edge)'}`,
          clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)',
          boxShadow: targetReached
            ? '0 0 40px rgba(217,182,74,0.2)'
            : 'inset 0 1px 0 rgba(169,233,255,0.08), 0 10px 30px rgba(0,0,0,0.45)',
          transition: 'background 0.6s, border-color 0.6s, box-shadow 0.6s',
        }}
      >
        <div className="timer-bg-band" />

        {/* 启动横扫 */}
        {timer.phase === 'running' && !targetReached && (
          <div
            key={`sweep-${timer.segmentStart}`}
            className="anim-start-sweep absolute inset-y-0 w-24 pointer-events-none"
            style={{
              left: '10%',
              background: 'linear-gradient(90deg, transparent, rgba(47,212,238,0.16), transparent)',
              transform: 'skewX(-10deg)',
            }}
          />
        )}

        {restored && (
          <div
            className="absolute top-3 left-1/2 -translate-x-1/2 text-[11px] px-2.5 py-1 z-10"
            style={{
              background: 'rgba(47,212,238,0.1)',
              border: '1px solid rgba(47,212,238,0.4)',
              color: 'var(--color-ice)',
              clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)',
            }}
          >
            已恢复未完成的计时
          </div>
        )}

        <div className="relative text-center">
          <p
            className="text-[11px] tracking-[0.4em] font-bold mt-4"
            style={{
              fontFamily: 'var(--font-display)',
              color: timer.phase === 'paused' ? 'var(--color-down)' : targetReached ? 'var(--color-gold)' : 'var(--color-cyan)',
            }}
          >
            {timer.phase === 'paused' ? '■ PAUSED · 已暂停' : targetReached ? '★ TARGET REACHED' : '▶ FOCUSING'}
          </p>

          {/* 计时数字：页面视觉中心 */}
          <div
            className="my-5 font-bold tabular"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(3.6rem, 14vw, 5.2rem)',
              lineHeight: 1.06,
              color: timer.phase === 'paused' ? 'var(--color-muted)' : targetReached ? 'var(--color-gold)' : 'var(--color-ink)',
              animation: timer.phase === 'paused' ? 'none' : targetReached ? 'targetGoldGlow 2.2s ease-in-out infinite' : 'timerGlow 2.6s ease-in-out infinite',
              letterSpacing: '0.02em',
            }}
          >
            {targetReached ? `+${fmtClock(eff - targetMs)}` : fmtClock(Math.abs(remaining))}
          </div>

          <p className="text-xs text-[color:var(--color-muted)]">
            {targetReached
              ? '目标已达成 — 可继续投入，或结束进入结算'
              : `剩余 ${fmtClock(Math.max(0, remaining))} · 目标 ${fmtMinutes(timer.targetMinutes)}`}
          </p>

          {/* 活动与属性 */}
          <div className="my-5">
            <p
              className="text-xl font-bold"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.04em' }}
            >
              {timer.activityName}
            </p>
            <div className="flex justify-center gap-1.5 mt-2.5 flex-wrap">
              {timer.allocations.map((al) => {
                const attr = attributes.find((a) => a.id === al.attributeId);
                if (!attr) return null;
                return (
                  <span
                    key={al.attributeId}
                    className="text-xs px-2.5 py-1"
                    style={{
                      border: `1px solid color-mix(in srgb, ${attr.color} 55%, transparent)`,
                      color: attr.color,
                      background: `color-mix(in srgb, ${attr.color} 12%, transparent)`,
                      clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)',
                    }}
                  >
                    {attr.icon} {attr.name} {al.weight}%
                  </span>
                );
              })}
            </div>
          </div>

          <p className="text-sm text-[color:var(--color-muted)] mb-6">
            有效投入：<b className="tabular text-[color:var(--color-ink)]">{fmtMinutes(eff / 60000)}</b>
            <span className="text-[11px] ml-2">（暂停不计入）</span>
          </p>

          <div className="flex justify-center gap-3">
            {timer.phase === 'running' ? (
              <Btn onClick={handlePause} className="px-7">
                <Pause size={16} /> 暂停
              </Btn>
            ) : (
              <Btn onClick={handleResume} className="px-7" variant="gold">
                <Play size={16} /> 继续
              </Btn>
            )}
            <Btn onClick={openEnd} className="px-7" variant={targetReached ? 'gold' : 'ghost'}>
              <Square size={16} /> 结束
            </Btn>
            <Btn onClick={handleCancel} variant="danger" className="px-7">
              <X size={16} /> 取消
            </Btn>
          </div>
        </div>
      </div>

      {/* 结束确认：确认实际有效投入时间 */}
      <Modal open={endOpen} onClose={() => setEndOpen(false)} title="结束活动 — 确认有效投入时间">
        <p className="text-sm text-[color:var(--color-muted)] mb-3">
          根据时间戳计算的有效投入时间（已扣除暂停）。可手动调整后确认结算。
        </p>
        <Field label="有效投入时间（分钟）">
          <input
            type="number"
            min={0}
            step={0.25}
            className="rpg-input"
            value={endMinutes}
            onChange={(e) => setEndMinutes(Math.max(0, Number(e.target.value)))}
          />
        </Field>
        {endMinutes > 0 && (
          <p className="text-xs mt-2 text-[color:var(--color-up)]">
            预计基础 XP：
            {fmtXP(minutesToBaseXP100(endMinutes, settings.xpMinutesPerXP))} XP
            {timer.allocations.length > 0 &&
              ` · 合计 ${fmtXP(
                timer.allocations.reduce(
                  (s, al) =>
                    s +
                    Math.round(
                      ((endMinutes * 100) / settings.xpMinutesPerXP) * (al.weight / 100),
                    ),
                  0,
                ),
              )} 属性 XP`}
          </p>
        )}
        <div className="flex justify-end gap-2 mt-5">
          <Btn variant="ghost" onClick={() => setEndOpen(false)}>
            返回计时
          </Btn>
          <Btn variant="gold" onClick={handleEnd}>
            确认结算
          </Btn>
        </div>
      </Modal>
    </div>
  );
}
