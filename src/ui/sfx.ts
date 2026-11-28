// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

/** 木を叩く音: 低い胴鳴り（サイン波がすっと下がる）と、短い帯域ノイズ（カッ） */
function knock(pitch = 1, vol = 0.2, at = 0): void {
  tone(190 * pitch, 0.11, 'sine', vol, at, 95 * pitch, 900);
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const dur = 0.05;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 2.5;
  f.frequency.value = 1500 * pitch;
  const g = c.createGain();
  g.gain.setValueAtTime(vol * 0.9, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const SCALE = [659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

export const sfx = {
  /** 橋がかかる。2 本目は 2 回叩く */
  bridge(n: number): void {
    knock(1, 0.2);
    if (n >= 2) knock(1.25, 0.16, 0.075);
    buzz(n >= 2 ? [10, 30, 10] : 12);
  },
  /** 島を選ぶ・ドラッグを始める */
  pick(): void {
    if (gate('pick', 60)) tone(560, 0.05, 'sine', 0.05, 0, 700, 2400);
  },
  /** 橋を消す */
  erase(): void {
    if (gate('erase', 45)) tone(300, 0.08, 'sine', 0.06, 0, 200, 900);
    buzz(5);
  },
  /** 引けない（交差・満杯） */
  bad(): void {
    if (gate('bad', 150)) {
      tone(150, 0.12, 'triangle', 0.1, 0, 105, 700);
      buzz([18, 24, 18]);
    }
  },
  /** 島の数字がそろった */
  done(): void {
    if (gate('done', 80)) tone(1046.5, 0.14, 'sine', 0.06, 0.06, 0, 3000);
  },
  undo(): void {
    if (gate('undo', 60)) tone(420, 0.08, 'sine', 0.07, 0, 300);
  },
  /** ヒントがひらめく */
  hint(): void {
    tone(988, 0.16, 'sine', 0.08, 0, 0, 3000);
    tone(1318.5, 0.2, 'sine', 0.06, 0.09, 0, 3000);
  },
  /** 島に灯りがともる。n 個目ほど高い */
  light(n: number): void {
    const f = SCALE[n % SCALE.length]! * (n >= SCALE.length ? 2 : 1);
    tone(f, 0.22, 'triangle', 0.07, 0, 0, 3400);
  },
  clear(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(f, 0.34, 'triangle', 0.11, i * 0.1, 0, 3400);
      tone(f * 2, 0.2, 'sine', 0.03, i * 0.1 + 0.02);
    });
    tone(1318.5, 0.6, 'sine', 0.05, 0.42);
    buzz(60);
  },
  stop(): void {
    /* 互換のため残す（何もしない） */
  },
};
