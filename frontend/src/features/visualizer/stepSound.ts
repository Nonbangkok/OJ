import { useEffect, useRef, useState } from 'react';
import { VISUALIZER } from '../../config/constants';

const { SOUND_KEY, TICK_HZ, TICK_BACK_HZ, TICK_GAIN, TICK_MS, TICK_MIN_GAP_MS } = VISUALIZER;

type AudioContextClass = typeof AudioContext;

/** One context for the page, made on the first tick (a step always follows a click or a key, so audio may start). */
let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (context) return context;
  if (typeof window === 'undefined') return null;
  const Ctor: AudioContextClass | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/**
 * A short synthesized tick, no audio file: a triangle blip whose pitch drops as it fades in TICK_MS. A step back ticks
 * a little lower than a step forward.
 */
export function playTick(direction: 'forward' | 'back'): void {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  const start = ctx.currentTime;
  const end = start + TICK_MS / 1000;
  const pitch = direction === 'forward' ? TICK_HZ : TICK_BACK_HZ;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitch, start);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.6, end);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(TICK_GAIN, start + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.01);
}

const readSound = (): boolean => {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
};

/** Whether steps tick: on unless the user turned it off, which is kept across visits. */
export function useSoundSetting(): [boolean, () => void] {
  const [on, setOn] = useState(readSound);
  const toggle = () => {
    const next = !on;
    setOn(next);
    try {
      if (next) localStorage.removeItem(SOUND_KEY);
      else localStorage.setItem(SOUND_KEY, 'off');
    } catch {
      /* storage unavailable */
    }
  };
  return [on, toggle];
}

/**
 * Ticks once whenever the shown step changes within one trace (Next, Prev, Play, First, Last, the slider). A new
 * trace is silent, and a drag along the slider ticks at most once every TICK_MIN_GAP_MS.
 */
export function useStepSound(index: number, trace: unknown, enabled: boolean): void {
  const shown = useRef({ index, trace });
  const lastTick = useRef(-Infinity);
  useEffect(() => {
    const before = shown.current;
    shown.current = { index, trace };
    if (!enabled || before.trace !== trace || before.index === index) return;
    const now = performance.now();
    if (now - lastTick.current < TICK_MIN_GAP_MS) return;
    lastTick.current = now;
    playTick(index > before.index ? 'forward' : 'back');
  }, [index, trace, enabled]);
}
