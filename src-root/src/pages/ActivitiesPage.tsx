// ACTIVITIES —— 活动记录与自由补录
// 三种记录方式：计时器记录（TIMER）/ 事后补录（MANUAL）/ 成果记录（无时间投入）。
// 支持补录任意历史日期；只填日期时默认当天 12:00 并标记为估算时间。

import { useMemo, useState } from 'react';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { useStore } from '../store/store';
import { AllocationsEditor } from '../components/AllocationsEditor';
import { Btn, Card, EmptyState, Field, Modal, SectionTitle, XPText } from '../components/ui';
import type { ActivityRecord, AttributeAllocation } from '../types';
import { DEFAULT_ACTIVITY_SUGGESTIONS } from '../lib/defaults';
import { dateStrToTimestamp, fmtDateTime, fmtMinutes, todayStr } from '../lib/dates';
import { fmtXP, minutesToBaseXP100 } from '../lib/xp';
import { newId } from '../lib/defaults';

interface FormState {
  activityName: string;
  activityDate: string;
  timeStr: string | null;
  minutes: number;
  isResultOnly: boolean;
  allocations: AttributeAllocation[];
  description: string;
  learningNotes: string;
  reflection: string;
  questId: number | null;
}

const EMPTY_FORM: FormState = {
  activityName: '',
  activityDate: todayStr(),
  timeStr: null,
  minutes: 0,
  isResultOnly: false,
  allocations: [],
  description: '',
  learningNotes: '',
  reflection: '',
  questId: null,
};

