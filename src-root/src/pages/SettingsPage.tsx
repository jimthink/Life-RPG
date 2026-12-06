// SETTINGS —— 系统设置
// 角色 / 属性管理 / XP与任务 / 计时器 / 音效动画 / 数据备份 / 关于

import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Moon, Upload, Volume2 } from 'lucide-react';
import { useStore } from '../store/store';
import { AttrDot, Btn, Card, Field, Modal, SectionTitle, Toggle } from '../components/ui';
import type { Attribute, ExportBundle } from '../types';
import { AVATAR_OPTIONS } from '../lib/defaults';
import { fmtDateTime } from '../lib/dates';
import { playAchievement, playXP, setSoundVolume } from '../audio/sound';

const COLOR_PRESETS = [
  '#4f8cff', '#e2509b', '#c4922e', '#b06fff', '#16a08f',
  '#53c556', '#eb6263', '#f08c3a', '#6b8e23', '#d4af37',
];

export function SettingsPage() {
  const store = useStore();
  const {
    attributes,
    settings,
    updateSettings,
    addAttribute,
    updateAttribute,
    setAttributeActive,
    moveAttribute,
    setRestMode,
    resetDefaults,
    exportJSON,
    importJSON,
    showNotice,
  } = store;

  const [editAttr, setEditAttr] = useState<Attribute | null>(null);
  const [attrForm, setAttrForm] = useState<Attribute | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sorted = [...attributes].sort((a, b) => a.sortOrder - b.sortOrder);

  const openEdit = (a: Attribute) => {
    setAttrForm({ ...a });
    setEditAttr(a);
  };

  const saveAttr = async () => {
    if (!attrForm) return;
    if (!attrForm.name.trim()) {
      window.alert('请填写属性名称');
      return;
    }
    await updateAttribute(attrForm);
    setEditAttr(null);
    setAttrForm(null);
  };

  const handleExport = async () => {
    try {
      const json = await exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `life-rpg-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('数据已导出');
    } catch (err) {
      window.alert(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as ExportBundle;
      if (
        !window.confirm(
          '导入将【覆盖】当前全部数据（建议先导出备份）。确定继续？',
        )
      ) {
        return;
      }
      await importJSON(bundle);
    } catch (err) {
      window.alert(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const setReward = (d: keyof typeof settings.defaultRewards, v: number) => {
    void updateSettings({
      defaultRewards: { ...settings.defaultRewards, [d]: v },
    });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      {/* ---------- 角色 ---------- */}
      <Card className="p-5">
        <SectionTitle title="CHARACTER" subtitle="角色信息" />
        <div className="flex items-start gap-4 flex-wrap">
          <div className="text-center">
            <p className="rpg-field-label text-center">头像</p>
            <div
              className="w-14 h-14 flex items-center justify-center text-3xl"
              style={{
                backgroundColor: 'rgba(217,182,74,0.08)',
                border: '1px solid rgba(217,182,74,0.4)',
                clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)',
              }}
            >
              {settings.avatar}
            </div>
            <div className="flex flex-wrap gap-1 mt-2 max-w-[240px]">
              {AVATAR_OPTIONS.map((a) => (
                <button
                  key={a}
                  onClick={() => void updateSettings({ avatar: a })}
                  className={`text-lg w-8 h-8 border transition-colors ${
                    settings.avatar === a ? 'border-[color:var(--color-gold)] bg-[color:var(--color-gold)]/10' : 'border-transparent hover:border-[color:var(--color-edge2)]'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 min-w-[200px]">
            <Field label="角色名称">
              <input
                className="rpg-input"
                value={settings.characterName}
                onChange={(e) => void updateSettings({ characterName: e.target.value })}
              />
            </Field>
          </div>
        </div>
      </Card>

      {/* ---------- 属性管理 ---------- */}
      <Card className="p-5">
        <SectionTitle
          title="ATTRIBUTES"
          subtitle={`共 ${attributes.length} 项属性（支持至少 12 项）· 建议停用而非删除，历史记录永久保留`}
          right={
            <Btn size="sm" variant="gold" onClick={() => void addAttribute({})}>
              + 添加属性
            </Btn>
          }
        />
        <div className="space-y-2">
          {sorted.map((a) => (
            <div
              key={a.id}
              className={`px-3 py-2.5 border flex items-center gap-3 flex-wrap ${
                a.isActive ? 'bg-[color:var(--color-panel2)] border-[color:var(--color-edge)]' : 'bg-[color:var(--color-bg)] border-[color:var(--color-edge)] opacity-60'
              }`}
            >
              <AttrDot color={a.color} size={10} />
              <span className="text-base">{a.icon}</span>
              <div className="flex-1 min-w-[130px]">
                <p className="text-sm font-semibold">
                  {a.name}
                  {!a.isActive && (
                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-white/5 text-[color:var(--color-muted)]">
                      已停用
                    </span>
                  )}
                  {a.restMode && (
                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-[color:var(--color-gold)]/10 text-[color:var(--color-gold)]">
                      ☾ 休息模式
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-[color:var(--color-muted)]">
                  {a.englishName} · 最近活动 {fmtDateTime(a.lastActivityAt)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Btn size="sm" variant="ghost" onClick={() => void moveAttribute(a.id!, -1)} disabled={sorted[0]?.id === a.id}>
                  <ArrowUp size={12} />
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => void moveAttribute(a.id!, 1)} disabled={sorted[sorted.length - 1]?.id === a.id}>
                  <ArrowDown size={12} />
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  title="休息模式：暂停该属性衰减"
                  onClick={() => void setRestMode(a.id!, !a.restMode)}
                >
                  <Moon size={12} className={a.restMode ? 'text-[color:var(--color-gold)]' : ''} />
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => openEdit(a)}>
                  编辑
                </Btn>
                <Btn
                  size="sm"
                  variant={a.isActive ? 'ghost' : 'gold'}
                  onClick={() => void setAttributeActive(a.id!, !a.isActive)}
                >
                  {a.isActive ? '停用' : '启用'}
                </Btn>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* ---------- XP 与任务 ---------- */}
      <Card className="p-5">
        <SectionTitle title="XP & QUESTS" subtitle="经验兑换与挑战默认奖励" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="经验兑换比例（每多少分钟 = 1 XP）" hint="修改后仅影响新记录；历史记录按保存时的计算保留">
            <input
              type="number"
              min={1}
              step={1}
              className="rpg-input"
              value={settings.xpMinutesPerXP}
              onChange={(e) => void updateSettings({ xpMinutesPerXP: Math.max(1, Number(e.target.value)) })}
            />
          </Field>
          <div>
            <p className="rpg-field-label">挑战任务默认基础奖励（XP）</p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(settings.defaultRewards) as Array<keyof typeof settings.defaultRewards>).map((d) => (
                <div key={d} className="flex items-center gap-2">
                  <span className="text-xs text-[color:var(--color-muted)] w-14">{d}</span>
                  <input
                    type="number"
                    min={0.01}
                    step={0.5}
                    className="rpg-input"
                    value={settings.defaultRewards[d]}
                    onChange={(e) => setReward(d, Math.max(0, Number(e.target.value)))}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* ---------- 计时器 ---------- */}
      <Card className="p-5">
        <SectionTitle title="TIMER MODES" subtitle="默认计时模式" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="短时专注（分钟）">
            <input
              type="number"
              min={1}
              className="rpg-input"
              value={settings.shortFocusMinutes}
              onChange={(e) => void updateSettings({ shortFocusMinutes: Math.max(1, Number(e.target.value)) })}
            />
          </Field>
          <Field label="短时休息（分钟）">
            <input
              type="number"
              min={1}
              className="rpg-input"
              value={settings.shortBreakMinutes}
              onChange={(e) => void updateSettings({ shortBreakMinutes: Math.max(1, Number(e.target.value)) })}
            />
          </Field>
          <Field label="标准专注（分钟）">
            <input
              type="number"
              min={1}
              className="rpg-input"
              value={settings.standardFocusMinutes}
              onChange={(e) => void updateSettings({ standardFocusMinutes: Math.max(1, Number(e.target.value)) })}
            />
          </Field>
          <Field label="标准休息（分钟）">
            <input
              type="number"
              min={1}
              className="rpg-input"
              value={settings.standardBreakMinutes}
              onChange={(e) => void updateSettings({ standardBreakMinutes: Math.max(1, Number(e.target.value)) })}
            />
          </Field>
        </div>
      </Card>

      {/* ---------- 音效与动画 ---------- */}
      <Card className="p-5">
        <SectionTitle title="SOUND & ANIMATION" subtitle="音效为程序合成，不使用商业游戏原声" />
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <Toggle
              checked={settings.soundEnabled}
              onChange={(v) => void updateSettings({ soundEnabled: v })}
              label="启用音效"
            />
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <Volume2 size={15} className="text-[color:var(--color-muted)]" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.volume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  setSoundVolume(v);
                  void updateSettings({ volume: v });
                }}
                className="flex-1"
              />
              <span className="text-xs tabular w-8 text-right text-[color:var(--color-muted)]">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => {
                if (settings.soundEnabled) {
                  playXP();
                  setTimeout(() => playAchievement(), 350);
                }
              }}
            >
              测试音效
            </Btn>
          </div>
          <Toggle
            checked={settings.animationsEnabled}
            onChange={(v) => void updateSettings({ animationsEnabled: v })}
            label="启用完成动画（关闭后奖励直接显示）"
          />
        </div>
      </Card>

      {/* ---------- 数据 ---------- */}
      <Card className="p-5">
        <SectionTitle title="DATA" subtitle="数据保存在浏览器 IndexedDB · 不同设备数据独立，通过 JSON 手动迁移" />
        <div className="flex gap-2 flex-wrap">
          <Btn variant="gold" onClick={() => void handleExport()}>
            <Download size={15} /> 导出数据（JSON）
          </Btn>
          <Btn variant="ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> 导入数据
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
            }}
          />
          <Btn
            variant="danger"
            onClick={() => {
              if (window.confirm('恢复默认设置将清除当前全部数据（包括所有属性与记录）。确定？')) {
                void resetDefaults();
              }
            }}
          >
            恢复默认设置
          </Btn>
        </div>
        <p className="text-[11px] text-[color:var(--color-muted)] mt-3">
          建议定期导出备份。清空浏览器站点数据会导致记录丢失。
        </p>
      </Card>

      <p className="text-center text-[11px] text-[color:var(--color-muted)] pb-4">
        Life RPG v1.0 · Build Your Real Self · 本地数据 · 无账号 · 无云同步
      </p>

      {/* ---------- 属性编辑弹窗 ---------- */}
      <Modal
        open={editAttr !== null}
        onClose={() => {
          setEditAttr(null);
          setAttrForm(null);
        }}
        title={editAttr ? `编辑属性：${editAttr.name}` : ''}
      >
        {attrForm && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="名称 *">
                <input
                  className="rpg-input"
                  value={attrForm.name}
                  onChange={(e) => setAttrForm({ ...attrForm, name: e.target.value })}
                />
              </Field>
              <Field label="英文名称">
                <input
                  className="rpg-input"
                  value={attrForm.englishName}
                  onChange={(e) => setAttrForm({ ...attrForm, englishName: e.target.value })}
                />
              </Field>
            </div>
            <Field label="图标（emoji）">
              <input
                className="rpg-input"
                value={attrForm.icon}
                onChange={(e) => setAttrForm({ ...attrForm, icon: e.target.value })}
              />
            </Field>
            <Field label="描述">
              <textarea
                className="rpg-input"
                value={attrForm.description}
                onChange={(e) => setAttrForm({ ...attrForm, description: e.target.value })}
              />
            </Field>
            <Field label="颜色">
              <div className="flex items-center gap-2 flex-wrap">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setAttrForm({ ...attrForm, color: c })}
                    className="w-7 h-7 border-2 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c,
                      borderColor: attrForm.color === c ? 'var(--color-ink)' : 'transparent',
                    }}
                    aria-label={c}
                  />
                ))}
                <input
                  type="color"
                  className="w-9 h-9 cursor-pointer"
                  value={attrForm.color}
                  onChange={(e) => setAttrForm({ ...attrForm, color: e.target.value })}
                />
                <span className="text-xs tabular text-[color:var(--color-muted)]">{attrForm.color}</span>
              </div>
            </Field>
            <div className="space-y-3">
              <Toggle
                checked={attrForm.decayEnabled}
                onChange={(v) => setAttrForm({ ...attrForm, decayEnabled: v })}
                label="开启 XP 衰减（关闭后不自动衰减，仍可正常获得 XP）"
              />
              <Toggle
                checked={attrForm.showOnDashboard}
                onChange={(v) => setAttrForm({ ...attrForm, showOnDashboard: v })}
                label="在角色首页显示"
              />
            </div>
            {editAttr && (
              <p className="text-[11px] text-[color:var(--color-muted)]">
                当前 XP {attrForm.currentXP / 100} · 累计获得 {attrForm.totalEarnedXP / 100} · 创建于{' '}
                {fmtDateTime(attrForm.createdAt)}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Btn
                variant="ghost"
                onClick={() => {
                  setEditAttr(null);
                  setAttrForm(null);
                }}
              >
                取消
              </Btn>
              <Btn variant="gold" onClick={() => void saveAttr()}>
                保存
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
