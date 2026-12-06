// 首次启动的默认数据：五项默认属性、默认设置。
// 数据结构不依赖固定五项：属性是动态数组，可自由增改。

import type { AppSettings, Attribute } from '../types';
import { DEFAULT_REWARDS } from './xp';

export const DEFAULT_ATTRIBUTES: Array<Omit<Attribute, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    name: '学识',
    englishName: 'Knowledge',
    description: '代表知识积累和学习能力。',
    icon: '📘',
    color: '#4f8cff',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 0,
    restMode: false,
  },
  {
    name: '魅力',
    englishName: 'Charisma',
    description: '代表身体状态、个人形象和社会表现。',
    icon: '✨',
    color: '#e2509b',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 1,
    restMode: false,
  },
  {
    name: '勇气',
    englishName: 'Courage',
    description: '代表行动力、主动性和面对挑战的能力。',
    icon: '⚔️',
    color: '#c4922e',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 2,
    restMode: false,
  },
  {
    name: '创造力',
    englishName: 'Creativity',
    description: '代表构思、创造和表达新作品的能力。',
    icon: '🎨',
    color: '#b06fff',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 3,
    restMode: false,
  },
  {
    name: '审美',
    englishName: 'Aesthetics',
    description: '代表视觉感知、审美判断、艺术鉴赏和审美认知能力。',
    icon: '👁',
    color: '#16a08f',
    currentXP: 0,
    totalEarnedXP: 0,
    lastActivityAt: null,
    decayEnabled: true,
    isActive: true,
    showOnDashboard: true,
    sortOrder: 4,
    restMode: false,
  },
];

/** 默认属性的建议关联活动（快速选择，可自由输入其他名称） */
export const DEFAULT_ACTIVITY_SUGGESTIONS: Record<string, string[]> = {
  Knowledge: ['英语学习', 'SQL', 'Python', '数据分析', '编程', '阅读', '专业知识学习', '课程学习'],
  Charisma: ['健身', '力量训练', '体能训练', '穿搭', '个人形象管理', '表达训练', '演讲', '社交练习'],
  Courage: ['主动社交', '搭讪', '公开表达', '克服恐惧', '尝试新事物', '主动承担挑战', '完成困难任务'],
  Creativity: ['视频制作', '音乐制作', '写作', '游戏开发', '产品设计', '创意实验', '独立项目', '内容创作'],
  Aesthetics: [
    '摄影学习',
    '平面设计',
    'UI设计',
    '色彩理论',
    '视觉构图',
    '服装搭配研究',
    '艺术鉴赏',
    '电影分析',
    '建筑与空间审美',
    '参观美术馆',
    '设计作品分析',
  ],
};

export const DEFAULT_SETTINGS: AppSettings = {
  characterName: '勇者',
  avatar: '🦸',
  xpMinutesPerXP: 30,
  soundEnabled: true,
  volume: 0.6,
  animationsEnabled: true,
  shortFocusMinutes: 25,
  shortBreakMinutes: 5,
  standardFocusMinutes: 50,
  standardBreakMinutes: 10,
  defaultRewards: { ...DEFAULT_REWARDS },
  // 权重模板在首次启动播种属性后创建（需要属性 id）
  templates: [],
};

export const AVATAR_OPTIONS = ['🦸', '🧙', '⚔️', '🐉', '🏹', '🛡️', '🔮', '🌟', '🦁', '🐺', '🦅', '🔥'];

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
