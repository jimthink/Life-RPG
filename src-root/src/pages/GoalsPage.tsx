// GOALS —— 独立目标系统
// 目标不自动产生 XP（XP 仍来自活动与挑战）；进度由关联活动自动更新。
// 类型：时间 / 次数 / 经验 / 阶段性（里程碑）。

import { useState } from 'react';
import { Pause, Pencil, Play, Trash2, Check } from 'lucide-react';
import { useStore } from '../store/store';
import { AttrBadge, Btn, Card, EmptyState, Field, Modal, ProgressBar, SectionTitle } from '../components/ui';
import type { Goal, GoalType, Milestone } from '../types';
import { todayStr } from '../lib/dates';
import { fmtXP } from '../lib/xp';
import { newId } from '../lib/defaults';

const TYPE_LABELS: Record<GoalType, string> = {
  TIME: '时间目标',
  COUNT: '次数目标',
  XP: '经验目标',
  MILESTONE: '阶段目标',
};

interface GoalProgress {
  value: number;
  target: number;
  pct: number;
  label: string;
}

/** 目标进度（由关联活动自动计算） */
function computeProgress(
  goal: Goal,
  ctx: {
    records: ReturnType<typeof useStore.getState>['activityRecords'];
    completions: ReturnType<typeof useStore.getState>['questCompletions'];
    challenges: ReturnType<typeof useStore.getState>['challenges'];
    attributes: ReturnType<typeof useStore.getState>['attributes'];
  },
): GoalProgress {
  const target = Math.max(0.01, goal.targetValue);
  const inGoal = (allocations: Array<{ attributeId: number; weight: number }>) =>
    allocations.some((al) => goal.attributeIds.includes(al.attributeId) && al.weight > 0);

  switch (goal.goalType) {
    case 'TIME': {
      const mins = ctx.records
        .filter((r) => r.effectiveMinutes > 0 && inGoal(r.attributeAllocations))
        .reduce((s, r) => s + r.effectiveMinutes, 0);
      const value = mins / 60; // 小时
      return { value, target, pct: Math.min(1, value / target), label: `${value.toFixed(1)} / ${target} 小时` };
    }
    case 'COUNT': {
      const actCount = ctx.records.filter((r) => r.effectiveMinutes > 0 && inGoal(r.attributeAllocations)).length;
      const questIds = new Set(
        ctx.challenges
          .filter((c) => inGoal(c.attributeAllocations))
          .map((c) => c.id),
      );
      const questCount = ctx.completions.filter((q) => questIds.has(q.challengeId)).length;
      const value = actCount + questCount;
      return { value, target, pct: Math.min(1, value / target), label: `${value} / ${target} 次` };
    }
    case 'XP': {
      const value = ctx.attributes
        .filter((a) => goal.attributeIds.includes(a.id!))
        .reduce((s, a) => s + a.currentXP, 0) / 100;
      return {
        value,
        target,
        pct: Math.min(1, value / target),
        label: `${fmtXP(Math.round(value * 100))} / ${target} XP`,
      };
    }
    case 'MILESTONE': {
      const done = goal.milestones.filter((m) => m.done).length;
      const total = Math.max(1, goal.milestones.length);
      const value = done;
      return { value, target: total, pct: done / total, label: `${done} / ${total} 项里程碑` };
    }
  }
}

interface GoalFormState {
  title: string;
  description: string;
  goalType: GoalType;
  targetValue: number;
  attributeIds: number[];
  deadline: string | null;
  priority: '低' | '中' | '高';
  milestones: Milestone[];
}

const EMPTY_GOAL: GoalFormState = {
  title: '',
  description: '',
  goalType: 'TIME',
  targetValue: 100,
  attributeIds: [],
  deadline: null,
  priority: '中',
  milestones: [],
};

