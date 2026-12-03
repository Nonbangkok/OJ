import { useCallback, useEffect, useState } from 'react';
import { VISUALIZER } from '../../config/constants';

export function usePlayer(stepCount: number, resetKey: unknown) {
  const last = Math.max(stepCount - 1, 0);
  const [rawIndex, setRawIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [prevKey, setPrevKey] = useState(resetKey);

  // Reset on a new trace: adjust state during render so no stale frame is shown.
  if (!Object.is(prevKey, resetKey)) {
    setPrevKey(resetKey);
    setRawIndex(0);
    setPlaying(false);
  }

  const index = Math.min(rawIndex, last);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      const nextIndex = Math.min(index + 1, last);
      setRawIndex(nextIndex);
      if (nextIndex >= last) setPlaying(false);
    }, VISUALIZER.BASE_STEP_MS / speed);
    return () => clearTimeout(id);
  }, [playing, index, speed, last]);

  const setIndex = useCallback((i: number) => setRawIndex(Math.min(Math.max(i, 0), last)), [last]);
  const next = useCallback(() => setRawIndex(Math.min(index + 1, last)), [index, last]);
  const prev = useCallback(() => setRawIndex(Math.max(index - 1, 0)), [index]);
  const first = useCallback(() => setRawIndex(0), []);
  const goLast = useCallback(() => setRawIndex(last), [last]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (last === 0) return;
    if (index >= last) setRawIndex(0);
    setPlaying(true);
  }, [playing, index, last]);

  return { index, playing, speed, setIndex, next, prev, first, last: goLast, toggle, pause, setSpeed };
}

export type Player = ReturnType<typeof usePlayer>;
