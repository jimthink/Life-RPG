// Life RPG 应用外壳：Persona 游戏菜单式导航、页面转场、全局奖励弹窗、衰减周期刷新。

import { useEffect, useRef, useState } from 'react';
import { useStore, tickRefresh } from './store/store';
import { RewardModal } from './components/RewardModal';
import { CharacterPage } from './pages/CharacterPage';
import { TimerPage } from './pages/TimerPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { QuestsPage } from './pages/QuestsPage';
import { GoalsPage } from './pages/GoalsPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { initAudio, playClick, setSoundVolume } from './audio/sound';
import { toDateStr } from './lib/dates';

type PageKey = 'CHARACTER' | 'TIMER' | 'ACTIVITIES' | 'QUESTS' | 'GOALS' | 'HISTORY' | 'SETTINGS';

const PAGES: Array<{ key: PageKey; label: string; cn: string; icon: string }> = [
  { key: 'CHARACTER', label: 'CHARACTER', cn: '角色', icon: '🛡️' },
  { key: 'TIMER', label: 'TIMER', cn: '计时', icon: '⏱' },
  { key: 'ACTIVITIES', label: 'ACTIVITIES', cn: '活动', icon: '✍️' },
  { key: 'QUESTS', label: 'QUESTS', cn: '任务', icon: '📜' },
  { key: 'GOALS', label: 'GOALS', cn: '目标', icon: '🎯' },
  { key: 'HISTORY', label: 'HISTORY', cn: '历史', icon: '📚' },
  { key: 'SETTINGS', label: 'SETTINGS', cn: '设置', icon: '⚙️' },
];