export function GoalsPage() {
  const {
    goals,
    attributes,
    activityRecords,
    questCompletions,
    challenges,
    createGoal,
    updateGoal,
    deleteGoal,
    setGoalStatus,
  } = useStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [form, setForm] = useState<GoalFormState>({ ...EMPTY_GOAL });

  const ctx = { records: activityRecords, completions: questCompletions, challenges, attributes };

  const active = goals.filter((g) => g.status === 'ACTIVE');
  const paused = goals.filter((g) => g.status === 'PAUSED');
  const done = goals.filter((g) => g.status === 'COMPLETED');

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_GOAL });
    setFormOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setForm({
      title: g.title,
      description: g.description,
      goalType: g.goalType,
      targetValue: g.targetValue,
      attributeIds: [...g.attributeIds],
      deadline: g.deadline,
      priority: g.priority,
      milestones: g.milestones.map((m) => ({ ...m })),
    });
    setFormOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      window.alert('请填写目标名称');
      return;
    }
    const unit =
      form.goalType === 'TIME' ? '小时' : form.goalType === 'COUNT' ? '次' : form.goalType === 'XP' ? 'XP' : '项';
    if (editing) {
      await updateGoal({
        ...editing,
        title: form.title.trim(),
        description: form.description,
        goalType: form.goalType,
        targetValue: form.targetValue,
        attributeIds: form.attributeIds,
        deadline: form.deadline,
        priority: form.priority,
        milestones: form.milestones,
        unit,
      });
    } else {
      await createGoal({
        title: form.title.trim(),
        description: form.description,
        goalType: form.goalType,
        targetValue: form.targetValue,
        attributeIds: form.attributeIds,
        deadline: form.deadline,
        priority: form.priority,
        milestones: form.milestones,
        unit,
      });
    }
    setFormOpen(false);
  };

  const renderGoal = (g: Goal) => {
    const p = computeProgress(g, ctx);
    const color = g.priority === '高' ? '#eb6263' : g.priority === '中' ? '#d4af37' : '#53c556';
    const overdue = g.deadline && g.deadline < todayStr() && g.status === 'ACTIVE';
    return (
      <Card key={g.id} className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm">{g.title}</h3>
              <span className="text-[10px] px-1.5 py-0.5 bg-white/5 text-[color:var(--color-muted)]">
                {TYPE_LABELS[g.goalType]}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 border" style={{ borderColor: `${color}66`, color }}>
                优先级 · {g.priority}
              </span>
            </div>
            {g.description && <p className="text-xs text-[color:var(--color-muted)] mt-1">{g.description}</p>}
          </div>
          {g.deadline && (
            <span
              className={`text-[11px] shrink-0 ${overdue ? 'text-[color:var(--color-down)]' : 'text-[color:var(--color-muted)]'}`}
            >
              {overdue ? '已逾期 · ' : '截止 '}
              {g.deadline}
            </span>
          )}
        </div>

        {g.attributeIds.length > 0 && (
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            {g.attributeIds.map((id) => {
              const attr = attributes.find((a) => a.id === id);
              return attr ? <AttrBadge key={id} name={attr.name} color={attr.color} /> : null;
            })}
          </div>
        )}

        <div className="mt-3">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-[color:var(--color-muted)]">进度</span>
            <span className="tabular">{p.label}</span>
          </div>
          <ProgressBar value={p.pct} color={color} />
        </div>

        {g.goalType === 'MILESTONE' && g.milestones.length > 0 && (
          <ul className="mt-3 space-y-1">
            {g.milestones.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-xs">
                <button
                  className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                    m.done ? 'border-[color:var(--color-up)] text-[color:var(--color-up)]' : 'border-[color:var(--color-edge)]'
                  }`}
                  onClick={() => {
                    const milestones = g.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x));
                    void updateGoal({ ...g, milestones });
                  }}
                  aria-label="切换里程碑"
                >
                  {m.done && <Check size={11} />}
                </button>
                <span className={m.done ? 'line-through text-[color:var(--color-muted)]' : ''}>{m.title}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end gap-1.5 mt-3">
          {g.status === 'ACTIVE' && (
            <Btn size="sm" variant="gold" onClick={() => void setGoalStatus(g.id!, 'COMPLETED')}>
              标记完成
            </Btn>
          )}
          {g.status === 'COMPLETED' && (
            <Btn size="sm" variant="ghost" onClick={() => void setGoalStatus(g.id!, 'ACTIVE')}>
              <Play size={13} /> 重新激活
            </Btn>
          )}
          {g.status === 'ACTIVE' && (
            <Btn size="sm" variant="ghost" onClick={() => void setGoalStatus(g.id!, 'PAUSED')}>
              <Pause size={13} /> 暂停
            </Btn>
          )}
          {g.status === 'PAUSED' && (
            <Btn size="sm" variant="ghost" onClick={() => void setGoalStatus(g.id!, 'ACTIVE')}>
              <Play size={13} /> 恢复
            </Btn>
          )}
          <Btn size="sm" variant="ghost" onClick={() => openEdit(g)}>
            <Pencil size={13} />
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            onClick={() => {
              if (window.confirm(`删除目标「${g.title}」？`)) void deleteGoal(g.id!);
            }}
          >
            <Trash2 size={13} />
          </Btn>
        </div>
      </Card>
    );
  };

  const renderSection = (title: string, subtitle: string, list: Goal[]) =>
    list.length > 0 ? (
      <div>
        <SectionTitle title={title} subtitle={subtitle} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{list.map(renderGoal)}</div>
      </div>
    ) : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[color:var(--color-muted)]">
          目标帮助你明确「为什么投入时间」· 目标本身不产生 XP，XP 仍来自活动与挑战
        </p>
        <Btn variant="gold" onClick={openCreate}>
          + 新建目标
        </Btn>
      </div>

      {goals.length === 0 ? (
        <Card>
          <EmptyState icon="🎯" title="还没有目标" hint="创建时间、次数、经验或阶段目标" />
        </Card>
      ) : (
        <>
          {renderSection('IN PROGRESS', `进行中 ${active.length} 个`, active)}
          {renderSection('PAUSED', `已暂停 ${paused.length} 个`, paused)}
          {renderSection('COMPLETED', `已完成 ${done.length} 个`, done)}
        </>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? '编辑目标' : '新建目标'} wide>
        <div className="space-y-4">
          <Field label="目标名称 *">
            <input
              className="rpg-input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="例如：音乐制作累计学习 100 小时"
            />
          </Field>
          <Field label="目标描述（选填）">
            <input
              className="rpg-input"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(TYPE_LABELS) as GoalType[]).map((t) => (
              <button
                key={t}
                onClick={() => setForm((f) => ({ ...f, goalType: t }))}
                className={`border px-3 py-2.5 text-left transition-colors ${
                  form.goalType === t
                    ? 'border-[color:var(--color-gold)] bg-[color:var(--color-gold)]/8'
                    : 'border-[color:var(--color-edge)] hover:border-[#3a4052]'
                }`}
              >
                <p className="text-sm font-semibold">{TYPE_LABELS[t]}</p>
                <p className="text-[10px] text-[color:var(--color-muted)] mt-0.5">
                  {t === 'TIME'
                    ? '累计投入小时数'
                    : t === 'COUNT'
                      ? '活动/挑战次数'
                      : t === 'XP'
                        ? '属性当前 XP 之和'
                        : '手动里程碑清单'}
                </p>
              </button>
            ))}
          </div>

          {form.goalType !== 'MILESTONE' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="目标数值 *">
                <input
                  type="number"
                  min={1}
                  className="rpg-input"
                  value={form.targetValue}
                  onChange={(e) => setForm((f) => ({ ...f, targetValue: Math.max(0, Number(e.target.value)) }))}
                />
              </Field>
              <Field label="截止日期（选填）">
                <input
                  type="date"
                  className="rpg-input"
                  value={form.deadline ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value || null }))}
                />
              </Field>
            </div>
          )}

          <Field label="关联属性（进度由这些属性的活动自动更新）">
            <div className="flex flex-wrap gap-1.5">
              {attributes
                .filter((a) => a.isActive)
                .map((attr) => {
                  const on = form.attributeIds.includes(attr.id!);
                  return (
                    <button
                      key={attr.id}
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          attributeIds: on
                            ? f.attributeIds.filter((id) => id !== attr.id)
                            : [...f.attributeIds, attr.id!],
                        }))
                      }
                      className={`text-xs px-2.5 py-1 border transition-colors ${
                        on ? 'text-[color:var(--color-ink)]' : 'border-[color:var(--color-edge)] text-[color:var(--color-muted)]'
                      }`}
                      style={on ? { borderColor: `${attr.color}88`, backgroundColor: `${attr.color}14` } : undefined}
                    >
                      {attr.icon} {attr.name}
                    </button>
                  );
                })}
            </div>
          </Field>

          <Field label="优先级">
            <div className="flex gap-2">
              {(['低', '中', '高'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setForm((f) => ({ ...f, priority: p }))}
                  className={`flex-1 border px-3 py-2 text-sm transition-colors ${
                    form.priority === p
                      ? 'border-[color:var(--color-gold)] bg-[color:var(--color-gold)]/8'
                      : 'border-[color:var(--color-edge)] hover:border-[#3a4052]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </Field>

          {form.goalType === 'MILESTONE' && (
            <Field label="里程碑清单" hint="例如：雅思 6.5 / 完成独立项目 / 制作一首完整作品">
              <div className="space-y-1.5">
                {form.milestones.map((m) => (
                  <div key={m.id} className="flex gap-2">
                    <input
                      className="rpg-input flex-1"
                      value={m.title}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          milestones: f.milestones.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)),
                        }))
                      }
                    />
                    <Btn
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setForm((f) => ({ ...f, milestones: f.milestones.filter((x) => x.id !== m.id) }))
                      }
                    >
                      删除
                    </Btn>
                  </div>
                ))}
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setForm((f) => ({ ...f, milestones: [...f.milestones, { id: newId(), title: '', done: false }] }))
                  }
                >
                  + 添加里程碑
                </Btn>
              </div>
            </Field>
          )}

          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setFormOpen(false)}>
              取消
            </Btn>
            <Btn variant="gold" onClick={() => void save()}>
              保存目标
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
