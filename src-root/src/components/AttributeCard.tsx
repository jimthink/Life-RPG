// 属性行 —— 角色面板的核心视觉单元（Persona 菜单式横向属性条）。
// 显示：图标/名称、阶段菱形徽章、当前XP、历史累计XP、进度条、距下一阶段、最近活动。
// XP 变化方向检测：增加 → 青色脉冲；衰减 → 红色闪烁（两种不同动画）。

import { useEffect, useRef, useState } from 'react';
import type { Attribute } from '../types';
import { fmtXP, stageOf, stageProgress, xpToNextStage } from '../lib/xp';
import { fmtRelative } from '../lib/dates';
import { ProgressBar } from './ui';

function useXPFlash(currentXP: number): 'gain' | 'decay' | null {
  const prev = useRef(currentXP);
  const [flash, setFlash] = useState<'gain' | 'decay' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (currentXP === prev.current) return;
    const dir = currentXP > prev.current ? 'gain' : 'decay';
    prev.current = currentXP;
    setFlash(dir);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), dir === 'decay' ? 1100 : 900);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [currentXP]);
  return flash;
}

export function AttributeCard({ attr, onOpen }: { attr: Attribute; onOpen?: (a: Attribute) => void }) {
  const stage = stageOf(attr.currentXP);
  const next = xpToNextStage(attr.currentXP);
  const pausing = attr.restMode || !attr.decayEnabled;
  const flash = useXPFlash(attr.currentXP);

  return (
    <div
      className="attr-row"
      style={{ ['--ac' as string]: attr.color }}
      onClick={() => onOpen?.(attr)}
      role="button"
      tabIndex={0}
    >
      {/* 图标 */}
      <div className="attr-icon">{attr.icon}</div>

      {/* 名称 + 阶段 + 状态 */}
      <div className="flex items-start justify-between gap-2 min-w-0" style={{ gridArea: 'info' }}>
        <div className="min-w-0">
          <p className="font-bold text-[15px] leading-tight truncate">
            {attr.name}
            {!attr.isActive && (
              <span className="ml-1.5 text-[9px] px-1.5 py-0.5 bg-white/5 text-[color:var(--color-muted)] align-middle">
                已停用
              </span>
            )}
          </p>
          <p
            className="text-[11px] text-[color:var(--color-muted)] tracking-[0.14em] uppercase truncate mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {attr.englishName}
          </p>
          <p className="text-[11px] text-[color:var(--color-muted)] mt-1 truncate">
            最近活动：{fmtRelative(attr.lastActivityAt)}
            {pausing && (
              <span className="text-[color:var(--color-gold)] ml-2">
                {attr.restMode ? '☾ 休息模式' : '衰减已关闭'}
              </span>
            )}
          </p>
        </div>
        <div className="stage-diamond" title={`阶段 ${stage.key} · ${stage.label}`}>
          <span>{stage.key}</span>
        </div>
      </div>

      {/* XP 数值（当前 + 累计，两者明确区分） */}
      <div className="text-right shrink-0" style={{ gridArea: 'xp' }}>
        <p
          className={`font-bold tabular leading-none ${flash === 'gain' ? 'anim-gain' : flash === 'decay' ? 'anim-decay' : ''}`}
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.7rem',
            color: flash ? undefined : 'var(--color-ink)',
            ['--ac' as string]: attr.color,
          }}
        >
          {fmtXP(attr.currentXP)}
        </p>
        <p className="text-[10px] text-[color:var(--color-muted)] mt-1 tabular">
          XP · 累计 {fmtXP(attr.totalEarnedXP)}
        </p>
        <p className="text-[10px] text-[color:var(--color-gold)] mt-0.5">
          {stage.label} 阶段
        </p>
      </div>

      {/* 进度条 */}
      <div style={{ gridArea: 'bar' }}>
        <ProgressBar value={stageProgress(attr.currentXP)} color={attr.color} />
      </div>

      {/* 底部信息 */}
      <div className="flex items-center justify-between text-[11px]" style={{ gridArea: 'foot' }}>
        <span className="text-[color:var(--color-muted)]">
          {next !== null ? (
            <>
              距下一阶段 <b className="tabular" style={{ color: 'var(--color-ice)' }}>{fmtXP(next)}</b> XP
            </>
          ) : (
            <b className="text-[color:var(--color-gold)]">已达最高阶段 S</b>
          )}
        </span>
        <span
          className="text-[9px] tracking-[0.22em]"
          style={{ fontFamily: 'var(--font-display)', color: 'color-mix(in srgb, ' + attr.color + ' 80%, var(--color-muted))' }}
        >
          {attr.englishName.toUpperCase()}
        </span>
      </div>
    </div>
  );
}
