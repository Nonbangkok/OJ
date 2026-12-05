import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { VISUALIZER } from '../../config/constants';
import { ActionMenu, Button, InlineError } from '../../components/ui';
import { CodeSplitter, codeColumnStyle, useCodeWidth } from './CodeSplitter';
import { CanvasSizeContext, MotionLayer, motionDuration, useMeasureCanvas } from './motion';
import { CodePanel } from './panels/CodePanel';
import { InputDialog } from './panels/InputDialog';
import { LessonLinks } from './panels/LessonLinks';
import { Narration } from './panels/Narration';
import { PlayerBar } from './panels/PlayerBar';
import { VariablesPanel } from './panels/VariablesPanel';
import { VISUALIZER_PATH } from './registry';
import { useSoundSetting, useStepSound } from './stepSound';
import { TRACK_LABELS, type AnyAlgorithmModule, type Options, type VisualizerEntry } from './types';
import { usePlayer, type Player } from './usePlayer';
import styles from './Viewer.module.css';

interface InputState {
  text: string;
  options: Options;
}

/** Phones start with Code and Variables folded so the canvas, narration and player come first. */
const startsFolded = () => typeof window.matchMedia === 'function' && window.matchMedia(VISUALIZER.PHONE_QUERY).matches;

const withDefaults = (module: AnyAlgorithmModule, options?: Options): Options => ({
  ...Object.fromEntries(module.options.map((o) => [o.key, o.defaultValue])),
  ...options,
});

/**
 * Shortcuts never fire while the user types, works a dialog or menu, or presses a modifier.
 * Space toggles play only from the page itself or a PlayerBar transport control (marked
 * `data-viz-transport`; preventDefault then stops that control's own activation). On any other
 * control Space keeps its native meaning.
 */
function shouldIgnoreKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return true;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if ((target as HTMLElement).isContentEditable || target.closest('[contenteditable]:not([contenteditable="false"])')) return true;
  if (target.closest('[role="dialog"], [role="menu"]')) return true;
  if (event.key === ' ') {
    const onPage = target === document.body || target === document.documentElement;
    return !onPage && target.closest('[data-viz-transport]') === null;
  }
  // Arrows/Home/End in a field (the scrubber included) keep their native behaviour.
  return /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

