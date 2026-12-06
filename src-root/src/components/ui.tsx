// 共享 UI 组件（Persona-inspired 视觉层）
// 业务逻辑不在此层 —— 只负责呈现与事件转发。

import type { ReactNode, CSSProperties, ButtonHTMLAttributes } from 'react';
import { X } from 'lucide-react';
import { fmtXP, fmtXPSigned } from '../lib/xp';

export function Card({
  children,
  className = '',
  style,
  accent,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 是否使用青色左缘强调 */
  accent?: boolean;
}) {
  return (
    <div className={`rpg-card ${accent ? 'rpg-card-accent' : ''} ${className}`} style={style}>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  subtitle,
  right,
  mark = 'cyan',
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  mark?: 'cyan' | 'gold' | 'red';
}) {
  return (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="sect-title mb-0! flex-1 min-w-0">
        <span className={`sect-mark ${mark !== 'cyan' ? mark : ''}`} />
        <h2 className="truncate">{title}</h2>
        {subtitle && <span className="sect-sub truncate hidden sm:inline">{subtitle}</span>}
      </div>
      {right}
    </div>
  );
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'gold' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function Btn({ variant = 'ghost', size = 'md', className = '', children, ...rest }: BtnProps) {
  return (
    <button
      className={`rpg-btn rpg-btn-${variant} ${size === 'sm' ? 'rpg-btn-sm' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="rpg-field-label">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-[color:var(--color-muted)] mt-1">{hint}</p>}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 select-none disabled:opacity-50"
      aria-pressed={checked}
    >
      <span
        className="relative inline-block rounded-none transition-colors border"
        style={{
          width: 42,
          height: 22,
          backgroundColor: checked ? 'rgba(47,212,238,0.25)' : '#0a1424',
          borderColor: checked ? 'var(--color-cyan)' : 'var(--color-edge)',
        }}
      >
        <span
          className="absolute top-0.5 w-4.5 h-4.5 bg-white"
          style={{
            height: 16,
            width: 16,
            left: checked ? 22 : 3,
            backgroundColor: checked ? 'var(--color-cyan)' : '#4d5f80',
            transition: 'left 0.18s cubic-bezier(0.22,1,0.36,1), background-color 0.18s',
            boxShadow: checked ? '0 0 10px rgba(47,212,238,0.7)' : 'none',
          }}
        />
      </span>
      {label && <span className="text-sm">{label}</span>}
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 anim-fade-in"
      style={{ backgroundColor: 'rgba(3,5,10,0.78)', backdropFilter: 'blur(2px)' }}
      onClick={onClose}
    >
      <div
        className={`rpg-card w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[86vh] overflow-y-auto anim-rise-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 pt-4 pb-3 sticky top-0 z-10"
          style={{
            background: 'linear-gradient(180deg, #101a2f, #0d1526)',
            borderBottom: '1px solid var(--color-edge)',
          }}
        >
          <div className="sect-title mb-0!">
            <span className="sect-mark" />
            <h3 className="truncate">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[color:var(--color-muted)] hover:text-[color:var(--color-ink)] hover:bg-white/5 transition-colors"
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, hint }: { icon: string; title: string; hint?: string }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="text-4xl mb-3 opacity-80 anim-glow-pulse inline-block">{icon}</div>
      <p className="text-sm font-semibold text-[color:var(--color-muted)]">{title}</p>
      {hint && <p className="text-xs text-[color:var(--color-muted)] mt-1 opacity-70">{hint}</p>}
    </div>
  );
}

export function ProgressBar({
  value,
  color,
  className = '',
}: {
  value: number; // 0..1
  color: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={`xp-track ${className}`}>
      <div
        className="xp-fill"
        style={{
          width: `${v * 100}%`,
          background:
            v <= 0
              ? 'transparent'
              : `linear-gradient(90deg, color-mix(in srgb, ${color} 62%, #06101e), ${color})`,
          boxShadow: v > 0 ? `0 0 12px color-mix(in srgb, ${color} 45%, transparent)` : 'none',
        }}
      />
    </div>
  );
}

/** XP 数值徽章：正数青绿 / 负数红 / 中性默认 */
export function XPText({
  amount100,
  signed = false,
  className = '',
}: {
  amount100: number;
  signed?: boolean;
  className?: string;
}) {
  const color = amount100 > 0 ? 'var(--color-up)' : amount100 < 0 ? 'var(--color-down)' : 'inherit';
  return (
    <span className={`tabular font-semibold ${className}`} style={{ color }}>
      {signed ? fmtXPSigned(amount100) : fmtXP(amount100)}
    </span>
  );
}

export function AttrDot({ color, size = 8 }: { color: string; size?: number }) {
  return (
    <span
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        transform: 'skewX(-8deg)',
        boxShadow: `0 0 8px color-mix(in srgb, ${color} 50%, transparent)`,
      }}
    />
  );
}

/** 属性徽章（名字 + 彩色斜角方块；文字永不着色，身份由色块承载） */
export function AttrBadge({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs border px-2 py-0.5"
      style={{
        borderColor: `color-mix(in srgb, ${color} 40%, var(--color-edge))`,
        backgroundColor: `color-mix(in srgb, ${color} 10%, #0a1424)`,
        clipPath: 'polygon(0 0, calc(100% - 7px) 0, 100% 7px, 100% 100%, 0 100%)',
      }}
    >
      <AttrDot color={color} size={7} />
      <span className="text-[color:var(--color-ink)]">{name}</span>
    </span>
  );
}
