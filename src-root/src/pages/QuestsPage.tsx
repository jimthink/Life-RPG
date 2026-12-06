// QUESTS —— 挑战任务系统
// 任务类型：普通（单次）/ 每日 / 每周 / 长期 / 成就任务。
// 与计时活动使用完全相同的属性权重系统；防止重复领取奖励。

import { useMemo, useState } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { useStore } from '../store/store';
import { AllocationsEditor } from '../components/AllocationsEditor';
import { AttrBadge, Btn, Card, EmptyState, Field, Modal, SectionTitle } from '../components/ui';
import type { Challenge, Difficulty, RepeatType } from '../types';
import { fmtDateTime, todayStr, weekKeyOf } from '../lib/dates';
import { fmtXP, XP_TO_100 } from '../lib/xp';

const DIFFICULTIES: Difficulty[] = ['普通', '中等', '高难', '重大成就'];
const REPEAT_LABELS: Record<RepeatType, string> = {
  ONCE: '普通挑战',
  DAILY: '每日任务',
  WEEKLY: '每周任务',
  LONG: '长期挑战',
};

interface QuestFormState {
  title: string;
  description: string;
  difficulty: Difficulty;
  baseRewardXP: number;
  allocations: Challenge['attributeAllocations'];
  repeatType: RepeatType;
  targetCount: number;
  dueDate: string | null;
}

const EMPTY_QUEST: QuestFormState = {
  title: '',
  description: '',
  difficulty: '普通',
  baseRewardXP: 1,
  allocations: [],
  repeatType: 'ONCE',
  targetCount: 1,
  dueDate: null,
};

