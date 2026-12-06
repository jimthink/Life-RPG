// 日期时间工具（本地时区）

/** Date → 'YYYY-MM-DD'（本地时区） */
export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

/** 'YYYY-MM-DD' → 本地当天 00:00 的 Date */
export function fromDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** 本周周一 00:00 */
export function weekStartOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7; // 周一 = 0
  x.setDate(x.getDate() - day);
  return x;
}

/** 本周周期键 = 周一日期字符串 */
export function weekKeyOf(d: Date): string {
  return toDateStr(weekStartOf(d));
}

/** 'YYYY-MM-DD' → 'YYYY-MM-DD HH:mm' 的本地时间（补录默认 12:00） */
export function dateStrToTimestamp(dateStr: string, timeStr?: string | null): Date {
  const d = fromDateStr(dateStr);
  if (timeStr) {
    const [hh, mm] = timeStr.split(':').map(Number);
    d.setHours(hh || 0, mm || 0, 0, 0);
  } else {
    d.setHours(12, 0, 0, 0);
  }
  return d;
}

/** 分钟数格式化："1小时30分" / "45分钟" / "0分钟" */
export function fmtMinutes(mins: number): string {
  if (mins <= 0) return '0分钟';
  const m = Math.round(mins * 100) / 100;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rem = Math.round((m - h * 60) * 10) / 10;
    return rem > 0 ? `${h}小时${rem}分` : `${h}小时`;
  }
  return `${m}分钟`;
}

/** 毫秒 → 计时器显示 "HH:MM:SS" 或 "MM:SS" */
export function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 相对时间："刚刚" / "5分钟前" / "3小时前" / "2天前" / 日期 */
export function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}天前`;
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ISO → 'YYYY-MM-DD HH:mm' */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${toDateStr(d)} ${hh}:${mm}`;
}

/** 最近 n 天的日期字符串数组（用于热力图），从周一开始对齐 */
export function recentDays(count: number, end: Date = new Date()): string[] {
  const out: string[] = [];
  const d = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  for (let i = count - 1; i >= 0; i--) {
    const x = new Date(d.getTime() - i * 86_400_000);
    out.push(toDateStr(x));
  }
  return out;
}