/** Persona 式日期与时段（装饰性，由本地时间计算） */
function periodLabel(h: number): string {
  if (h < 6) return 'DEEP NIGHT';
  if (h < 9) return 'DAWN';
  if (h < 12) return 'MORNING';
  if (h < 17) return 'DAYTIME';
  if (h < 20) return 'EVENING';
  return 'NIGHT';
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export default function App() {
  const { ready, init, settings, notice, attributes } = useStore();
  const [page, setPage] = useState<PageKey>('CHARACTER');
  const lastDecayCheck = useRef(Date.now());
  const initDone = useRef(false);

  // 初始化数据 + 音频解锁 + 音量同步
  useEffect(() => {
    if (initDone.current) return;
    initDone.current = true;
    void init();
    const unlock = () => initAudio();
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [init]);

  useEffect(() => {
    setSoundVolume(settings.volume);
  }, [settings.volume]);

  // 周期刷新：应用 XP 衰减（每 60 秒 + 回到页面时）
  useEffect(() => {
    const id = setInterval(() => {
      if (Date.now() - lastDecayCheck.current >= 60_000) {
        lastDecayCheck.current = Date.now();
        void tickRefresh();
      }
    }, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastDecayCheck.current >= 60_000) {
        lastDecayCheck.current = Date.now();
        void tickRefresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4 anim-glow-pulse">⚔️</div>
          <p
            className="tracking-[0.4em] text-[color:var(--color-cyan)] font-bold"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            LIFE RPG · LOADING
          </p>
        </div>
      </div>
    );
  }

  const navigate = (key: PageKey) => {
    if (key !== page) {
      setPage(key);
      playClick();
    }
  };

  const now = new Date();

  return (
    <div className="min-h-screen lg:flex">
      {/* ======== 桌面侧边菜单 ======== */}
      <aside
        className="hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 z-30"
        style={{
          background: 'linear-gradient(180deg, #080d18 0%, #060a13 100%)',
          borderRight: '1px solid var(--color-edge)',
        }}
      >
        {/* Logo */}
        <div className="px-5 pt-6 pb-5 border-b border-[color:var(--color-edge)]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-10 h-10 flex items-center justify-center text-xl"
              style={{
                background: 'linear-gradient(135deg, rgba(47,212,238,0.22), rgba(47,212,238,0.05))',
                border: '1px solid rgba(47,212,238,0.45)',
                clipPath: 'polygon(0 0, calc(100% - 9px) 0, 100% 9px, 100% 100%, 0 100%)',
                boxShadow: '0 0 16px rgba(47,212,238,0.3)',
              }}
            >
              ⚔️
            </span>
            <div>
              <h1
                className="font-bold text-[color:var(--color-ink)] leading-none"
                style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.18em', fontSize: '1.05rem' }}
              >
                LIFE RPG
              </h1>
              <p className="text-[9px] tracking-[0.26em] text-[color:var(--color-muted)] mt-1">
                BUILD YOUR REAL SELF
              </p>
            </div>
          </div>
        </div>

        {/* 菜单 */}
        <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
          {PAGES.map((p) => (
            <div
              key={p.key}
              className={`nav-item ${page === p.key ? 'active' : ''}`}
              onClick={() => navigate(p.key)}
              role="button"
              tabIndex={0}
            >
              <span className="text-base w-6 text-center">{p.icon}</span>
              <span className="flex-1">{p.label}</span>
              <span className="text-[10px] text-[color:var(--color-muted)]">{p.cn}</span>
              {page === p.key && (
                <span
                  className="text-[color:var(--color-cyan)]"
                  style={{ clipPath: 'polygon(100% 0, 0 50%, 100% 100%)', width: 7, height: 9, background: 'var(--color-cyan)' }}
                />
              )}
            </div>
          ))}
        </nav>

        {/* 角色信息 + 日期 */}
        <div className="px-4 py-4 border-t border-[color:var(--color-edge)]">
          <div className="flex items-center gap-2.5 mb-3">
            <span
              className="w-10 h-10 flex items-center justify-center text-lg"
              style={{
                background: 'rgba(217,182,74,0.1)',
                border: '1px solid rgba(217,182,74,0.4)',
                transform: 'rotate(45deg)',
              }}
            >
              <span style={{ transform: 'rotate(-45deg)' }}>{settings.avatar}</span>
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{settings.characterName}</p>
              <p className="text-[10px] text-[color:var(--color-muted)]">
                总 XP {attributes.reduce((s, a) => s + a.currentXP, 0) / 100}
              </p>
            </div>
          </div>
          <div
            className="px-3 py-2"
            style={{
              background: 'rgba(47,212,238,0.05)',
              border: '1px solid var(--color-edge)',
              clipPath: 'polygon(0 0, calc(100% - 9px) 0, 100% 9px, 100% 100%, 0 100%)',
            }}
          >
            <p
              className="text-[11px] font-bold text-[color:var(--color-ice)]"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.14em' }}
            >
              {now.getMonth() + 1}/{now.getDate()} {WEEKDAYS[now.getDay()]}
            </p>
            <p className="text-[9px] tracking-[0.22em] text-[color:var(--color-muted)]">
              {periodLabel(now.getHours())}
            </p>
          </div>
        </div>
      </aside>

      {/* ======== 移动端顶部导航 ======== */}
      <header
        className="lg:hidden sticky top-0 z-30"
        style={{
          background: 'rgba(6,10,19,0.92)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid var(--color-edge)',
        }}
      >
        <div className="px-3 py-2 flex items-center gap-2">
          <span className="text-lg">⚔️</span>
          <h1
            className="text-sm font-bold tracking-[0.2em] text-[color:var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            LIFE RPG
          </h1>
          <span className="text-[10px] text-[color:var(--color-muted)] ml-1">
            {now.getMonth() + 1}/{now.getDate()} · {periodLabel(now.getHours())}
          </span>
        </div>
        <nav className="flex gap-1 px-2 pb-2 overflow-x-auto">
          {PAGES.map((p) => (
            <button
              key={p.key}
              onClick={() => navigate(p.key)}
              className={`game-tab whitespace-nowrap shrink-0 ${page === p.key ? 'active' : ''}`}
            >
              {p.icon} {p.cn}
            </button>
          ))}
        </nav>
      </header>

      {/* ======== 内容区 ======== */}
      <div className="flex-1 lg:ml-60 min-w-0">
        <main className="max-w-6xl mx-auto px-4 py-6">
          <div key={page} className="anim-page-in">
            {page === 'CHARACTER' && <CharacterPage />}
            {page === 'TIMER' && <TimerPage />}
            {page === 'ACTIVITIES' && <ActivitiesPage />}
            {page === 'QUESTS' && <QuestsPage />}
            {page === 'GOALS' && <GoalsPage />}
            {page === 'HISTORY' && <HistoryPage />}
            {page === 'SETTINGS' && <SettingsPage />}
          </div>
        </main>
        <footer className="max-w-6xl mx-auto px-4 pb-6 text-center text-[10px] text-[color:var(--color-muted)]">
          {toDateStr(now)} · {attributes.filter((a) => a.isActive).length} 项属性 · 数据保存在本机浏览器 ·
          无账号 · 支持 JSON 导入导出备份
        </footer>
      </div>

      {/* 提示 */}
      {notice && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 anim-toast lg:top-5">
          <div
            className="px-4 py-2 text-sm shadow-xl"
            style={{
              background: '#0e1830',
              border: '1px solid rgba(47,212,238,0.5)',
              clipPath: 'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%)',
              boxShadow: '0 0 20px rgba(47,212,238,0.2)',
            }}
          >
            {notice}
          </div>
        </div>
      )}

      {/* 全局奖励弹窗 */}
      <RewardModal />
    </div>
  );
}