export function QuestsPage() {
  const {
    challenges,
    questCompletions,
    attributes,
    settings,
    createChallenge,
    updateChallenge,
    deleteChallenge,
    completeChallenge,
  } = useStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Challenge | null>(null);
  const [form, setForm] = useState<QuestFormState>({ ...EMPTY_QUEST });

  const today = todayStr();
  const weekKey = weekKeyOf(new Date());

  const progressOf = (c: Challenge): { done: number; target: number } => {
    const target = Math.max(1, c.targetCount || 1);
    if (c.repeatType === 'DAILY') {
      const done = questCompletions.filter((q) => q.challengeId === c.id && q.periodKey === today).length;
      return { done, target };
    }
    if (c.repeatType === 'WEEKLY') {
      const done = questCompletions.filter((q) => q.challengeId === c.id && q.periodKey === weekKey).length;
      return { done, target };
    }
    return { done: c.status === 'COMPLETED' ? 1 : 0, target: 1 };
  };

  const canComplete = (c: Challenge): boolean => {
    const { done, target } = progressOf(c);
    return done < target;
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_QUEST });
    setFormOpen(true);
  };

  const openEdit = (c: Challenge) => {
    setEditing(c);
    setForm({
      title: c.title,
      description: c.description,
      difficulty: c.difficulty,
      baseRewardXP: c.baseRewardXP,
      allocations: c.attributeAllocations.map((a) => ({ ...a })),
      repeatType: c.repeatType,
      targetCount: c.targetCount,
      dueDate: c.dueDate,
    });
    setFormOpen(true);
  };

  const setDifficulty = (d: Difficulty) => {
    setForm((f) => ({ ...f, difficulty: d, baseRewardXP: settings.defaultRewards[d] ?? f.baseRewardXP }));
  };

  const save = async () => {
    if (!form.title.trim()) {
      window.alert('请填写任务名称');
      return;
    }
    if (form.allocations.length === 0) {
      window.alert('请关联至少一个属性');
      return;
    }
    if (editing) {
      await updateChallenge({
        ...editing,
        title: form.title.trim(),
        description: form.description,
        difficulty: form.difficulty,
        baseRewardXP: form.baseRewardXP,
        attributeAllocations: form.allocations,
        repeatType: form.repeatType,
        targetCount: form.targetCount,
        dueDate: form.dueDate,
      });
    } else {
      await createChallenge({
        title: form.title.trim(),
        description: form.description,
        difficulty: form.difficulty,
        baseRewardXP: form.baseRewardXP,
        attributeAllocations: form.allocations,
        repeatType: form.repeatType,
        targetCount: form.targetCount,
        dueDate: form.dueDate,
      });
    }
    setFormOpen(false);
  };

  const base100 = useMemo(() => XP_TO_100(form.baseRewardXP), [form.baseRewardXP]);

  const groups = useMemo(() => {
    const active = challenges.filter((c) => c.status === 'ACTIVE');
    return {
      once: active.filter((c) => c.repeatType === 'ONCE' || c.repeatType === 'LONG'),
      daily: active.filter((c) => c.repeatType === 'DAILY'),
      weekly: active.filter((c) => c.repeatType === 'WEEKLY'),
      done: challenges.filter((c) => c.status === 'COMPLETED'),
    };
  }, [challenges]);

  const completionsSorted = useMemo(
    () => [...questCompletions].sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()),
    [questCompletions],
  );

  const renderCard = (c: Challenge) => {
    const { done, target } = progressOf(c);
    const attrById = (id: number) => attributes.find((a) => a.id === id);
    return (
      <Card key={c.id} className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm">{c.title}</h3>
              <span className="text-[10px] px-1.5 py-0.5 border border-[color:var(--color-gold)] text-[color:var(--color-gold)]">
                {c.difficulty}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 bg-white/5 text-[color:var(--color-muted)]">
                {REPEAT_LABELS[c.repeatType]}
              </span>
            </div>
            {c.description && (
              <p className="text-xs text-[color:var(--color-muted)] mt-1">{c.description}</p>
            )}
          </div>
          <p className="text-sm font-bold tabular text-[color:var(--color-gold)] shrink-0">
            +{c.baseRewardXP} XP
          </p>
        </div>

        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          {c.attributeAllocations.map((al) => {
            const attr = attrById(al.attributeId);
            return attr ? <AttrBadge key={al.attributeId} name={`${attr.name} ${al.weight}%`} color={attr.color} /> : null;
          })}
          {c.repeatType === 'LONG' && c.dueDate && (
            <span className="text-[10px] text-[color:var(--color-muted)]">截止 {c.dueDate}</span>
          )}
        </div>

        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-2">
            {(c.repeatType === 'DAILY' || c.repeatType === 'WEEKLY') && (
              <span className="text-xs text-[color:var(--color-muted)]">
                本周期 {done}/{target}
                {done >= target && ' ✓'}
              </span>
            )}
            {c.repeatType !== 'DAILY' && c.repeatType !== 'WEEKLY' && c.status === 'COMPLETED' && (
              <span className="text-xs text-[color:var(--color-up)]">已完成 {fmtDateTime(c.completedAt)}</span>
            )}
          </div>
          <div className="flex gap-1.5">
            {c.status === 'ACTIVE' && (
              <Btn
                size="sm"
                variant="gold"
                disabled={!canComplete(c)}
                onClick={() => void completeChallenge(c.id!)}
              >
                <Check size={14} /> 完成
              </Btn>
            )}
            <Btn size="sm" variant="ghost" onClick={() => openEdit(c)}>
              <Pencil size={13} />
            </Btn>
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => {
                if (window.confirm(`删除挑战「${c.title}」？历史完成记录与 XP 将保留。`)) {
                  void deleteChallenge(c.id!);
                }
              }}
            >
              <Trash2 size={13} />
            </Btn>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[color:var(--color-muted)]">
          挑战任务与计时活动使用相同的属性权重系统 · 每日/每周任务按周期重置
        </p>
        <Btn variant="gold" onClick={openCreate}>
          + 新建挑战
        </Btn>
      </div>

      {groups.once.length === 0 && groups.daily.length === 0 && groups.weekly.length === 0 && groups.done.length === 0 ? (
        <Card>
          <EmptyState icon="📜" title="还没有挑战任务" hint="创建普通挑战、每日任务或每周任务" />
        </Card>
      ) : (
        <>
          {groups.once.length > 0 && (
            <div>
              <SectionTitle title="ACTIVE QUESTS" subtitle="普通挑战 · 长期挑战" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{groups.once.map(renderCard)}</div>
            </div>
          )}
          {groups.daily.length > 0 && (
            <div>
              <SectionTitle title="DAILY QUESTS" subtitle="每日任务（每天重置）" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{groups.daily.map(renderCard)}</div>
            </div>
          )}
          {groups.weekly.length > 0 && (
            <div>
              <SectionTitle title="WEEKLY QUESTS" subtitle="每周任务（每周一重置）" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{groups.weekly.map(renderCard)}</div>
            </div>
          )}
          {groups.done.length > 0 && (
            <div>
              <SectionTitle title="COMPLETED" subtitle="已完成的单次挑战" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 opacity-70">{groups.done.map(renderCard)}</div>
            </div>
          )}
        </>
      )}

      {completionsSorted.length > 0 && (
        <Card className="p-5">
          <SectionTitle title="COMPLETION HISTORY" subtitle="任务完成记录（防止重复领取的依据）" />
          <ul className="divide-y divide-[color:var(--color-edge)]">
            {completionsSorted.slice(0, 30).map((q) => {
              const c = challenges.find((ch) => ch.id === q.challengeId);
              return (
                <li key={q.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">
                    {c ? c.title : '（已删除的任务）'}
                    <span className="text-[10px] text-[color:var(--color-muted)] ml-2">
                      {q.periodKey === 'once' ? '单次' : q.periodKey}
                    </span>
                  </span>
                  <span className="tabular text-xs text-[color:var(--color-up)] shrink-0">
                    +{fmtXP(q.rewardXP100)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* 新建 / 编辑任务 */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? '编辑挑战' : '新建挑战'} wide>
        <div className="space-y-4">
          <Field label="任务名称 *">
            <input
              className="rpg-input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="例如：完成一次公开演讲"
            />
          </Field>
          <Field label="任务描述（选填）">
            <input
              className="rpg-input"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="例如：本周完成三次健身"
            />
          </Field>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                onClick={() => setDifficulty(d)}
                className={`border px-2 py-2 text-xs transition-colors ${
                  form.difficulty === d
                    ? 'border-[color:var(--color-gold)] bg-[color:var(--color-gold)]/8'
                    : 'border-[color:var(--color-edge)] hover:border-[#3a4052]'
                }`}
              >
                <p className="font-semibold">{d}</p>
                <p className="text-[10px] text-[color:var(--color-muted)] mt-0.5">
                  默认 +{settings.defaultRewards[d]} XP
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="基础奖励（XP，可修改）">
              <input
                type="number"
                min={0.01}
                step={0.5}
                className="rpg-input"
                value={form.baseRewardXP}
                onChange={(e) => setForm((f) => ({ ...f, baseRewardXP: Math.max(0, Number(e.target.value)) }))}
              />
            </Field>
            <Field label="任务类型">
              <select
                className="rpg-input"
                value={form.repeatType}
                onChange={(e) => setForm((f) => ({ ...f, repeatType: e.target.value as RepeatType }))}
              >
                <option value="ONCE">普通挑战（单次）</option>
                <option value="DAILY">每日任务</option>
                <option value="WEEKLY">每周任务</option>
                <option value="LONG">长期挑战（有截止日期）</option>
              </select>
            </Field>
            {(form.repeatType === 'DAILY' || form.repeatType === 'WEEKLY') && (
              <Field label="每周期完成次数">
                <input
                  type="number"
                  min={1}
                  className="rpg-input"
                  value={form.targetCount}
                  onChange={(e) => setForm((f) => ({ ...f, targetCount: Math.max(1, Math.round(Number(e.target.value))) }))}
                />
              </Field>
            )}
            {form.repeatType === 'LONG' && (
              <Field label="截止日期">
                <input
                  type="date"
                  className="rpg-input"
                  value={form.dueDate ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value || null }))}
                />
              </Field>
            )}
          </div>

          <AllocationsEditor
            allocations={form.allocations}
            onChange={(allocations) => setForm((f) => ({ ...f, allocations }))}
            attributes={attributes}
            base100={base100}
            baseLabel={`基础奖励 ${form.baseRewardXP} XP`}
          />

          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setFormOpen(false)}>
              取消
            </Btn>
            <Btn variant="gold" onClick={() => void save()}>
              保存任务
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
