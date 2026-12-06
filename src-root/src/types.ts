// ============================================================
// Life RPG — 核心数据类型
// XP 统一以“百分之一 XP”整数存储（1 XP = 100），避免浮点误差。
// ============================================================

export type XP100 = number;

/** 活动 → 属性 的权重分配 */
export interface AttributeAllocation {
  attributeId: number;
  /** 权重，百分比数值。100 = 100%。可大于 100，各属性权重之和不必等于 100 */
  weight: number;
}

export type RecordType = 'TIMER' | 'MANUAL' | 'QUEST' | 'ACHIEVEMENT';
export type SourceType = 'ACTIVITY' | 'QUEST' | 'ACHIEVEMENT' | 'DECAY';

/** 活动记录（计时器 / 事后补录 / 成果记录） */
export interface ActivityRecord {
  id?: number;
  activityName: string;
  recordType: RecordType;
  /** 活动实际发生日期 YYYY-MM-DD（本地时区） */
  activityDate: string;
  /** 活动实际发生时间 ISO 字符串（衰减计算依据） */
  actualTimestamp: string;
  /** 有效投入分钟数，可为小数；成果记录可为 0 */
  effectiveMinutes: number;
  /** 是否为估算时间（仅知道日期时默认 12:00 并标记） */
  isEstimated: boolean;
  attributeAllocations: AttributeAllocation[];
  description: string;
  learningNotes: string;
  reflection: string;
  /** 成果记录关联的挑战完成记录 id */
  questCompletionId: number | null;
  /** 录入时间 */
  createdAt: string;
  /** 最后修改时间 */
  updatedAt: string;
}

/** XP 历史（系统自动维护，用户不可直接修改） */
export interface XPEntry {
  id?: number;
  attributeId: number;
  /** 来源：`act:{id}` / `quest:{completionId}` / `ach:{achievementId}` / `decay:{attrId}:{time}` */
  sourceId: string;
  sourceType: SourceType;
  /** XP 变化（百分之一 XP 整数）。正 = 获得，负 = 衰减扣除 */
  changeAmount: XP100;
  /** 实际发生时间 ISO */
  occurredAt: string;
}

/** 能力属性 */
export interface Attribute {
  id?: number;
  name: string;
  englishName: string;
  description: string;
  icon: string;
  color: string;
  /** 当前 XP（百分之一整数，由系统维护） */
  currentXP: XP100;
  /** 历史累计获得 XP（不受衰减影响） */
  totalEarnedXP: XP100;
  /** 最近一次相关活动时间（系统维护） */
  lastActivityAt: string | null;
  /** 是否开启 XP 衰减 */
  decayEnabled: boolean;
  isActive: boolean;
  showOnDashboard: boolean;
  sortOrder: number;
  /** 休息模式：暂停该属性衰减 */
  restMode: boolean;
  createdAt: string;
  updatedAt: string;
}

export type Difficulty = '普通' | '中等' | '高难' | '重大成就';
export type RepeatType = 'ONCE' | 'DAILY' | 'WEEKLY' | 'LONG';
export type ChallengeStatus = 'ACTIVE' | 'COMPLETED';

/** 挑战任务 */
export interface Challenge {
  id?: number;
  title: string;
  description: string;
  difficulty: Difficulty;
  /** 基础奖励，XP 单位（默认 普通1 / 中等2 / 高难3 / 重大成就5） */
  baseRewardXP: number;
  attributeAllocations: AttributeAllocation[];
  repeatType: RepeatType;
  /** 每日/每周任务在周期内需要完成的次数，默认 1 */
  targetCount: number;
  /** 长期挑战截止日期 YYYY-MM-DD */
  dueDate: string | null;
  status: ChallengeStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 挑战完成记录（每次领取奖励一行，防止重复领取） */
export interface QuestCompletion {
  id?: number;
  challengeId: number;
  /** DAILY: 当天日期 YYYY-MM-DD；WEEKLY: 本周周一日期；ONCE/LONG: 'once' */
  periodKey: string;
  completedAt: string;
  /** 本次获得的总 XP（百分之一整数，展示用） */
  rewardXP100: XP100;
}

export type GoalType = 'TIME' | 'COUNT' | 'XP' | 'MILESTONE';
export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED';
export type Priority = '低' | '中' | '高';

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
}

/** 独立目标（不自动产生 XP） */
export interface Goal {
  id?: number;
  title: string;
  description: string;
  goalType: GoalType;
  targetValue: number;
  /** 单位：小时 / 次 / XP / 项 */
  unit: string;
  attributeIds: number[];
  deadline: string | null;
  priority: Priority;
  status: GoalStatus;
  milestones: Milestone[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 权重模板（活动配置快速载入） */
export interface ActivityTemplate {
  id: string;
  name: string;
  allocations: AttributeAllocation[];
}

/** 系统设置 */
export interface AppSettings {
  characterName: string;
  avatar: string;
  /** 每多少分钟有效投入 = 1 XP，默认 30 */
  xpMinutesPerXP: number;
  soundEnabled: boolean;
  volume: number;
  animationsEnabled: boolean;
  shortFocusMinutes: number;
  shortBreakMinutes: number;
  standardFocusMinutes: number;
  standardBreakMinutes: number;
  defaultRewards: Record<Difficulty, number>;
  templates: ActivityTemplate[];
}

/** 衰减暂停区间（衰减关闭 / 休息模式），用于历史重算 */
export interface PauseInterval {
  id?: number;
  attributeId: number;
  reason: 'DECAY_DISABLED' | 'REST';
  startAt: string;
  endAt: string | null;
}

/** 成就解锁状态（定义在代码中，此处只记录解锁） */
export interface AchievementState {
  /** 成就定义 id */
  id: string;
  unlockedAt: string;
}

/** 计时器持久化状态（localStorage） */
export interface TimerState {
  phase: 'idle' | 'running' | 'paused';
  /** 已累计有效毫秒（不含当前运行段） */
  accumulatedMs: number;
  /** 当前运行段开始时间戳；暂停时为 null */
  segmentStart: number | null;
  /** 暂停开始时间戳（暂停中才有值） */
  pausedAt: number | null;
  activityName: string;
  allocations: AttributeAllocation[];
  targetMinutes: number;
  mode: 'short' | 'standard' | 'custom';
  /** 本次计时开始时间（用于展示） */
  startedAtTotal: number;
}

/** 奖励弹窗载荷 */
export interface StageTransition {
  attributeId: number;
  fromKey: string;
  fromLabel: string;
  toKey: string;
  toLabel: string;
  up: boolean;
}

export interface RewardGain {
  attributeId: number;
  amount100: XP100;
}

export interface RewardPayload {
  kind: 'ACTIVITY' | 'QUEST' | 'ACHIEVEMENT';
  title: string;
  subtitle?: string;
  baseLabel?: string;
  difficulty?: Difficulty;
  gains: RewardGain[];
  transitions: StageTransition[];
  unlockedAchievements: { id: string; name: string; icon: string }[];
  note?: string;
}

/** 数据导出结构 */
export interface ExportBundle {
  app: 'life-rpg';
  version: number;
  exportedAt: string;
  attributes: Attribute[];
  activityRecords: ActivityRecord[];
  xpHistory: XPEntry[];
  challenges: Challenge[];
  questCompletions: QuestCompletion[];
  goals: Goal[];
  achievementState: AchievementState[];
  pauseIntervals: PauseInterval[];
  settings: AppSettings;
}
