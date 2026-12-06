// 属性权重编辑器 —— 活动 / 挑战 / 目标共用的多属性分配组件。
// 默认权重自动填入：第 1 项 100%，第 2 项 50%，第 3 项及之后 25%（可修改）。

import { Plus, Trash2 } from 'lucide-react';
import type { AttributeAllocation, Attribute } from '../types';
import { applyWeight, defaultWeightForPosition, fmtXP } from '../lib/xp';
import { AttrDot, Btn, Field } from './ui';

interface Props {
  allocations: AttributeAllocation[];
  onChange: (next: AttributeAllocation[]) => void;
  attributes: Attribute[];
  /** 基础 XP（百分之一整数），用于实时预览每个属性的获得值 */
  base100?: number;
  /** 预览说明文字 */
  baseLabel?: string;
}

export function AllocationsEditor({ allocations, onChange, attributes, base100, baseLabel }: Props) {
  const active = attributes.filter((a) => a.isActive);
  const usedIds = new Set(allocations.map((a) => a.attributeId));
  const available = active.filter((a) => !usedIds.has(a.id!));

  const setWeight = (attributeId: number, weight: number) => {
    onChange(
      allocations.map((a) =>
        a.attributeId === attributeId ? { ...a, weight: Math.max(0, weight) } : a,
      ),
    );
  };

  const remove = (attributeId: number) => {
    onChange(allocations.filter((a) => a.attributeId !== attributeId));
  };

  const add = (attributeId: number) => {
    const next = [
      ...allocations,
      { attributeId, weight: defaultWeightForPosition(allocations.length) },
    ];
    onChange(next);
  };

  return (
    <div>
      <Field
        label="关联属性与权重"
        hint="一项活动可同时提升多个属性；各属性权重独立计算，总和不必等于 100%。权重 > 0 的属性会重置衰减计时。"
      />
      {allocations.length > 0 && (
        <div className="space-y-1.5 mb-2">
          {allocations.map((alloc) => {
            const attr = attributes.find((a) => a.id === alloc.attributeId);
            if (!attr) return null;
            return (
              <div
                key={alloc.attributeId}
                className="flex items-center gap-2 bg-[color:var(--color-panel2)] border border-[color:var(--color-edge)] px-3 py-2"
                style={{ borderLeft: `3px solid ${attr.color}` }}
              >
                <AttrDot color={attr.color} />
                <span className="text-sm flex-1 min-w-0 truncate">
                  {attr.icon} {attr.name}
                  <span className="text-[color:var(--color-muted)] text-xs ml-1">
                    {attr.englishName}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={alloc.weight}
                    onChange={(e) => setWeight(alloc.attributeId, Number(e.target.value))}
                    className="rpg-input w-20 text-right tabular"
                  />
                  <span className="text-xs text-[color:var(--color-muted)]">%</span>
                  {base100 !== undefined && (
                    <span className="text-xs tabular w-16 text-right text-[color:var(--color-up)]">
                      +{fmtXP(applyWeight(base100, alloc.weight))}
                    </span>
                  )}
                  <button
                    onClick={() => remove(alloc.attributeId)}
                    className="p-1 rounded text-[color:var(--color-muted)] hover:text-[color:var(--color-down)]"
                    aria-label="移除属性"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {available.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {available.map((attr) => (
            <button
              key={attr.id}
              onClick={() => add(attr.id!)}
              className="inline-flex items-center gap-1.5 text-xs border border-dashed border-[color:var(--color-edge)] px-2.5 py-1 hover:border-[color:var(--color-cyan)] hover:bg-white/3 transition-colors"
            >
              <AttrDot color={attr.color} size={7} />
              {attr.icon} {attr.name}
              <Plus size={12} className="text-[color:var(--color-muted)]" />
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[color:var(--color-muted)]">没有可添加的属性</p>
      )}
      {base100 !== undefined && allocations.length > 0 && (
        <p className="text-xs text-[color:var(--color-muted)] mt-2">
          {baseLabel ?? '基础 XP'}：{fmtXP(base100)} XP — 合计获得{' '}
          <span className="tabular text-[color:var(--color-up)]">
            {fmtXP(
              allocations.reduce(
                (sum, a) => sum + applyWeight(base100!, a.weight),
                0,
              ),
            )}{' '}
            XP
          </span>
        </p>
      )}
      {allocations.length === 0 && base100 !== undefined && (
        <div className="mt-1">
          <Btn size="sm" variant="ghost" onClick={() => available[0] && add(available[0].id!)}>
            <Plus size={14} /> 添加属性
          </Btn>
        </div>
      )}
    </div>
  );
}
