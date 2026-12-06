// ============================================================
// 音效引擎 —— 全部使用 WebAudio 实时合成，不使用任何商业游戏原声。
// 浏览器音频必须在用户交互后初始化（首次点击/按键时解锁）。
// 音效播放失败不影响任何数据结算（所有调用均 try/catch）。
// ============================================================

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.6;

/** 必须在用户交互（点击/按键）后调用 */
export function initAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* 音频初始化失败不影响功能 */
  }
}

export function setSoundVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  try {
    if (master && ctx) master.gain.setValueAtTime(volume, ctx.currentTime);
  } catch {
    /* ignore */
  }
}

export function getSoundVolume(): number {
  return volume;
}

interface NoteOpts {
  freq: number;
  /** 相对开始时间（秒） */
  at?: number;
  /** 持续时间（秒） */
  dur?: number;
  type?: OscillatorType;
  vol?: number;
  /** 结束频率（滑音） */
  glideTo?: number;
}

function note({ freq, at = 0, dur = 0.15, type = 'sine', vol = 0.18, glideTo }: NoteOpts): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseHit(at: number, dur: number, vol: number): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2400;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

function safe(fn: () => void): void {
  try {
    initAudio();
    fn();
  } catch {
    /* 音效失败不影响经验结算 */
  }
}

/** START：开始计时 */
export function playStart(): void {
  safe(() => {
    note({ freq: 523, dur: 0.1, type: 'triangle' });
    note({ freq: 784, at: 0.09, dur: 0.14, type: 'triangle' });
  });
}

/** PAUSE：暂停计时 */
export function playPause(): void {
  safe(() => {
    note({ freq: 587, dur: 0.12, type: 'triangle', glideTo: 440 });
  });
}

/** COMPLETE：活动完成 */
export function playComplete(): void {
  safe(() => {
    const seq = [523.25, 659.25, 783.99];
    seq.forEach((f, i) => note({ freq: f, at: i * 0.1, dur: 0.22, type: 'triangle' }));
    note({ freq: 1046.5, at: 0.3, dur: 0.35, type: 'triangle', vol: 0.2 });
  });
}

/** XP GAINED：获得经验（轻量） */
export function playXP(): void {
  safe(() => {
    note({ freq: 880, dur: 0.07, type: 'sine', vol: 0.1 });
    note({ freq: 1318.5, at: 0.05, dur: 0.09, type: 'sine', vol: 0.08 });
  });
}

/** LEVEL UP：能力阶段提升（特殊旋律） */
export function playLevelUp(): void {
  safe(() => {
    const seq = [523.25, 659.25, 783.99, 1046.5];
    seq.forEach((f, i) => note({ freq: f, at: i * 0.09, dur: 0.28, type: 'sawtooth', vol: 0.07 }));
    seq.forEach((f, i) => note({ freq: f, at: i * 0.09, dur: 0.28, type: 'triangle', vol: 0.12 }));
  });
}

/** LEVEL DOWN：能力阶段下降 */
export function playLevelDown(): void {
  safe(() => {
    const seq = [440, 349.23, 293.66];
    seq.forEach((f, i) => note({ freq: f, at: i * 0.13, dur: 0.3, type: 'triangle', vol: 0.12, glideTo: f * 0.94 }));
  });
}

/** ACHIEVEMENT：解锁成就（独立音效） */
export function playAchievement(): void {
  safe(() => {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => note({ freq: f, at: i * 0.11, dur: 0.4, type: 'square', vol: 0.05 }));
    seq.forEach((f, i) => note({ freq: f, at: i * 0.11, dur: 0.4, type: 'triangle', vol: 0.1 }));
    noiseHit(0, 0.5, 0.05);
    note({ freq: 261.63, at: 0.55, dur: 0.7, type: 'triangle', vol: 0.12 });
  });
}

/** 轻量点击 */
export function playClick(): void {
  safe(() => {
    note({ freq: 660, dur: 0.04, type: 'sine', vol: 0.06 });
  });
}
