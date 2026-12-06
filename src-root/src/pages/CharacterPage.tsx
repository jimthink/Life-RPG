// CHARACTER —— 角色面板（默认首页，Persona 角色菜单视觉）
// 角色主视觉 → 属性条 → 成长可视化 → 最近活动与成就。

import { useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { useStore } from '../store/store';
import { AttributeCard } from '../components/AttributeCard';
import {
  AttributeRadar,
  DailyDistribution,
  GrowthHeatmap,
  AttributeTrend,
  WeeklyStatsTable,
} from '../components/charts';
import { Card, EmptyState, SectionTitle } from '../components/ui';
import { fmtMinutes, fmtRelative, toDateStr, weekKeyOf } from '../lib/dates';
import { fmtXP } from '../lib/xp';
import { ACHIEVEMENTS } from '../lib/achievements';

type VizTab = 'radar' | 'heatmap' | 'trend' | 'daily' | 'weekly';

const VIZ_TABS: Array<{ key: VizTab; label: string }> = [
  { key: 'radar', label: '雷达图' },
  { key: 'heatmap', label: '热力图' },
  { key: 'trend', label: '成长趋势' },
  { key: 'daily', label: '今日分布' },
  { key: 'weekly', label: '本周统计' },
];

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function periodLabel(h: number): string {
  if (h < 6) return 'DEEP NIGHT';
  if (h < 9) return 'DAWN';
  if (h < 12) return 'MORNING';
  if (h < 17) return 'DAYTIME';
  if (h < 20) return 'EVENING';
  return 'NIGHT';
}

export function CharacterPage() {
  const { attributes, activityRecords, xpHistoryEntries, achievementStates, settings } = useStore();
  const [vizTab, setVizTab] = useState<VizTab>('radar');
  const [radarMode, setRadarMode] = useState<'xp' | 'stage'>('stage');
  const [heatFilter, setHeatFilter] = useState<number | 'all'>('all');

  const today = toDateStr(new Date());
  const weekKey = weekKeyOf(new Date());
  const now = new Date();

  const stats = useMemo(() => {
    const todayMinutes = activityRecords
      .filter((r) => r.activityDate === today)
      .reduce((s, r) => s + r.effectiveMinutes, 0);
    const weekMinutes = activityRecords
      .filter((r) => r.activityDate >= weekKey)
      .reduce((s, r) => s + r.effectiveMinutes, 0);
    const totalMinutes = activityRecords.reduce((s, r) => s + r.effectiveMinutes, 0);
    const totalXP = attributes.reduce((s, a) => s + a.currentXP, 0);
    return { todayMinutes, weekMinutes, totalMinutes, totalXP };
  }, [activityRecords, attributes, today, weekKey]);

  const sortedAttributes = useMemo(
    () =>
      attributes
        .filter((a) => a.showOnDashboard && a.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [attributes],
  );

  const recentActivities = useMemo(
    () =>
      [...activityRecords]
        .sort((a, b) => new Date(b.actualTimestamp).getTime() - new Date(a.actualTimestamp).getTime())
        .slice(0, 6),
    [activityRecords],
  );

  const recentAchievements = useMemo(
    () =>
      [...achievementStates]
        .sort((a, b) => new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime())
        .slice(0, 4),
    [achievementStates],
  );

  return (
    <div className="space-y-6">
      {/* ======== 角色主视觉 ======== */}
      <div
        className="relative overflow-hidden"
        style={{
          background:
            'linear-gradient(115deg, #0c1830 0%, #0a1224 55%, rgba(10,18,36,0.6) 100%)',
          border: '1px solid var(--color-edge)',
          boxShadow: 'inset 0 1px 0 rgba(169,233,255,0.08)',
          clipPath: 'polygon(0 0, calc(100% - 26px) 0, 100% 26px, 100% 100%, 0 100%)',
        }}
      >
        {/* 装饰：斜向光带 */}
        <div
          className="pointer-events-none absolute inset-y-0 w-[40%]"
          style={{
            left: '55%',
            background:
              'linear-gradient(90deg, transparent, rgba(47,212,238,0.05) 50%, transparent)',
            transform: 'skewX(-18deg)',
          }}
        />
        <div className="relative px-6 py-6 flex items-center gap-6 flex-wrap">
          {/* 头像：菱形旋转 */}
          <div
            className="w-20 h-20 shrink-0 anim-glow-pulse"
            style={{
              transform: 'rotate(45deg)',
              background:
                'linear-gradient(135deg, rgba(217,182,74,0.24), rgba(217,182,74,0.06))',
              border: '1px solid rgba(217,182,74,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 24px rgba(217,182,74,0.25)',
            }}
          >
            <span style={{ transform: 'rotate(-45deg)', fontSize: '2.4rem' }}>{settings.avatar}</span>
          </div>

          {/* 名称 + 总XP */}
          <div className="flex-1 min-w-[200px]">
            <p
              className="text-[10px] tracking-[0.4em] text-[color:var(--color-cyan)] font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              LIFE RPG · {now.getMonth() + 1}/{now.getDate()} {WEEKDAYS[now.getDay()]} · {periodLabel(now.getHours())}
            </p>
            <h1
              className="text-3xl md:text-4xl font-bold text-[color:var(--color-ink)] mt-1.5"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.04em' }}
            >
              {settings.characterName}
            </h1>
            <p className="text-[11px] text-[color:var(--color-muted)] mt-1 tracking-[0.18em]">
              BUILD YOUR REAL SELF
            </p>
          </div>

          {/* 总XP 主数字 */}
          <div className="text-right shrink-0">
            <p className="text-[10px] tracking-[0.3em] text-[color:var(--color-muted)] font-bold">
              TOTAL XP
            </p>
            <p
              className="font-bold tabular leading-none mt-1"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '3rem',
                color: 'var(--color-ice)',
                textShadow: '0 0 24px rgba(169,233,255,0.45)',
              }}
            >
              {fmtXP(stats.totalXP)}
            </p>
            <p className="text-[10px] text-[color:var(--color-gold)] mt-1">
              {sortedAttributes.length} 项属性 · {achievementStates.length}/{ACHIEVEMENTS.length} 成就
            </p>
          </div>

          {/* 统计块：切角斜块 */}
          <div className="w-full grid grid-cols-3 gap-2 mt-2">
            <StatBlock label="今日投入" value={fmtMinutes(stats.todayMinutes)} accent="#2fd4ee" />
            <StatBlock label="本周投入" value={fmtMinutes(stats.weekMinutes)} accent="#a9e9ff" />
            <StatBlock label="累计投入" value={fmtMinutes(stats.totalMinutes)} accent="#9a7bff" />
          </div>
        </div>
      </div>

      {/* ======== 属性面板 ======== */}
      <div>
        <SectionTitle
          title="ATTRIBUTES"
          subtitle="每阶段固定 20 XP · 点击查看详情"
          right={
            <span
              className="text-[10px] tracking-[0.2em] text-[color:var(--color-muted)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {sortedAttributes.length} / {attributes.length} SHOWN
            </span>
          }
        />
        {sortedAttributes.length === 0 ? (
          <Card>
            <EmptyState icon="🗡️" title="没有显示的属性" hint="在设置中添加或启用属性" />
          </Card>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {sortedAttributes.map((attr, i) => (
              <div key={attr.id} className="anim-rise-in" style={{ animationDelay: `${Math.min(i * 0.06, 0.4)}s` }}>
                <AttributeCard attr={attr} onOpen={() => {}} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ======== 成长可视化 ======== */}
      <Card className="p-5">
        <SectionTitle
          title="GROWTH VISUALIZATION"
          subtitle="成长可视化"
          right={
            <div className="flex gap-1 flex-wrap">
              {VIZ_TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setVizTab(t.key)}
                  className={`game-tab ${vizTab === t.key ? 'active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />
        {vizTab === 'radar' && (
          <AttributeRadar attributes={attributes} mode={radarMode} onModeChange={setRadarMode} />
        )}
        {vizTab === 'heatmap' && (
          <GrowthHeatmap
            records={activityRecords}
            attributes={attributes}
            filterId={heatFilter}
            onFilterChange={setHeatFilter}
          />
        )}
        {vizTab === 'trend' && <AttributeTrend xpEntries={xpHistoryEntries} attributes={attributes} />}
        {vizTab === 'daily' && <DailyDistribution records={activityRecords} attributes={attributes} />}
        {vizTab === 'weekly' && (
          <WeeklyStatsTable records={activityRecords} xpEntries={xpHistoryEntries} attributes={attributes} />
        )}
      </Card>

      {/* ======== 最近活动 + 成就 ======== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5" accent>
          <SectionTitle title="RECENT ACTIVITIES" subtitle="最近活动记录" />
          {recentActivities.length === 0 ? (
            <EmptyState icon="📝" title="还没有活动记录" hint="使用计时器或事后补录开始成长" />
          ) : (
            <ul className="divide-y divide-[color:var(--color-edge)]">
              {recentActivities.map((r) => (
                <li key={r.id} className="py-2.5 flex items-center gap-3 group">
                  <span
                    className="w-7 h-7 flex items-center justify-center shrink-0 text-[color:var(--color-cyan)]"
                    style={{ border: '1px solid var(--color-edge)', background: 'rgba(47,212,238,0.06)' }}
                  >
                    <Clock size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm truncate group-hover:text-[color:var(--color-ice)] transition-colors">
                      {r.activityName}
                    </p>
                    <p className="text-[11px] text-[color:var(--color-muted)]">
                      {fmtRelative(r.actualTimestamp)}
                      {r.isEstimated ? ' · 估算时间' : ''}
                    </p>
                  </div>
                  {r.effectiveMinutes > 0 && (
                    <span className="text-xs tabular text-[color:var(--color-muted)] shrink-0">
                      {fmtMinutes(r.effectiveMinutes)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5" accent>
          <SectionTitle
            title="ACHIEVEMENTS"
            subtitle={`已解锁 ${achievementStates.length} / ${ACHIEVEMENTS.length}`}
            mark="gold"
          />
          {recentAchievements.length === 0 ? (
            <EmptyState icon="🏆" title="还没有解锁成就" hint="完成活动与挑战来解锁" />
          ) : (
            <ul className="divide-y divide-[color:var(--color-edge)]">
              {recentAchievements.map((s) => {
                const def = ACHIEVEMENTS.find((d) => d.id === s.id);
                if (!def) return null;
                return (
                  <li key={s.id} className="py-2.5 flex items-center gap-3">
                    <span
                      className="w-9 h-9 flex items-center justify-center text-lg shrink-0"
                      style={{
                        background: 'rgba(217,182,74,0.08)',
                        border: '1px solid rgba(217,182,74,0.35)',
                        transform: 'rotate(45deg)',
                      }}
                    >
                      <span style={{ transform: 'rotate(-45deg)' }}>{def.icon}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-sm font-bold truncate"
                        style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.08em' }}
                      >
                        {def.name}
                      </p>
                      <p className="text-[11px] text-[color:var(--color-muted)] truncate">
                        {def.description}
                      </p>
                    </div>
                    <span className="text-[11px] text-[color:var(--color-muted)] shrink-0">
                      {fmtRelative(s.unlockedAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/** 切角统计块 */
function StatBlock({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div
      className="px-3 py-2.5"
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${accent} 10%, #0a1424), #0a1424)`,
        border: `1px solid color-mix(in srgb, ${accent} 30%, var(--color-edge))`,
        clipPath: 'polygon(0 0, calc(100% - 11px) 0, 100% 11px, 100% 100%, 0 100%)',
      }}
    >
      <p
        className="text-[9px] tracking-[0.24em] font-bold"
        style={{ fontFamily: 'var(--font-display)', color: 'var(--color-muted)' }}
      >
        {label}
      </p>
      <p
        className="text-base font-bold tabular mt-0.5"
        style={{ fontFamily: 'var(--font-display)', color: accent, textShadow: `0 0 12px color-mix(in srgb, ${accent} 40%, transparent)` }}
      >
        {value}
      </p>
    </div>
  );
}