function usePlayerKeys(player: Player) {
  const { toggle, prev, next, first, last } = player;
  useEffect(() => {
    const actions: Record<string, () => void> = { ' ': toggle, ArrowLeft: prev, ArrowRight: next, Home: first, End: last };
    const onKeyDown = (event: KeyboardEvent) => {
      const action = actions[event.key];
      if (!action || shouldIgnoreKey(event)) return;
      event.preventDefault();
      // Holding Space would flicker play and pause; arrows may repeat to step quickly.
      if (event.key === ' ' && event.repeat) return;
      action();
    };
    // Firefox can activate a focused button on Space keyup even when the keydown was prevented,
    // which would toggle twice; stop the keyup wherever the keydown toggled play.
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ' && !shouldIgnoreKey(event)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [toggle, prev, next, first, last]);
}

function LoadedViewer({ module }: { module: AnyAlgorithmModule }) {
  const [input, setInput] = useState<InputState>(() => ({
    text: module.examples[0].input,
    options: withDefaults(module, module.examples[0].options),
  }));
  const [editing, setEditing] = useState(false);
  const codeTitleId = useId();
  const varsTitleId = useId();
  const [panelsOpen] = useState(() => !startsFolded());
  const layoutRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const [codeWidth, setCodeWidth] = useCodeWidth();

  const steps = useMemo(() => {
    const result = module.parse(input.text, input.options);
    return 'errors' in result ? [] : module.trace(result.value);
  }, [module, input]);
  const code = useMemo(() => (module.codeFor ? module.codeFor(input.options) : module.code), [module, input.options]);
  // The longest narrations size the narration box for the whole trace, so the canvas keeps its height between steps.
  const narrationSizers = useMemo(
    () => [...new Set(steps.map((s) => s.narration))].sort((a, b) => b.length - a.length).slice(0, VISUALIZER.NARRATION_SIZERS),
    [steps],
  );
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const [soundOn, toggleSound] = useSoundSetting();
  useStepSound(player.index, steps, soundOn);
  const [canvas, canvasRef] = useMeasureCanvas();

  const apply = (text: string, options: Options) => {
    player.pause();
    setInput({ text, options });
    setEditing(false);
  };

  const step = steps[player.index];
  const { Renderer } = module;
  // Motion between consecutive steps only (Next, Prev, Play); a jump or a new trace simply shows the step.
  const motion = { stepKey: step, singleStep: player.navigation === 'step', duration: motionDuration(player.speed) };

  return (
    <>
      <div ref={layoutRef} className={styles.layout} style={codeColumnStyle(codeWidth)}>
        <div className={styles.stage}>
          <div
            ref={canvasRef}
            className={styles.canvas}
            aria-label="Visualization"
            role="region"
            style={{ '--viz-scale': canvas.scale } as CSSProperties}
          >
            <CanvasSizeContext value={canvas}>
              <MotionLayer {...motion} trackHeight={!canvas.phone} className={styles.canvasLayer}>
                {step ? <Renderer view={step.view} /> : <InlineError message="This input could not be traced." />}
              </MotionLayer>
            </CanvasSizeContext>
          </div>
          <div className={styles.narration}>
            <Narration index={player.index} total={steps.length} text={step?.narration ?? ''} playing={player.playing} sizers={narrationSizers} />
          </div>
          <PlayerBar player={player} total={steps.length} sound={{ on: soundOn, toggle: toggleSound }}>
            <div className={styles.inputActions}>
              <ActionMenu
                label="Examples"
                trigger="text"
                triggerContent="Examples"
                items={module.examples.map((example, i) => ({
                  key: String(i),
                  label: example.name,
                  onClick: () => apply(example.input, withDefaults(module, example.options)),
                }))}
              />
              <Button
                variant="secondary"
                size="compact"
                onClick={() => {
                  player.pause();
                  setEditing(true);
                }}
              >
                Edit input
              </Button>
            </div>
          </PlayerBar>
        </div>
        <CodeSplitter layoutRef={layoutRef} sideRef={sideRef} onChange={setCodeWidth} />
        <div ref={sideRef} className={styles.side}>
          <details className={`${styles.panel} ${styles.code}`} open={panelsOpen}>
            <summary id={codeTitleId} className={styles.panelTitle}>Code</summary>
            <CodePanel code={code} lines={step?.line ?? []} labelledBy={codeTitleId} />
          </details>
          <details className={`${styles.panel} ${styles.vars}`} open={panelsOpen}>
            <summary id={varsTitleId} className={styles.panelTitle}>Variables</summary>
            <div className={styles.varsBody}>
              {/* Chips only fade in and pulse here: a chip that came or went reflows the row, which is not motion. */}
              <MotionLayer {...motion} trackHeight={false} slide={false}>
                <VariablesPanel vars={step?.vars ?? {}} prev={player.index > 0 ? steps[player.index - 1]?.vars : undefined} labelledBy={varsTitleId} />
              </MotionLayer>
            </div>
          </details>
        </div>
      </div>
      <InputDialog
        open={editing}
        module={module}
        text={input.text}
        options={input.options}
        onApply={apply}
        onClose={() => setEditing(false)}
      />
    </>
  );
}

/** One algorithm's viewer. Key it by slug so moving to another algorithm starts from scratch. */
export function Viewer({ entry }: { entry: VisualizerEntry }) {
  const [module, setModule] = useState<AnyAlgorithmModule | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    entry.load().then(
      (loaded) => {
        if (!cancelled) setModule(loaded.default);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [entry, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <div className={styles.page} data-full-width="">
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <Link to={VISUALIZER_PATH} className={styles.back}>
            <ArrowLeft size={14} aria-hidden="true" />
            Visualizer
          </Link>
          <span className={styles.dot} aria-hidden="true">·</span>
          <h1 className={styles.title}>{entry.name}</h1>
          <span className={styles.dot} aria-hidden="true">·</span>
          <span className={styles.track}>{TRACK_LABELS[entry.track]}</span>
        </div>
        <LessonLinks lessonSlug={entry.lessonSlug} />
      </header>

      {module ? (
        <LoadedViewer module={module} />
      ) : failed ? (
        <InlineError message="Could not load this visualization." onRetry={retry} />
      ) : (
        <p className={styles.muted} role="status">Loading visualization…</p>
      )}

      <section className={styles.about} aria-labelledby="viz-how-it-works">
        <h2 id="viz-how-it-works" className={styles.aboutTitle}>How it works</h2>
        <p className={styles.aboutText}>{entry.howItWorksTh}</p>
        <p className={styles.complexity}>
          <span className={styles.muted}>Complexity</span> <code>{entry.complexity}</code>
        </p>
      </section>
    </div>
  );
}
