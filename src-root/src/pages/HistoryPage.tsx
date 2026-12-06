// HISTORY —— 成长历史
// 统一显示所有成长记录（TIMER / MANUAL / QUEST / ACHIEVEMENT），
// 支持按日期/属性/类型筛选；提供每日报告、每周报告与 XP 流水。

import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { AttrDot, Card, EmptyState, SectionTitle } from '../components/ui';
import { ACHIEVEMENTS } from '../lib/achievements';
import { fmtDateTime, fmtMinutes, toDateStr, weekKeyOf, weekStartOf } from '../lib/dates';
import { fmtXP } from '../lib/xp';

type Tab = 'records' | 'daily' | 'weekly' | 'xpflow';

const TYPE_LABELS: Record<string, string> = {
  TIMER: '计时器',
  MANUAL: '补录',
  QUEST: '挑战',
  ACHIEVEMENT: '成就',
  DECAY: '自动衰减',
};

export function HistoryPage() {
  const {
    activityRecords,
    xpHistoryEntries,
    questCompletions,
    challenges,
    achievementStates,
    goals,
    attributes,
  } = useStore();

  const [tab, setTab] = useState<Tab>('records');
  const [fType, setFType] = useState<string>('ALL');
  const [fAttr, setFAttr] = useState<number | 'all'>('all');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');
  const [reportDate, setReportDate] = useState(toDateStr(new Date()));
  const [reportWeek, setReportWeek] = useState(weekKeyOf(new Date()));
  const [flowAttr, setFlowAttr] = useState<number | 'all'>('all');

  // ---------- 统一记录列表 ----------
  const rows = useMemo(() => {
    const out: Array<{
      key: string;
      date: string;
      ts: string;
      name: string;
      type: string;
      minutes: number;
      xp: number;
      attrIds: number[];
      sourceId: string;
    }> = [];
    for (const r of activityRecords) {
      const xp = xpHistoryEntries
        .filter((e) => e.sourceId === `act:${r.id}`)
        .reduce((s, e) => s + e.changeAmount, 0);
      out.push({
        key: `act:${r.id}`,
        date: r.activityDate,
        ts: r.actualTimestamp,
        name: r.activityName,
        type: r.recordType,
        minutes: r.effectiveMinutes,
        xp,
        attrIds: r.attributeAllocations.map((a) => a.attributeId),
        sourceId: `act:${r.id}`,
      });
    }
    for (const q of questCompletions) {
      const c = challenges.find((ch) => ch.id === q.challengeId);
      out.push({
        key: `quest:${q.id}`,
        date: toDateStr(new Date(q.completedAt)),
        ts: q.completedAt,
        name: c ? c.title : '（已删除的任务）',
        type: 'QUEST',
        minutes: 0,
        xp: q.rewardXP100,
        attrIds: c ? c.attributeAllocations.map((a) => a.attributeId) : [],
        sourceId: `quest:${q.id}`,
      });
    }
    for (const s of achievementStates) {
      const def = ACHIEVEMENTS.find((d) => d.id === s.id);
      out.push({
        key: `ach:${s.id}`,
        date: toDateStr(new Date(s.unlockedAt)),
        ts: s.unlockedAt,
        name: def ? `${def.name} · ${def.description}` : s.id,
        type: 'ACHIEVEMENT',
        minutes: 0,
        xp: 0,
        attrIds: [],
        sourceId: `ach:${s.id}`,
      });
    }
    return out.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
  }, [activityRecords, xpHistoryEntries, questCompletions, challenges, achievementStates]);

  const filtered = rows.filter((r) => {
    if (fType !== 'ALL' && r.type !== fType) return false;
    if (fAttr !== 'all' && !r.attrIds.includes(fAttr)) return false;
    if (fFrom && r.date < fFrom) return false;
    if (fTo && r.date > fTo) return false;
    return true;
  });

  // ---------- 每日报告 ----------
  const daily = useMemo(() => {
    const dayStart = new Date(reportDate + 'T00:00:00');
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const records = activityRecords.filter((r) => r.activityDate === reportDate);
    const entries = xpHistoryEntries.filter((e) => {
      const t = new Date(e.occurredAt);
      return t >= dayStart && t < dayEnd;
    });
    let gained = 0;
    let decayed = 0;
    for (const e of entries) {
      if (e.changeAmount > 0) gained += e.changeAmount;
      else decayed += -e.changeAmount;
    }
    const minutes = records.reduce((s, r) => s + r.effectiveMinutes, 0);
    const quests = questCompletions.filter((q) => {
      const t = new Date(q.completedAt);
      return t >= dayStart && t < dayEnd;
    }).length;
    const achievements = achievementStates.filter((s) => {
      const t = new Date(s.unlockedAt);
      return t >= dayStart && t < dayEnd;
    }).length;
    const perAttr = attributes
      .map((a) => {
        const g = entries.filter((e) => e.attributeId === a.id && e.changeAmount > 0).reduce((s, e) => s + e.changeAmount, 0);
        const d = entries.filter((e) => e.attributeId === a.id && e.changeAmount < 0).reduce((s, e) => s - e.changeAmount, 0);
        return { attr: a, g, d };
      })
      .filter((x) => x.g > 0 || x.d > 0);
    return { minutes, gained, decayed, quests, achievements, perAttr, records };
  }, [reportDate, activityRecords, xpHistoryEntries, questCompletions, achievementStates, attributes]);

  // ---------- 每周报告 ----------
  const weekly = useMemo(() => {
    const ws = weekStartOf(new Date(reportWeek + 'T00:00:00'));
    const we = new Date(ws.getTime() + 7 * 86_400_000);
    const prevWs = new Date(ws.getTime() - 7 * 86_400_000);
    const inRange = (iso: string) => {
      const t = new Date(iso);
      return t >= ws && t < we;
    };
    const inPrev = (iso: string) => {
      const t = new Date(iso);
      return t >= prevWs && t < ws;
    };
    const minutes = activityRecords.filter((r) => inRange(r.actualTimestamp)).reduce((s, r) => s + r.effectiveMinutes, 0);
    const prevMinutes = activityRecords.filter((r) => inPrev(r.actualTimestamp)).reduce((s, r) => s + r.effectiveMinutes, 0);
    const entries = xpHistoryEntries.filter((e) => inRange(e.occurredAt));
    const prevEntries = xpHistoryEntries.filter((e) => inPrev(e.occurredAt));
    const sumGain = (arr: typeof entries) => arr.filter((e) => e.changeAmount > 0).reduce((s, e) => s + e.changeAmount, 0);
    const sumDecay = (arr: typeof entries) => arr.filter((e) => e.changeAmount < 0).reduce((s, e) => s - e.changeAmount, 0);
    const gained = sumGain(entries);
    const decayed = sumDecay(entries);
    const prevGained = sumGain(prevEntries);
    const prevDecayed = sumDecay(prevEntries);
    const quests = questCompletions.filter((q) => inRange(q.completedAt)).length;
    const prevQuests = questCompletions.filter((q) => inPrev(q.completedAt)).length;
    const perAttr = attributes
      .map((a) => {
        const mins = activityRecords
          .filter((r) => inRange(r.actualTimestamp) && r.attributeAllocations.some((al) => al.attributeId === a.id && al.weight > 0))
          .reduce((s, r) => s + r.effectiveMinutes, 0);
        const g = entries.filter((e) => e.attributeId === a.id && e.changeAmount > 0).reduce((s, e) => s + e.changeAmount, 0);
        const d = entries.filter((e) => e.attributeId === a.id && e.changeAmount < 0).reduce((s, e) => s - e.changeAmount, 0);
        return { attr: a, mins, g, d };
      })
      .filter((x) => x.mins > 0 || x.g > 0 || x.d > 0);
    const goalsDone = goals.filter(
      (g) => g.completedAt !== null && inRange(g.completedAt),
    ).length;
    return {
      minutes,
      prevMinutes,
      gained,
      decayed,
      prevGained,
      prevDecayed,
      quests,
      prevQuests,
      perAttr,
      goalsDone,
      ws,
      we,
    };
  }, [reportWeek, activityRecords, xpHistoryEntries, questCompletions, goals, attributes]);

  // ---------- XP 流水 ----------
  const flow = useMemo(() => {
    return xpHistoryEntries
      .filter((e) => flowAttr === 'all' || e.attributeId === flowAttr)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  }, [xpHistoryEntries, flowAttr]);

  const Delta = ({ cur, prev, unit }: { cur: number; prev: number; unit: string }) => {
    const diff = cur - prev;
    const cls = diff > 0 ? 'text-[color:var(--color-up)]' : diff < 0 ? 'text-[color:var(--color-down)]' : 'text-[color:var(--color-muted)]';
    return (
      <span className={`text-[11px] ${cls}`}>
        {diff > 0 ? '↑' : diff < 0 ? '↓' : '—'} {unit === '分钟' ? fmtMinutes(Math.abs(diff)) : Math.abs(diff)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-1 flex-wrap">
        {(
          [
            ['records', '📚 记录'],
            ['daily', '📅 每日报告'],
            ['weekly', '📊 每周报告'],
            ['xpflow', '⚡ XP 流水'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`game-tab ${tab === key ? 'active' : ''}`}
            style={tab === key ? undefined : { border: '1px solid var(--color-edge)', background: 'rgba(10,20,36,0.5)' }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ---------- 记录 ---------- */}
      {tab === 'records' && (
        <Card className="p-5">
          <SectionTitle title="ALL RECORDS" subtitle={`共 ${filtered.length} 条成长记录`} />
          <div className="flex gap-2 flex-wrap mb-4">
            <select className="rpg-input w-auto text-xs py-1.5" value={fType} onChange={(e) => setFType(e.target.value)}>
              <option value="ALL">全部类型</option>
              <option value="TIMER">计时器</option>
              <option value="MANUAL">补录</option>
              <option value="QUEST">挑战</option>
              <option value="ACHIEVEMENT">成就</option>
            </select>
            <select
              className="rpg-input w-auto text-xs py-1.5"
              value={String(fAttr)}
              onChange={(e) => setFAttr(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">全部属性</option>
              {attributes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon} {a.name}
                </option>
              ))}
            </select>
            <input type="date" className="rpg-input w-auto text-xs py-1.5" value={fFrom} onChange={(e) => setFFrom(e.target.value)} />
            <span className="text-xs text-[color:var(--color-muted)] self-center">至</span>
            <input type="date" className="rpg-input w-auto text-xs py-1.5" value={fTo} onChange={(e) => setFTo(e.target.value)} />
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon="📚" title="没有匹配的记录" />
          ) : (
            <div className="space-y-1.5">
              {filtered.slice(0, 120).map((r) => (
                <div
                  key={r.key}
                  className="flex items-center gap-3 px-3 py-2 bg-[color:var(--color-panel2)] border border-[color:var(--color-edge)]"
                  style={{ borderLeft: '3px solid var(--color-edge2)' }}
                >
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 border border-[color:var(--color-edge2)] text-[color:var(--color-ice)] w-16 text-center shrink-0"
                    style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.1em' }}
                  >
                    {TYPE_LABELS[r.type] ?? r.type}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{r.name}</p>
                    <p className="text-[11px] text-[color:var(--color-muted)]">{fmtDateTime(r.ts)}</p>
                  </div>
                  {r.minutes > 0 && (
                    <span className="text-xs tabular text-[color:var(--color-muted)] shrink-0">{fmtMinutes(r.minutes)}</span>
                  )}
                  {r.xp > 0 && (
                    <span className="text-xs tabular text-[color:var(--color-up)] shrink-0">+{fmtXP(r.xp)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ---------- 每日报告 ---------- */}
      {tab === 'daily' && (
        <Card className="p-5">
          <SectionTitle
            title="DAILY REPORT"
            subtitle="以实际数据为基础的报告"
            right={
              <input
                type="date"
                className="rpg-input w-auto text-xs py-1.5"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
            <ReportTile label="投入时间" value={fmtMinutes(daily.minutes)} />
            <ReportTile label="获得 XP" value={`+${fmtXP(daily.gained)}`} tone="up" />
            <ReportTile label="衰减 XP" value={`-${fmtXP(daily.decayed)}`} tone="down" />
            <ReportTile label="完成任务" value={`${daily.quests}`} />
            <ReportTile label="解锁成就" value={`${daily.achievements}`} />
          </div>
          {daily.perAttr.length > 0 ? (
            <div>
              <p className="rpg-field-label mb-2">各属性 XP</p>
              <div className="space-y-1">
                {daily.perAttr.map(({ attr, g, d }) => (
                  <div key={attr.id} className="flex items-center gap-2 text-sm py-1">
                    <AttrDot color={attr.color} size={7} />
                    <span className="flex-1">
                      {attr.icon} {attr.name}
                    </span>
                    <span className="tabular text-[color:var(--color-up)]">+{fmtXP(g)}</span>
                    {d > 0 && <span className="tabular text-[color:var(--color-down)]">-{fmtXP(d)}</span>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState icon="🌙" title="这一天没有 XP 记录" />
          )}
        </Card>
      )}

      {/* ---------- 每周报告 ---------- */}
      {tab === 'weekly' && (
        <Card className="p-5">
          <SectionTitle
            title="WEEKLY REPORT"
            subtitle={`${fmtDateTime(weekly.ws.toISOString()).slice(0, 10)} ~ ${fmtDateTime(new Date(weekly.we.getTime() - 1000).toISOString()).slice(0, 10)}`}
            right={
              <input
                type="date"
                className="rpg-input w-auto text-xs py-1.5"
                value={reportWeek}
                onChange={(e) => setReportWeek(weekKeyOf(new Date(e.target.value + 'T00:00:00')))}
              />
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            <ReportTile
              label="总投入时间"
              value={fmtMinutes(weekly.minutes)}
              delta={<Delta cur={weekly.minutes} prev={weekly.prevMinutes} unit="分钟" />}
            />
            <ReportTile
              label="总获得 XP"
              value={`+${fmtXP(weekly.gained)}`}
              tone="up"
              delta={
                <Delta cur={Math.round(weekly.gained / 100) / 100} prev={Math.round(weekly.prevGained / 100) / 100} unit="XP" />
              }
            />
            <ReportTile
              label="总衰减 XP"
              value={`-${fmtXP(weekly.decayed)}`}
              tone="down"
              delta={
                <Delta
                  cur={Math.round(weekly.decayed / 100) / 100}
                  prev={Math.round(weekly.prevDecayed / 100) / 100}
                  unit="XP"
                />
              }
            />
            <ReportTile
              label="完成任务"
              value={`${weekly.quests}`}
              delta={<Delta cur={weekly.quests} prev={weekly.prevQuests} unit="个" />}
            />
          </div>
          {weekly.goalsDone > 0 && (
            <p className="text-xs text-[color:var(--color-muted)] mb-3">本周完成目标：{weekly.goalsDone} 个 🎉</p>
          )}
          {weekly.perAttr.length > 0 ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[color:var(--color-muted)]">
                  <th className="py-1.5 font-medium">属性</th>
                  <th className="py-1.5 font-medium text-right">投入时间</th>
                  <th className="py-1.5 font-medium text-right">获得 XP</th>
                  <th className="py-1.5 font-medium text-right">衰减 XP</th>
                </tr>
              </thead>
              <tbody>
                {weekly.perAttr.map(({ attr, mins, g, d }) => (
                  <tr key={attr.id} className="border-t border-[color:var(--color-edge)]">
                    <td className="py-1.5 flex items-center gap-1.5">
                      <AttrDot color={attr.color} size={7} />
                      {attr.icon} {attr.name}
                    </td>
                    <td className="py-1.5 text-right tabular">{fmtMinutes(mins)}</td>
                    <td className="py-1.5 text-right tabular text-[color:var(--color-up)]">+{fmtXP(g)}</td>
                    <td className="py-1.5 text-right tabular text-[color:var(--color-down)]">
                      {d > 0 ? `-${fmtXP(d)}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState icon="📊" title="本周暂无数据" />
          )}
        </Card>
      )}

      {/* ---------- XP 流水 ---------- */}
      {tab === 'xpflow' && (
        <Card className="p-5">
          <SectionTitle
            title="XP HISTORY"
            subtitle="每项属性的 XP 获得与扣除记录（系统自动维护）"
            right={
              <select
                className="rpg-input w-auto text-xs py-1.5"
                value={String(flowAttr)}
                onChange={(e) => setFlowAttr(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              >
                <option value="all">全部属性</option>
                {attributes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                  </option>
                ))}
              </select>
            }
          />
          {flow.length === 0 ? (
            <EmptyState icon="⚡" title="还没有 XP 记录" />
          ) : (
            <div className="space-y-1">
              {flow.slice(0, 200).map((e) => {
                const attr = attributes.find((a) => a.id === e.attributeId);
                const sourceName =
                  e.sourceType === 'DECAY'
                    ? '自动衰减'
                    : e.sourceType === 'ACTIVITY'
                      ? activityRecords.find((r) => `act:${r.id}` === e.sourceId)?.activityName ?? '活动'
                      : e.sourceType === 'QUEST'
                        ? (() => {
                            const q = questCompletions.find((qc) => `quest:${qc.id}` === e.sourceId);
                            return q ? challenges.find((c) => c.id === q.challengeId)?.title ?? '挑战' : '挑战';
                          })()
                        : e.sourceType === 'ACHIEVEMENT'
                          ? ACHIEVEMENTS.find((d) => `ach:${d.id}` === e.sourceId)?.name ?? '成就'
                          : '记录';
                return (
                  <div
                    key={e.id}
                    className="flex items-center gap-3 px-3 py-2 bg-[color:var(--color-panel2)] border border-[color:var(--color-edge)] text-sm"
                  >
                    {attr && <AttrDot color={attr.color} size={7} />}
                    <span className="w-16 shrink-0 text-xs text-[color:var(--color-muted)]">{attr?.name ?? '?'}</span>
                    <span className="flex-1 min-w-0 truncate text-xs">
                      {sourceName}
                      <span className="text-[10px] text-[color:var(--color-muted)] ml-2">
                        {TYPE_LABELS[e.sourceType]}
                      </span>
                    </span>
                    <span className="text-[11px] text-[color:var(--color-muted)] shrink-0 hidden sm:inline">
                      {fmtDateTime(e.occurredAt)}
                    </span>
                    <span
                      className={`tabular font-semibold shrink-0 w-16 text-right ${
                        e.changeAmount > 0 ? 'text-[color:var(--color-up)]' : 'text-[color:var(--color-down)]'
                      }`}
                    >
                      {e.changeAmount > 0 ? '+' : ''}
                      {fmtXP(e.changeAmount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function ReportTile({
  label,
  value,
  tone,
  delta,
}: {
  label: string;
  value: string;
  tone?: 'up' | 'down';
  delta?: React.ReactNode;
}) {
  const color = tone === 'up' ? 'var(--color-up)' : tone === 'down' ? 'var(--color-down)' : 'var(--color-ink)';
  return (
    <div className="rpg-card p-3">
      <p className="text-[10px] uppercase tracking-wider text-[color:var(--color-muted)]">{label}</p>
      <p className="text-lg font-bold tabular mt-0.5" style={{ color }}>
        {value}
      </p>
      {delta}
    </div>
  );
}