export function ActivitiesPage() {
  const {
    attributes,
    activityRecords,
    xpHistoryEntries,
    challenges,
    settings,
    createActivity,
    updateActivity,
    deleteActivity,
    updateSettings,
  } = useStore();

  const [tab, setTab] = useState<'form' | 'list' | 'templates'>('form');
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  // 列表筛选
  const [fType, setFType] = useState<'ALL' | 'TIMER' | 'MANUAL'>('ALL');
  const [fAttr, setFAttr] = useState<number | 'all'>('all');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');
  const [fText, setFText] = useState('');

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const base100 = useMemo(() => {
    if (form.isResultOnly || form.minutes <= 0) return 0;
    return minutesToBaseXP100(form.minutes, settings.xpMinutesPerXP);
  }, [form.isResultOnly, form.minutes, settings.xpMinutesPerXP]);

  // 建议活动名（基于已选属性）
  const suggestions = useMemo(() => {
    const setNames = new Set<string>();
    for (const alloc of form.allocations) {
      const attr = attributes.find((a) => a.id === alloc.attributeId);
      if (!attr) continue;
      for (const s of DEFAULT_ACTIVITY_SUGGESTIONS[attr.englishName] ?? []) setNames.add(s);
    }
    return [...setNames].slice(0, 14);
  }, [form.allocations, attributes]);

  const resetForm = () => {
    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setTab('form');
  };

  const validate = (): string | null => {
    if (!form.activityName.trim()) return '请填写活动名称';
    if (!form.isResultOnly && form.minutes <= 0) return '请填写投入时间（分钟）';
    if (!form.isResultOnly && form.allocations.length === 0) return '需要获得 XP 时请关联至少一个属性';
    return null;
  };

  const buildRecord = (): ActivityRecord => {
    const ts = form.timeStr
      ? dateStrToTimestamp(form.activityDate, form.timeStr)
      : dateStrToTimestamp(form.activityDate, null);
    const isEstimated = form.timeStr === null;
    return {
      id: editingId ?? undefined,
      activityName: form.activityName.trim(),
      recordType: 'MANUAL',
      activityDate: form.activityDate,
      actualTimestamp: ts.toISOString(),
      effectiveMinutes: form.isResultOnly ? 0 : form.minutes,
      isEstimated,
      attributeAllocations: form.isResultOnly ? [] : form.allocations,
      description: form.description,
      learningNotes: form.learningNotes,
      reflection: form.reflection,
      questCompletionId: null,
      createdAt: '',
      updatedAt: '',
    };
  };

  const handleSave = async () => {
    const err = validate();
    if (err) {
      window.alert(err);
      return;
    }
    if (editingId !== null) {
      const original = activityRecords.find((r) => r.id === editingId);
      if (!original) return;
      const rec = buildRecord();
      rec.recordType = original.recordType;
      rec.questCompletionId = original.questCompletionId;
      await updateActivity(rec);
      resetForm();
      setTab('list');
      return;
    }
    const rec = buildRecord();
    rec.recordType = 'MANUAL';
    // 成果记录可关联挑战任务（按挑战规则结算）
    const questId = form.questId ?? null;
    await createActivity(rec, questId);
    resetForm();
    setTab('list');
  };

  const startEdit = (record: ActivityRecord) => {
    setEditingId(record.id!);
    setForm({
      activityName: record.activityName,
      activityDate: record.activityDate,
      timeStr: record.isEstimated ? null : new Date(record.actualTimestamp).toTimeString().slice(0, 5),
      minutes: record.effectiveMinutes,
      isResultOnly: record.effectiveMinutes <= 0,
      allocations: record.attributeAllocations.map((a) => ({ ...a })),
      description: record.description,
      learningNotes: record.learningNotes,
      reflection: record.reflection,
      questId: null,
    });
    setTab('form');
  };

  const filtered = useMemo(() => {
    return [...activityRecords]
      .filter((r) => {
        if (fType !== 'ALL' && r.recordType !== fType) return false;
        if (fAttr !== 'all' && !r.attributeAllocations.some((a) => a.attributeId === fAttr)) return false;
        if (fFrom && r.activityDate < fFrom) return false;
        if (fTo && r.activityDate > fTo) return false;
        if (fText && !r.activityName.toLowerCase().includes(fText.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => new Date(b.actualTimestamp).getTime() - new Date(a.actualTimestamp).getTime());
  }, [activityRecords, fType, fAttr, fFrom, fTo, fText]);

  const detail = detailId !== null ? activityRecords.find((r) => r.id === detailId) : null;
  const detailXP = useMemo(() => {
    if (!detail) return [];
    return xpHistoryEntries
      .filter((e) => e.sourceId === `act:${detail.id}`)
      .map((e) => ({ attributeId: e.attributeId, amount100: e.changeAmount }));
  }, [detail, xpHistoryEntries]);

  const activeQuests = challenges.filter(
    (c) => c.status === 'ACTIVE' || c.repeatType === 'DAILY' || c.repeatType === 'WEEKLY',
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-1 flex-wrap">
        {(
          [
            ['form', '📝 新记录'],
            ['list', '📋 记录列表'],
            ['templates', '🗂 权重模板'],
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

      {/* ---------- 新记录 / 编辑 ---------- */}
      {tab === 'form' && (
        <Card className="p-5 max-w-2xl">
          <SectionTitle
            title={editingId !== null ? 'EDIT ACTIVITY' : 'NEW ACTIVITY'}
            subtitle={
              editingId !== null
                ? '修改后系统按实际活动时间重新计算 XP 与衰减'
                : '支持补录任意历史日期 · 只填日期时默认当天 12:00 并标记为估算'
            }
            right={
              editingId !== null ? (
                <Btn size="sm" variant="ghost" onClick={resetForm}>
                  取消编辑
                </Btn>
              ) : undefined
            }
          />
          <div className="space-y-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Field label="活动名称 *">
                  <input
                    className="rpg-input"
                    value={form.activityName}
                    onChange={(e) => set({ activityName: e.target.value })}
                    placeholder="例如：英语学习 / 参观美术馆"
                  />
                </Field>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[color:var(--color-muted)] pb-2.5 shrink-0">
                <input
                  type="checkbox"
                  checked={form.isResultOnly}
                  onChange={(e) => set({ isResultOnly: e.target.checked })}
                />
                仅记录成果（不填时间）
              </label>
            </div>

            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 -mt-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => set({ activityName: s })}
                    className="text-xs border border-[color:var(--color-edge)] px-2.5 py-1 hover:border-[color:var(--color-cyan)] text-[color:var(--color-muted)] hover:text-[color:var(--color-ice)] transition-colors"
                    style={{ clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="活动日期 *">
                <input
                  type="date"
                  className="rpg-input"
                  value={form.activityDate}
                  onChange={(e) => set({ activityDate: e.target.value })}
                />
              </Field>
              {!form.isResultOnly && (
                <>
                  <Field label="具体时间（可选）">
                    <input
                      type="time"
                      className="rpg-input"
                      value={form.timeStr ?? ''}
                      onChange={(e) => set({ timeStr: e.target.value || null })}
                    />
                  </Field>
                  <Field label="投入时间（分钟）*">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="rpg-input"
                      value={form.minutes}
                      onChange={(e) => set({ minutes: Math.max(0, Number(e.target.value)) })}
                    />
                  </Field>
                </>
              )}
            </div>
            <p className="text-[11px] text-[color:var(--color-muted)] -mt-2">
              {form.isResultOnly
                ? '成果记录不填写投入时间；无时间投入且无任务奖励时不自动产生 XP。'
                : `基础 XP：${fmtXP(base100)} XP（每 ${settings.xpMinutesPerXP} 分钟 = 1 XP，按比例计算）`}
            </p>

            {!form.isResultOnly && (
              <AllocationsEditor
                allocations={form.allocations}
                onChange={(allocations) => set({ allocations })}
                attributes={attributes}
                base100={base100}
                baseLabel="本活动基础 XP"
              />
            )}

            {form.isResultOnly && (
              <Field label="关联挑战任务（可选）" hint="关联后按挑战任务规则结算奖励；同一单次任务只能领取一次">
                <select
                  className="rpg-input"
                  value={form.questId ?? ''}
                  onChange={(e) => set({ questId: e.target.value ? Number(e.target.value) : null })}
                >
                  <option value="">不关联</option>
                  {activeQuests.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.title}（{q.difficulty} +{q.baseRewardXP} XP）
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="活动内容（选填）">
                <input
                  className="rpg-input"
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                  placeholder="做了什么"
                />
              </Field>
              <Field label="学到的东西（选填）">
                <input
                  className="rpg-input"
                  value={form.learningNotes}
                  onChange={(e) => set({ learningNotes: e.target.value })}
                />
              </Field>
            </div>
            <Field label="个人总结（选填）">
              <textarea
                className="rpg-input"
                value={form.reflection}
                onChange={(e) => set({ reflection: e.target.value })}
              />
            </Field>

            <div className="flex justify-end gap-2">
              <Btn onClick={resetForm} variant="ghost">
                清空
              </Btn>
              <Btn variant="gold" onClick={handleSave}>
                {editingId !== null ? '保存修改' : '保存记录'}
              </Btn>
            </div>
          </div>
        </Card>
      )}

      {/* ---------- 记录列表 ---------- */}
      {tab === 'list' && (
        <Card className="p-5">
          <SectionTitle title="ACTIVITY LOG" subtitle={`共 ${filtered.length} 条记录`} />
          <div className="flex gap-2 flex-wrap mb-4">
            <select className="rpg-input w-auto text-xs py-1.5" value={fType} onChange={(e) => setFType(e.target.value as typeof fType)}>
              <option value="ALL">全部类型</option>
              <option value="TIMER">计时器</option>
              <option value="MANUAL">补录/成果</option>
            </select>
            <select className="rpg-input w-auto text-xs py-1.5" value={String(fAttr)} onChange={(e) => setFAttr(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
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
            <div className="relative flex-1 min-w-[140px]">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--color-muted)]" />
              <input
                className="rpg-input pl-8 text-xs py-1.5"
                placeholder="搜索活动名"
                value={fText}
                onChange={(e) => setFText(e.target.value)}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon="📝" title="没有匹配的记录" hint="切换筛选条件或新建记录" />
          ) : (
            <div className="space-y-1.5">
              {filtered.slice(0, 100).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center gap-3 px-3 py-2.5 bg-[color:var(--color-panel2)] border border-[color:var(--color-edge)] hover:border-[color:var(--color-edge2)] hover:bg-[#16223c] transition-colors"
                  style={{ borderLeft: '3px solid var(--color-edge2)' }}
                >
                  <button className="flex-1 text-left min-w-0" onClick={() => setDetailId(r.id!)}>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 border border-[color:var(--color-edge2)] text-[color:var(--color-ice)] shrink-0"
                        style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.12em' }}
                      >
                        {r.recordType}
                      </span>
                      <p className="text-sm font-semibold truncate">{r.activityName}</p>
                      {r.isEstimated && (
                        <span className="text-[10px] text-[color:var(--color-gold)] shrink-0">估算</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[color:var(--color-muted)] mt-0.5">
                      {fmtDateTime(r.actualTimestamp)}
                      {r.effectiveMinutes > 0 && ` · ${fmtMinutes(r.effectiveMinutes)}`}
                      {r.questCompletionId && ' · 含挑战奖励'}
                    </p>
                  </button>
                  <span className="text-xs tabular shrink-0">
                    {xpHistoryEntries
                      .filter((e) => e.sourceId === `act:${r.id}`)
                      .reduce((s, e) => s + e.changeAmount, 0) > 0 ? (
                      <XPText
                        amount100={xpHistoryEntries
                          .filter((e) => e.sourceId === `act:${r.id}`)
                          .reduce((s, e) => s + e.changeAmount, 0)}
                        signed
                      />
                    ) : null}
                  </span>
                  {r.recordType !== 'TIMER' ? (
                    <button
                      className="p-1.5 hover:bg-white/5 text-[color:var(--color-muted)] hover:text-[color:var(--color-ice)]"
                      onClick={() => startEdit(r)}
                      aria-label="编辑"
                    >
                      <Pencil size={14} />
                    </button>
                  ) : (
                    <span className="w-7" />
                  )}
                  <button
                    className="p-1.5 hover:bg-white/5 text-[color:var(--color-muted)] hover:text-[color:var(--color-down)]"
                    onClick={() => {
                      if (window.confirm(`删除活动「${r.activityName}」？相关 XP 将重新计算。`)) {
                        void deleteActivity(r.id!);
                      }
                    }}
                    aria-label="删除"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ---------- 权重模板 ---------- */}
      {tab === 'templates' && (
        <Card className="p-5 max-w-2xl">
          <SectionTitle title="WEIGHT TEMPLATES" subtitle="将属性权重配置保存为模板，下次创建活动时自动载入" />
          <div className="space-y-3">
            {settings.templates.length === 0 && (
              <EmptyState icon="🗂" title="还没有模板" hint="在下方输入模板名称与权重配置并保存" />
            )}
            {settings.templates.map((tpl) => (
              <div
                key={tpl.id}
                className="px-3 py-2.5 bg-[color:var(--color-panel2)] border border-[color:var(--color-edge)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{tpl.name}</p>
                  <p className="text-[11px] text-[color:var(--color-muted)] truncate">
                    {tpl.allocations
                      .map((al) => {
                        const attr = attributes.find((a) => a.id === al.attributeId);
                        return attr ? `${attr.name} ${al.weight}%` : '';
                      })
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      set({ allocations: tpl.allocations.map((a) => ({ ...a })) });
                      setTab('form');
                    }}
                  >
                    使用
                  </Btn>
                  <Btn
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      void updateSettings({
                        templates: settings.templates.filter((t) => t.id !== tpl.id),
                      })
                    }
                  >
                    删除
                  </Btn>
                </div>
              </div>
            ))}
          </div>
          <TemplateForm />
        </Card>
      )}

      {/* ---------- 详情 ---------- */}
      <Modal open={detail !== null} onClose={() => setDetailId(null)} title="活动详情">
        {detail && (
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-lg font-bold">{detail.activityName}</p>
              <p className="text-xs text-[color:var(--color-muted)] mt-0.5">
                {detail.recordType} · 活动时间 {fmtDateTime(detail.actualTimestamp)}
                {detail.isEstimated ? '（估算）' : ''} · 录入 {fmtDateTime(detail.createdAt)} · 修改{' '}
                {fmtDateTime(detail.updatedAt)}
              </p>
            </div>
            {detail.effectiveMinutes > 0 && (
              <p>
                有效投入：<b className="tabular">{fmtMinutes(detail.effectiveMinutes)}</b>
              </p>
            )}
            {detailXP.length > 0 && (
              <div>
                <p className="rpg-field-label">经验结算</p>
                {detailXP.map((g) => {
                  const attr = attributes.find((a) => a.id === g.attributeId);
                  return (
                    <div key={g.attributeId} className="flex justify-between py-1 border-b border-[color:var(--color-edge)]">
                      <span>{attr ? `${attr.icon} ${attr.name}` : `属性#${g.attributeId}`}</span>
                      <XPText amount100={g.amount100} signed />
                    </div>
                  );
                })}
              </div>
            )}
            {detail.description && (
              <p>
                <span className="rpg-field-label">活动内容</span>
                {detail.description}
              </p>
            )}
            {detail.learningNotes && (
              <p>
                <span className="rpg-field-label">学到的东西</span>
                {detail.learningNotes}
              </p>
            )}
            {detail.reflection && (
              <p>
                <span className="rpg-field-label">个人总结</span>
                {detail.reflection}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

/** 模板创建表单 */
function TemplateForm() {
  const { attributes, settings, updateSettings } = useStore();
  const [name, setName] = useState('');
  const [allocations, setAllocations] = useState<AttributeAllocation[]>([]);

  const save = async () => {
    if (!name.trim()) {
      window.alert('请填写模板名称');
      return;
    }
    await updateSettings({
      templates: [...settings.templates, { id: newId(), name: name.trim(), allocations }],
    });
    setName('');
    setAllocations([]);
  };

  return (
    <div className="mt-5 border-t border-[color:var(--color-edge)] pt-4 space-y-3">
      <Field label="新模板名称">
        <input className="rpg-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：参观展览" />
      </Field>
      <AllocationsEditor allocations={allocations} onChange={setAllocations} attributes={attributes} />
      <Btn variant="gold" onClick={() => void save()} disabled={!name.trim() || allocations.length === 0}>
        保存模板
      </Btn>
    </div>
  );
}
