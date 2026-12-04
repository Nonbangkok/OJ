import { useCallback, useEffect, useState } from 'react';
import { VISUALIZER } from '../../config/constants';
import type { Navigation } from './motion/motionLogic';

export function usePlayer(stepCount: number, resetKey: unknown) {
  const last = Math.max(stepCount - 1, 0);
  const [rawIndex, setRawIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [prevKey, setPrevKey] = useState(resetKey);
  // How the shown step was reached: Next, Prev and Play move one step (and may animate); the slider,
  // First, Last and a new trace jump.
  const [navigation, setNavigation] = useState<Navigation>('jump');

  // Reset on a new trace: adjust state during render so no stale frame is shown.
  if (!Object.is(prevKey, resetKey)) {
    setPrevKey(resetKey);
    setRawIndex(0);
    setPlaying(false);
    setNavigation('jump');
  }

  const index = Math.min(rawIndex, last);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      const nextIndex = Math.min(index + 1, last);
      setRawIndex(nextIndex);
      setNavigation('step');
      if (nextIndex >= last) setPlaying(false);
    }, VISUALIZER.BASE_STEP_MS / speed);
    return () => clearTimeout(id);
  }, [playing, index, speed, last]);

  const jumpTo = useCallback((i: number) => {
    setRawIndex(i);
    setNavigation('jump');
  }, []);
  const stepTo = useCallback((i: number) => {
    setRawIndex(i);
    setNavigation('step');
  }, []);

  const setIndex = useCallback((i: number) => jumpTo(Math.min(Math.max(i, 0), last)), [jumpTo, last]);
  const next = useCallback(() => stepTo(Math.min(index + 1, last)), [stepTo, index, last]);
  const prev = useCallback(() => stepTo(Math.max(index - 1, 0)), [stepTo, index]);
  const first = useCallback(() => jumpTo(0), [jumpTo]);
  const goLast = useCallback(() => jumpTo(last), [jumpTo, last]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (last === 0) return;
    if (index >= last) jumpTo(0);
    setPlaying(true);
  }, [playing, index, last, jumpTo]);

  return { index, playing, speed, navigation, setIndex, next, prev, first, last: goLast, toggle, pause, setSpeed };
}

export type Player = ReturnType<typeof usePlayer>;
