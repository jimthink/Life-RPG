// ============================================================
// 成长可视化图表
// 配色遵循 dataviz 规范：深色面板 #16181f 为图表面；
// 属性五色已通过 CVD/对比度/亮度带校验；
// 获得/衰减使用 up/down 语义色；文字永不着色，身份由色点承载。
// ============================================================

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActivityRecord, Attribute, XPEntry } from '../types';
import { STAGES, fmtXP, stageOf } from '../lib/xp';
import { fmtMinutes, toDateStr, weekKeyOf, weekStartOf } from '../lib/dates';
import { AttrDot } from './ui';

const SURFACE = '#0d1526';
const GRID = '#182642';
const INK = '#e8f1ff';
const MUTED = '#7c90b5';
const GAIN = '#46e0b0';
const DECAY = '#ff5d5d';
const ACCENT = '#2fd4ee';

// ---------- 通用暗色 Tooltip ----------

interface TipRow {
  name: string;
  value: number;
  color?: string;
}

function DarkTip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; fill?: string; payload?: TipRow }>;
  label?: string | number;
  format?: (v: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      className="px-3 py-2 text-xs"
      style={{
        backgroundColor: '#121d33',
        border: '1px solid #2c4470',
        boxShadow: '0 6px 20px rgba(0,0,0,0.6)',
        clipPath: 'polygon(0 0, calc(100% - 9px) 0, 100% 9px, 100% 100%, 0 100%)',
      }}
    >
      {label !== undefined && label !== '' && (
        <p className="font-semibold mb-1" style={{ color: INK }}>
          {label}
        </p>
      )}
      {payload.map((p, i) => {
        const row = p.payload as TipRow | undefined;
        const color = p.color || p.fill || row?.color || MUTED;
        const val = typeof p.value === 'number' ? p.value : 0;
        return (
          <div key={i} className="flex items-center gap-1.5 py-0.5">
            <AttrDot color={color} size={7} />
            <span style={{ color: MUTED }}>{p.name ?? ''}</span>
            <span className="ml-auto tabular font-semibold" style={{ color: INK }}>
              {format ? format(val) : val}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// 雷达图：属性当前 XP / 能力阶段
// ============================================================

export function AttributeRadar({
  attributes,
  mode,
  onModeChange,
}: {
  attributes: Attribute[];
  mode: 'xp' | 'stage';
  onModeChange: (m: 'xp' | 'stage') => void;
}) {
  const shown = attributes.filter((a) => a.isActive && a.showOnDashboard);

  const data = useMemo(
    () =>
      shown.map((a) => ({
        name: a.name,
        short: a.name.length > 4 ? a.name.slice(0, 4) : a.name,
        value: mode === 'xp' ? a.currentXP / 100 : stageOf(a.currentXP).index,
        color: a.color,
      })),
    [shown, mode],
  );

  const max = mode === 'xp' ? Math.max(20, Math.ceil(Math.max(0, ...data.map((d) => d.value)) / 10) * 10) : 5;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="flex gap-1">
          {(['xp', 'stage'] as const).map((m) => (
            <button
              key={m}
              onClick={() => onModeChange(m)}
              className="text-xs px-2.5 py-1 border transition-colors"
              style={
                mode === m
                  ? { borderColor: 'var(--color-edge2)', color: INK, backgroundColor: 'rgba(47,212,238,0.08)' }
                  : { borderColor: 'transparent', color: MUTED }
              }
            >
              {m === 'xp' ? '当前 XP' : '能力阶段'}
            </button>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {data.slice(0, 5).map((d) => (
            <span key={d.name} className="flex items-center gap-1 text-[10px]" style={{ color: MUTED }}>
              <AttrDot color={d.color} size={6} />
              {d.name}
            </span>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
          <PolarGrid stroke={GRID} strokeWidth={1} />
          <PolarAngleAxis
            dataKey="short"
            tick={{ fill: INK, fontSize: 11 }}
            tickLine={false}
          />
          <PolarRadiusAxis
            domain={[0, max]}
            tick={{ fill: '#4d5f80', fontSize: 10 }}
            tickCount={6}
            stroke={GRID}
          />
          <Radar
            name={mode === 'xp' ? '当前 XP' : '能力阶段'}
            dataKey="value"
            stroke={ACCENT}
            fill={ACCENT}
            fillOpacity={0.1}
            strokeWidth={2}
            dot={{ r: 3, fill: ACCENT, stroke: SURFACE, strokeWidth: 2 }}
          />
          <Tooltip
            content={
              <DarkTip
                format={(v) =>
                  mode === 'xp'
                    ? `${fmtXP(Math.round(v * 100))} XP（${stageOf(Math.round(v * 100)).key}）`
                    : `阶段 ${STAGES[Math.round(v)]?.key ?? '?'}`
                }
              />
            }
          />
        </RadarChart>
      </ResponsiveContainer>
      <p className="text-[10px] mt-1" style={{ color: MUTED }}>
        {mode === 'xp' ? '各属性当前 XP（圆点为属性颜色）' : '各属性能力阶段 E~S（0~5）'}
      </p>
    </div>
  );
}

// ============================================================
// 成长热力图（GitHub 风格）：每天活动投入分钟
// ============================================================

const HEAT_LEVELS = [1, 30, 60, 120, 240];

export function GrowthHeatmap({
  records,
  attributes,
  filterId,
  onFilterChange,
}: {
  records: ActivityRecord[];
  attributes: Attribute[];
  filterId: number | 'all';
  onFilterChange: (id: number | 'all') => void;
}) {
  const weeks = 18;
  const now = new Date();
  const currentWeek = weekStartOf(now);

  const minutesByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      if (r.effectiveMinutes <= 0) continue;
      if (filterId !== 'all' && !r.attributeAllocations.some((a) => a.attributeId === filterId && a.weight > 0))
        continue;
      map.set(r.activityDate, (map.get(r.activityDate) ?? 0) + r.effectiveMinutes);
    }
    return map;
  }, [records, filterId]);

  const baseColor = filterId === 'all' ? ACCENT : (attributes.find((a) => a.id === filterId)?.color ?? ACCENT);

  const cellColor = (mins: number): string => {
    if (mins <= 0) return '#121d33';
    let level = 1;
    for (let i = 0; i < HEAT_LEVELS.length; i++) if (mins >= HEAT_LEVELS[i]) level = i + 2;
    const pct = [0, 18, 38, 58, 78, 100][Math.min(level, 5)];
    return `color-mix(in srgb, ${baseColor} ${pct}%, ${SURFACE})`;
  };

  // 网格数据：18 周 × 7 天（周一开始）
  const grid: Array<Array<{ date: string; mins: number }>> = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const weekStart = new Date(currentWeek.getTime() - w * 7 * 86_400_000);
    const col: Array<{ date: string; mins: number }> = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(weekStart.getTime() + d * 86_400_000);
      const ds = toDateStr(day);
      col.push({ date: ds, mins: minutesByDate.get(ds) ?? 0 });
    }
    grid.push(col);
  }

  const today = toDateStr(now);
  const monthLabels: string[] = [];
  grid.forEach((col, wi) => {
    const first = col[0].date;
    const m = Number(first.slice(5, 7));
    const prev = wi > 0 ? Number(grid[wi - 1][0].date.slice(5, 7)) : -1;
    const isFirstOfYear = wi === 0 || first.slice(0, 4) !== grid[wi - 1][0].date.slice(0, 4);
    if (m !== prev || isFirstOfYear) monthLabels.push(`${Number(first.slice(0, 4))}/${m}`);
    else monthLabels.push('');
  });

  const totalMins = [...minutesByDate.values()].reduce((s, v) => s + v, 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
        <div className="flex gap-1 flex-wrap">
          <button
            onClick={() => onFilterChange('all')}
            className="text-xs px-2.5 py-1 border transition-colors"
            style={filterId === 'all' ? { borderColor: 'var(--color-edge2)', color: INK, backgroundColor: 'rgba(47,212,238,0.08)' } : { borderColor: 'transparent', color: MUTED }}
          >
            全部
          </button>
          {attributes
            .filter((a) => a.isActive && a.showOnDashboard)
            .map((a) => (
              <button
                key={a.id}
                onClick={() => onFilterChange(a.id!)}
                className="text-xs px-2.5 py-1 border transition-colors flex items-center gap-1.5"
                style={filterId === a.id ? { borderColor: 'var(--color-edge2)', color: INK, backgroundColor: 'rgba(47,212,238,0.08)' } : { borderColor: 'transparent', color: MUTED }}
              >
                <AttrDot color={a.color} size={6} />
                {a.name}
              </button>
            ))}
        </div>
        <div className="flex items-center gap-1 text-[10px]" style={{ color: MUTED }}>
          少
          {[0, 1, 2, 3, 4, 5].map((l) => (
            <span
              key={l}
              className="w-2.5 h-2.5 rounded-[3px]"
              style={{ backgroundColor: cellColor(l === 0 ? 0 : HEAT_LEVELS[l - 1]) }}
            />
          ))}
          多
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="inline-block">
          <div className="flex gap-[3px] pl-7">
            {monthLabels.map((m, i) => (
              <div key={i} className="w-[11px] text-[9px] leading-none" style={{ color: MUTED }}>
                {m}
              </div>
            ))}
          </div>
          <div className="flex gap-[3px]">
            <div className="flex flex-col gap-[3px] w-6 pr-1">
              {['一', '', '三', '', '五', '', '日'].map((d, i) => (
                <div key={i} className="h-[11px] text-[9px] leading-[11px] text-right" style={{ color: MUTED }}>
                  {d}
                </div>
              ))}
            </div>
            {grid.map((col, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {col.map((cell) => (
                  <div
                    key={cell.date}
                    className="heat-cell w-[11px] h-[11px]"
                    title={`${cell.date} · ${fmtMinutes(cell.mins)}`}
                    style={{
                      backgroundColor: cellColor(cell.mins),
                      outline: cell.date === today ? '1px solid #d4af37' : undefined,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="text-[10px] mt-2" style={{ color: MUTED }}>
        最近 18 周投入热力 · 合计 {fmtMinutes(totalMins)} · 悬停查看每天详情
      </p>
    </div>
  );
}

// ============================================================
// 属性成长趋势图：按周区分「获得 XP」与「衰减 XP」
// ============================================================

export function AttributeTrend({
  xpEntries,
  attributes,
}: {
  xpEntries: XPEntry[];
  attributes: Attribute[];
}) {
  const [attrId, setAttrId] = useState<number | 'all'>(() => {
    const first = attributes.find((a) => a.isActive);
    return first?.id ?? 'all';
  });
  const [rangeWeeks, setRangeWeeks] = useState(12);

  const data = useMemo(() => {
    const now = new Date();
    const currentWeek = weekStartOf(now);
    const buckets = new Map<string, { gain: number; decay: number }>();
    for (let w = rangeWeeks - 1; w >= 0; w--) {
      const ws = new Date(currentWeek.getTime() - w * 7 * 86_400_000);
      buckets.set(weekKeyOf(ws), { gain: 0, decay: 0 });
    }
    for (const e of xpEntries) {
      if (attrId !== 'all' && e.attributeId !== attrId) continue;
      const key = weekKeyOf(new Date(e.occurredAt));
      const bucket = buckets.get(key);
      if (!bucket) continue;
      if (e.changeAmount > 0) bucket.gain += e.changeAmount;
      else bucket.decay += -e.changeAmount;
    }
    return [...buckets.entries()].map(([key, v]) => ({
      key,
      label: key.slice(5), // MM-DD
      gain: Math.round(v.gain / 100) / 100,
      decay: Math.round(v.decay / 100) / 100,
    }));
  }, [xpEntries, attrId, rangeWeeks]);

  const barColor = attrId === 'all' ? ACCENT : (attributes.find((a) => a.id === attrId)?.color ?? ACCENT);
  const barSize = Math.min(24, Math.max(6, Math.floor(700 / data.length) - 8));

  const selectCls = 'rpg-input w-auto text-xs py-1 px-2';

  return (
    <div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <select
          className={selectCls}
          value={String(attrId)}
          onChange={(e) => setAttrId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
        >
          <option value="all">全部属性</option>
          {attributes
            .filter((a) => a.isActive)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.icon} {a.name}
              </option>
            ))}
        </select>
        <select
          className={selectCls}
          value={rangeWeeks}
          onChange={(e) => setRangeWeeks(Number(e.target.value))}
        >
          <option value={4}>最近 4 周</option>
          <option value={12}>最近 12 周</option>
          <option value={26}>最近 26 周</option>
        </select>
        <span className="flex items-center gap-1.5 text-[10px] ml-auto" style={{ color: MUTED }}>
          <AttrDot color={barColor} size={7} />
          获得 XP
          <AttrDot color={DECAY} size={7} />
          衰减 XP
        </span>
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} barGap={2} barCategoryGap="22%">
          <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: MUTED, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: '#3a3f4e' }}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: MUTED, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: '#3a3f4e' }}
            width={36}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            content={<DarkTip format={(v) => `${v} XP`} />}
          />
          <Bar
            dataKey="gain"
            name="获得 XP"
            fill={barColor}
            barSize={barSize}
            radius={[3, 3, 0, 0]}
          />
          <Bar
            dataKey="decay"
            name="衰减 XP"
            fill={DECAY}
            barSize={barSize}
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ============================================================
// 每日投入分布：各属性当天投入时间（水平量表，非图表）
// ============================================================

export function DailyDistribution({
  records,
  attributes,
}: {
  records: ActivityRecord[];
  attributes: Attribute[];
}) {
  const today = toDateStr(new Date());
  const rows = useMemo(() => {
    const map = new Map<number, number>();
    for (const r of records) {
      if (r.activityDate !== today || r.effectiveMinutes <= 0) continue;
      for (const a of r.attributeAllocations) {
        if (a.weight > 0) map.set(a.attributeId, (map.get(a.attributeId) ?? 0) + r.effectiveMinutes);
      }
    }
    return attributes
      .filter((a) => a.isActive)
      .map((a) => ({ attr: a, mins: map.get(a.id!) ?? 0 }))
      .sort((x, y) => y.mins - x.mins);
  }, [records, attributes, today]);

  const max = Math.max(1, ...rows.map((r) => r.mins));

  return (
    <div className="space-y-2">
      {rows.every((r) => r.mins === 0) && (
        <p className="text-xs" style={{ color: MUTED }}>
          今天还没有投入记录 — 开始一项计时活动吧。
        </p>
      )}
      {rows.map(({ attr, mins }) => (
        <div key={attr.id} className="flex items-center gap-2 text-xs">
          <span className="w-24 truncate flex items-center gap-1.5 shrink-0" style={{ color: INK }}>
            <AttrDot color={attr.color} size={7} />
            {attr.name}
          </span>
          <div className="flex-1 h-2 rounded-full" style={{ backgroundColor: '#121d33' }}>
            <div
              className="h-2 rounded-full"
              style={{
                width: `${(mins / max) * 100}%`,
                backgroundColor: attr.color,
                opacity: mins === 0 ? 0 : 1,
              }}
            />
          </div>
          <span className="w-16 text-right tabular shrink-0" style={{ color: MUTED }}>
            {mins > 0 ? fmtMinutes(mins) : '—'}
          </span>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// 每周投入统计表：属性 ×（时间 / 获得XP / 衰减XP）
// ============================================================

export function WeeklyStatsTable({
  records,
  xpEntries,
  attributes,
}: {
  records: ActivityRecord[];
  xpEntries: XPEntry[];
  attributes: Attribute[];
}) {
  const key = weekKeyOf(new Date());
  const rows = useMemo(() => {
    const weekStart = new Date(key + 'T00:00:00');
    const weekEnd = new Date(weekStart.getTime() + 7 * 86_400_000);
    return attributes
      .filter((a) => a.isActive)
      .map((a) => {
        let mins = 0;
        let gain = 0;
        let decay = 0;
        for (const r of records) {
          if (r.activityDate < key || r.activityDate >= toDateStr(weekEnd)) continue;
          if (r.attributeAllocations.some((al) => al.attributeId === a.id && al.weight > 0)) {
            mins += r.effectiveMinutes;
          }
        }
        for (const e of xpEntries) {
          if (e.attributeId !== a.id) continue;
          const d = new Date(e.occurredAt);
          if (d < weekStart || d >= weekEnd) continue;
          if (e.changeAmount > 0) gain += e.changeAmount;
          else decay += -e.changeAmount;
        }
        return { attr: a, mins, gain, decay };
      })
      .filter((r) => r.mins > 0 || r.gain > 0 || r.decay > 0)
      .sort((x, y) => y.mins - x.mins);
  }, [records, xpEntries, attributes, key]);

  if (rows.length === 0) {
    return (
      <p className="text-xs" style={{ color: MUTED }}>
        本周暂无数据。
      </p>
    );
  }

  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left" style={{ color: MUTED }}>
          <th className="py-1.5 font-medium">属性</th>
          <th className="py-1.5 font-medium text-right">投入时间</th>
          <th className="py-1.5 font-medium text-right">获得 XP</th>
          <th className="py-1.5 font-medium text-right">衰减 XP</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ attr, mins, gain, decay }) => (
          <tr key={attr.id} className="border-t border-[color:var(--color-edge)]">
            <td className="py-1.5 flex items-center gap-1.5">
              <AttrDot color={attr.color} size={7} />
              {attr.icon} {attr.name}
            </td>
            <td className="py-1.5 text-right tabular">{fmtMinutes(mins)}</td>
            <td className="py-1.5 text-right tabular" style={{ color: GAIN }}>
              +{fmtXP(gain)}
            </td>
            <td className="py-1.5 text-right tabular" style={{ color: DECAY }}>
              {decay > 0 ? `-${fmtXP(decay)}` : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
