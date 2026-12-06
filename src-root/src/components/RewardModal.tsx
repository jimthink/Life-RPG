// ============================================================
// 奖励弹窗 —— P5R 高冲击风格（原创表达，非游戏素材）
// 流程（业务与音效逻辑不变，纯视觉改造）：
//   0 黑幕 + 红色斜杠横扫 + 爆发标题「QUEST COMPLETED」
//   1 白底高对比结算面板切入（活动名/难度/投入时间）
//   2 XP 数字从 0 动态增加 + 经验粒子
//   3 多属性 XP 依次展示
//   4 阶段变化：LEVEL UP / LEVEL DOWN 冲击横幅；成就独立特效
//   5 完整结算 + 关闭
// 支持跳过动画；动画绝不阻塞数据保存（数据在弹窗出现前已落库）。
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore } from '../store/store';
import { fmtXP } from '../lib/xp';
import {
  playAchievement,
  playComplete,
  playLevelDown,
  playLevelUp,
  playXP,
} from '../audio/sound';

/** 数字滚动 */
function useCountUp(target: number, start: boolean, duration = 900): number {
  const [value, setValue] = useState(0);
  const raf = useRef<number>(0);
  useEffect(() => {
    if (!start) {
      setValue(0);
      return;
    }
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [start, target, duration]);
  return value;
}

const PARTICLES = Array.from({ length: 16 }, (_, i) => ({
  left: 18 + ((i * 41) % 62),
  top: 26 + ((i * 29) % 42),
  px: -80 + ((i * 29) % 160),
  py: -150 + ((i * 47) % 40),
  delay: (i % 5) * 0.09,
}));

/** P5 锯齿斜切多边形（原创几何形状） */
const JAGGED = 'polygon(10px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)';
const JAGGED_REV = 'polygon(0 0, 100% 0, 100% 100%, 12px 100%, 0 calc(100% - 14px))';

export function RewardModal() {
  const reward = useStore((s) => s.reward);
  const setReward = useStore((s) => s.setReward);
  const settings = useStore((s) => s.settings);
  const attributes = useStore((s) => s.attributes);

  const [stage, setStage] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const payload = reward;

  const totalXP100 = useMemo(
    () => (payload ? payload.gains.reduce((s, g) => s + g.amount100, 0) : 0),
    [payload],
  );

  // 阶段推进时间表（与音效绑定，逻辑同旧版）
  useEffect(() => {
    if (!payload) {
      setStage(0);
      setSkipped(false);
      return;
    }
    setStage(0);
    setSkipped(false);
    const gains = payload.gains.length;
    const transitions = payload.transitions.length;
    const achievements = payload.unlockedAchievements.length;

    const s = (at: number, st: number) => {
      const id = setTimeout(() => setStage(st), at);
      timers.current.push(id);
    };
    // 时间轴：1 面板 / 2 XP计数 / 3 属性行 / 4 阶段与成就 / 5 完成
    const t3 = 2600;
    const t4 = t3 + 900 + Math.min(gains, 6) * 260;
    const t5 = t4 + 700 + transitions * 480 + achievements * 380;

    s(1500, 1);
    s(1700, 2);
    s(t3, 3);
    s(t4, 4);
    s(t5, 5);

    // 音效（与动画分离；动画关闭时只播放基础音效）
    const sound = (fn: () => void, at: number) => {
      const id = setTimeout(fn, at);
      timers.current.push(id);
    };
    if (settings.soundEnabled) {
      if (payload.kind === 'ACHIEVEMENT') sound(() => playAchievement(), 100);
      else sound(() => playComplete(), 100);
      if (settings.animationsEnabled) {
        payload.gains.slice(0, 8).forEach((_, i) => sound(() => playXP(), t3 + i * 260));
        payload.transitions.forEach((tr, i) =>
          sound(() => (tr.up ? playLevelUp() : playLevelDown()), t4 + i * 480),
        );
        payload.unlockedAchievements.forEach((_, i) => sound(() => playAchievement(), t4 + i * 380));
      } else {
        sound(() => playXP(), 700);
        if (payload.transitions.some((t) => t.up)) sound(() => playLevelUp(), 1000);
        if (payload.unlockedAchievements.length > 0) sound(() => playAchievement(), 1200);
      }
    }
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [payload, settings.soundEnabled, settings.animationsEnabled]);

  if (!payload) return null;

  const animated = settings.animationsEnabled && !skipped;
  const showAll = !animated;
  const effStage = showAll ? 5 : stage;

  const heading =
    payload.kind === 'ACHIEVEMENT'
      ? 'ACHIEVEMENT UNLOCKED'
      : payload.kind === 'QUEST'
        ? 'QUEST COMPLETED'
        : 'ACTIVITY COMPLETED';

  const attrName = (id: number) => attributes.find((a) => a.id === id);

  const close = () => setReward(null);
  const skip = () => setSkipped(true);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      style={{ backgroundColor: '#000000' }}
      onClick={close}
    >
      {/* ===== 红斜杠横扫（开场） ===== */}
      {effStage < 1 && (
        <div className="absolute inset-0 pointer-events-none">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="absolute"
              style={{
                top: `${18 + i * 26}%`,
                left: 0,
                width: '46%',
                height: i === 1 ? 46 : 30,
                background: 'linear-gradient(90deg, #ef3b3b, #b81818)',
                animation: `slashSweep 0.85s ${i * 0.16}s cubic-bezier(0.3,1,0.4,1) both`,
                boxShadow: '0 0 40px rgba(239,59,59,0.6)',
              }}
            />
          ))}
          <div className="halftone absolute right-0 top-0 w-56 h-56" style={{ opacity: 0.5 }} />
          <div className="halftone absolute left-0 bottom-0 w-56 h-56" style={{ opacity: 0.5 }} />
        </div>
      )}

      <div
        className="absolute inset-0 flex items-center justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full max-w-xl relative flex flex-col items-center">
          {/* ===== 爆发标题（全程保留，阶段1后缩小上移） ===== */}
          <h2
            className="anim-burst-in text-center font-bold select-none"
            style={{
              fontFamily: 'var(--font-burst)',
              fontStyle: 'italic',
              fontSize: effStage >= 1 ? 'clamp(1.6rem, 5vw, 2.4rem)' : 'clamp(2.4rem, 7vw, 4rem)',
              color: '#ffffff',
              letterSpacing: '0.03em',
              transform: 'rotate(-4deg)',
              textShadow:
                '3px 3px 0 #ef3b3b, -2px -2px 0 #7a1414, 6px 6px 0 rgba(0,0,0,0.8), 0 0 30px rgba(239,59,59,0.8)',
              transition: 'font-size 0.35s cubic-bezier(0.22,1,0.36,1)',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {heading}
          </h2>
          {/* 星芒射线（标题后） */}
          <div
            className="absolute pointer-events-none"
            style={{ width: effStage >= 1 ? 340 : 560, height: effStage >= 1 ? 340 : 560, top: '50%', left: '50%', transform: 'translate(-50%,-50%)', opacity: effStage >= 1 ? 0.55 : 0.9 }}
          >
            <div className="burst-rays" />
          </div>

          {/* ===== 结算面板（P5 白底高对比，外层负责入场动画、内层负责倾斜） ===== */}
          {effStage >= 1 && (
            <div className="anim-rise-in w-full relative z-10 mt-5">
              <div style={{ transform: 'rotate(-1.6deg)' }}>
              <div style={{ clipPath: JAGGED, background: '#ef3b3b', padding: '3px 3px 3px 3px' }}>
                <div
                  style={{
                    clipPath: JAGGED,
                    background: 'linear-gradient(180deg, #f7f9fd 0%, #e8edf6 100%)',
                    padding: '1.4rem 1.6rem',
                  }}
                >
                  {/* 头部红条 */}
                  <div
                    className="flex items-center justify-between mb-3"
                    style={{ clipPath: JAGGED_REV, background: '#111318', padding: '0.5rem 1rem', margin: '-1.4rem -1.6rem 0', }}
                  >
                    <span
                      className="font-bold text-white"
                      style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.24em', fontSize: '0.72rem' }}
                    >
                      {payload.kind === 'ACHIEVEMENT' ? '★ REWARD' : payload.kind === 'QUEST' ? '★ QUEST REWARD' : '★ ACTIVITY REWARD'}
                    </span>
                    <span className="text-[#ef3b3b] font-black" style={{ fontFamily: 'var(--font-burst)', fontStyle: 'italic' }}>
                      COMPLETE!
                    </span>
                  </div>

                  <div className="relative mt-2" style={{ color: '#14161c' }}>
                    {/* 经验粒子 */}
                    {effStage >= 2 && (
                      <div className="absolute inset-0 pointer-events-none overflow-visible">
                        {PARTICLES.map((p, i) => (
                          <span
                            key={i}
                            className="particle"
                            style={
                              {
                                left: `${p.left}%`,
                                top: `${p.top}%`,
                                width: 7,
                                height: 7,
                                backgroundColor: [ '#ef3b3b', '#d9b64a', '#2fd4ee', '#9a7bff' ][i % 4],
                                animationDelay: `${p.delay}s`,
                                '--px': `${p.px}px`,
                                '--py': `${p.py}px`,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </div>
                    )}

                    <p
                      className="font-bold"
                      style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', letterSpacing: '0.02em' }}
                    >
                      {payload.title}
                    </p>
                    {payload.subtitle && (
                      <p className="text-xs mt-0.5" style={{ color: '#5a6070' }}>
                        {payload.subtitle}
                      </p>
                    )}
                    {payload.baseLabel && (
                      <p className="text-xs mt-0.5" style={{ color: '#5a6070' }}>
                        {payload.baseLabel}
                      </p>
                    )}

                    {/* XP 计数 */}
                    {effStage >= 2 && (
                      <div className="mt-3 flex items-end justify-between">
                        <div>
                          <p
                            className="font-black tabular leading-none"
                            style={{ fontFamily: 'var(--font-display)', fontSize: '3.4rem', color: '#111318' }}
                          >
                            <CountUpDisplay start={animated} value100={totalXP100} />
                          </p>
                          <p
                            className="text-[9px] font-bold tracking-[0.3em] mt-1"
                            style={{ color: '#ef3b3b', fontFamily: 'var(--font-display)' }}
                          >
                            XP GAINED
                          </p>
                        </div>
                        {payload.difficulty && (
                          <span
                            className="px-2.5 py-1 text-xs font-bold text-white"
                            style={{ clipPath: JAGGED, background: '#111318' }}
                          >
                            {payload.difficulty}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 多属性结算 */}
                    {effStage >= 3 && (
                      <div className="mt-3 border-t-2 border-[#c9d2e2] pt-2 space-y-1">
                        {payload.gains.map((g, i) => {
                          const attr = attrName(g.attributeId);
                          return (
                            <div
                              key={g.attributeId}
                              className={`anim-rise-in flex items-center justify-between py-1.5 ${
                                i < 8 ? `stagger-${i + 1}` : ''
                              }`}
                              style={{ borderBottom: '1px dashed #c9d2e2' }}
                            >
                              <span className="flex items-center gap-2 text-sm font-semibold">
                                {attr && (
                                  <span
                                    className="inline-block"
                                    style={{
                                      width: 12,
                                      height: 12,
                                      backgroundColor: attr.color,
                                      transform: 'skewX(-10deg)',
                                    }}
                                  />
                                )}
                                <span>{attr ? `${attr.icon} ${attr.name}` : `属性 #${g.attributeId}`}</span>
                              </span>
                              <span
                                className="tabular font-black text-sm"
                                style={{ fontFamily: 'var(--font-display)', color: '#c01212' }}
                              >
                                +{fmtXP(g.amount100)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 阶段变化横幅 */}
                    {effStage >= 4 &&
                      payload.transitions.map((tr, i) => (
                        <div
                          key={i}
                          className="anim-level-up flex items-center gap-2 mt-2 px-3 py-2"
                          style={{
                            clipPath: JAGGED_REV,
                            background: tr.up
                              ? 'linear-gradient(90deg, #d9b64a, #f0d78a)'
                              : 'linear-gradient(90deg, #b81818, #ef3b3b)',
                          }}
                        >
                          {tr.up ? (
                            <TrendingUp size={16} style={{ color: '#5a4500' }} />
                          ) : (
                            <TrendingDown size={16} style={{ color: '#fff' }} />
                          )}
                          <span className="text-sm font-bold" style={{ color: tr.up ? '#5a4500' : '#fff' }}>
                            {attributes.find((a) => a.id === tr.attributeId)?.name ?? ''} 阶段 {tr.fromKey} → {tr.toKey}
                          </span>
                          <span
                            className="ml-auto font-black tracking-widest text-sm"
                            style={{
                              fontFamily: 'var(--font-burst)',
                              fontStyle: 'italic',
                              color: tr.up ? '#fff' : '#fff',
                              textShadow: '2px 2px 0 rgba(0,0,0,0.35)',
                            }}
                          >
                            {tr.up ? 'LEVEL UP!' : 'LEVEL DOWN'}
                          </span>
                        </div>
                      ))}

                    {/* 成就解锁 */}
                    {effStage >= 4 &&
                      payload.unlockedAchievements.map((a) => (
                        <div
                          key={a.id}
                          className="anim-rise-in flex items-center gap-2 mt-2 px-3 py-2"
                          style={{
                            clipPath: JAGGED_REV,
                            background: 'linear-gradient(90deg, #2b1e63, #6d4bd8)',
                          }}
                        >
                          <Sparkles size={16} style={{ color: '#ffd76a' }} />
                          <span className="text-sm font-bold text-white">
                            解锁成就：{a.name}
                          </span>
                          <span className="ml-auto text-lg">{a.icon}</span>
                        </div>
                      ))}
                  </div>

                  {/* 底部操作 */}
                  <div className="flex items-center justify-between mt-4">
                    <p className="text-[11px]" style={{ color: '#5a6070' }}>
                      {payload.kind === 'ACHIEVEMENT' ? '成就已记录' : '经验已结算并保存'}
                    </p>
                    <div className="flex items-center gap-2">
                      {!showAll && (
                        <button
                          className="px-3 py-1.5 text-xs font-bold"
                          style={{ color: '#111318', border: '2px solid #111318', background: 'transparent', clipPath: JAGGED }}
                          onClick={skip}
                        >
                          跳过 »
                        </button>
                      )}
                      <button
                        className="px-4 py-1.5 text-xs font-black text-white"
                        style={{ clipPath: JAGGED, background: '#ef3b3b', boxShadow: '2px 2px 0 rgba(0,0,0,0.4)' }}
                        onClick={close}
                      >
                        {effStage >= 5 ? '确认' : '关闭'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CountUpDisplay({
  start,
  value100,
}: {
  start: boolean;
  value100: number;
}) {
  const v = useCountUp(value100, start);
  const shown = start ? v : value100;
  return <>{fmtXP(shown)}</>;
}
