"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./page.module.css";

type Stimulus = {
  id: string;
  positionIndex: number;
  letter: string;
  positionMatch: boolean;
  letterMatch: boolean;
};

type ResponseFlags = {
  position: boolean;
  letter: boolean;
};

type Feedback =
  | {
      tone: "success" | "error" | "info";
      message: string;
    }
  | null;

type Stats = {
  correctPosition: number;
  correctLetter: number;
  falsePosition: number;
  falseLetter: number;
  missedPosition: number;
  missedLetter: number;
  totalTrials: number;
};

const GRID_SIZE = 9;
const GRID_COLS = 3;
const LETTER_POOL = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "J",
  "K",
  "L",
  "M",
  "N",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
];

const INITIAL_STATS: Stats = {
  correctLetter: 0,
  correctPosition: 0,
  falseLetter: 0,
  falsePosition: 0,
  missedLetter: 0,
  missedPosition: 0,
  totalTrials: 0,
};

const INITIAL_RESPONSE: ResponseFlags = {
  letter: false,
  position: false,
};

const randomFrom = <T,>(items: T[], exclude?: T) => {
  if (!items.length) {
    throw new Error("Expected a non-empty items array");
  }
  if (items.length === 1) {
    return items[0];
  }
  let candidate = items[Math.floor(Math.random() * items.length)];
  while (exclude !== undefined && candidate === exclude) {
    candidate = items[Math.floor(Math.random() * items.length)];
  }
  return candidate;
};

const makeId = () => `${Date.now().toString(36)}-${Math.random()}`;

export default function Home() {
  const [stimuli, setStimuli] = useState<Stimulus[]>([]);
  const stimuliRef = useRef<Stimulus[]>([]);

  const [responses, setResponses] = useState<Record<number, ResponseFlags>>({});
  const responsesRef = useRef<Record<number, ResponseFlags>>({});

  const [stats, setStats] = useState<Stats>(INITIAL_STATS);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const [nLevel, setNLevel] = useState(2);
  const [pace, setPace] = useState(2500);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);

  const [tickProgress, setTickProgress] = useState(0);
  const tickStartRef = useRef<number | null>(null);
  const lastEvaluatedRef = useRef(-1);

  const speakLetter = useCallback(
    (letter: string) => {
      if (!speechEnabled) {
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(letter);
      utterance.lang = "en-US";
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    },
    [speechEnabled],
  );

  const generateStimulus = useCallback(
    (history: Stimulus[]): Stimulus => {
      const previous = history.at(-1);
      const previousLetter = previous?.letter;
      const nextLetter = randomFrom(LETTER_POOL, previousLetter);

      const previousPosition = previous?.positionIndex;
      const nextPosition = randomFrom(
        Array.from({ length: GRID_SIZE }, (_, index) => index),
        previousPosition,
      );

      const item: Stimulus = {
        id: makeId(),
        letter: nextLetter,
        positionIndex: nextPosition,
        letterMatch: false,
        positionMatch: false,
      };

      if (history.length >= nLevel) {
        const comparison = history[history.length - nLevel];
        item.positionMatch = comparison.positionIndex === item.positionIndex;
        item.letterMatch = comparison.letter === item.letter;
      }

      return item;
    },
    [nLevel],
  );

  const spawnStimulus = useCallback(() => {
    const history = stimuliRef.current;
    const responseHistory = responsesRef.current;
    const indexToCheck = history.length - 1;

    let missedPosition = 0;
    let missedLetter = 0;

    if (indexToCheck >= 0 && indexToCheck > lastEvaluatedRef.current) {
      const previousStimulus = history[indexToCheck];
      const response = responseHistory[indexToCheck] ?? INITIAL_RESPONSE;

      if (previousStimulus.positionMatch && !response.position) {
        missedPosition = 1;
      }
      if (previousStimulus.letterMatch && !response.letter) {
        missedLetter = 1;
      }
      lastEvaluatedRef.current = indexToCheck;
    }

    const nextStimulus = generateStimulus(history);
    const nextIndex = history.length;
    const newLength = nextIndex + 1;

    setStimuli((prev) => {
      const updated = [...prev, nextStimulus];
      stimuliRef.current = updated;
      return updated;
    });

    setResponses((prev) => {
      const updated = {
        ...prev,
        [nextIndex]: { ...INITIAL_RESPONSE },
      };
      responsesRef.current = updated;
      return updated;
    });

    if (typeof performance !== "undefined") {
      tickStartRef.current = performance.now();
    } else {
      tickStartRef.current = null;
    }
    setTickProgress(0);

    setStats((prev) => ({
      correctLetter: prev.correctLetter,
      correctPosition: prev.correctPosition,
      falseLetter: prev.falseLetter,
      falsePosition: prev.falsePosition,
      missedLetter: prev.missedLetter + missedLetter,
      missedPosition: prev.missedPosition + missedPosition,
      totalTrials: newLength,
    }));

    if (speechEnabled) {
      window.setTimeout(() => speakLetter(nextStimulus.letter), 60);
    }
  }, [generateStimulus, speakLetter, speechEnabled]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    spawnStimulus();
    const interval = window.setInterval(spawnStimulus, pace);
    return () => window.clearInterval(interval);
  }, [isRunning, pace, spawnStimulus]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    let frameId: number;

    const updateProgress = () => {
      if (!isRunning) {
        return;
      }
      const start = tickStartRef.current;

      if (start !== null && typeof performance !== "undefined") {
        const elapsed = performance.now() - start;
        const progress = Math.min(1, elapsed / pace);
        setTickProgress(progress);
      }

      frameId = window.requestAnimationFrame(updateProgress);
    };

    frameId = window.requestAnimationFrame(updateProgress);
    return () => window.cancelAnimationFrame(frameId);
  }, [isRunning, pace]);

  useEffect(() => {
    if (!feedback) {
      return;
    }
    const timeout = window.setTimeout(() => setFeedback(null), 1800);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  useEffect(() => {
    if (!stimuliRef.current.length) {
      return;
    }

    setStimuli((prev) => {
      const recalculated = prev.map((stimulus, index, array) => {
        if (index < nLevel) {
          return {
            ...stimulus,
            letterMatch: false,
            positionMatch: false,
          };
        }

        const comparison = array[index - nLevel];
        return {
          ...stimulus,
          letterMatch: comparison.letter === stimulus.letter,
          positionMatch: comparison.positionIndex === stimulus.positionIndex,
        };
      });

      stimuliRef.current = recalculated;
      return recalculated;
    });
  }, [nLevel]);

  const handleStart = useCallback(() => {
    window.speechSynthesis?.cancel();
    setStimuli([]);
    stimuliRef.current = [];
    setResponses({});
    responsesRef.current = {};
    setStats(INITIAL_STATS);
    lastEvaluatedRef.current = -1;
    tickStartRef.current = null;
    setTickProgress(0);
    setFeedback(null);
    setHasStarted(true);
    setIsRunning(true);
  }, []);

  const handlePause = useCallback(() => {
    setIsRunning(false);
    window.speechSynthesis?.cancel();
  }, []);

  const handleResume = useCallback(() => {
    setIsRunning(true);
  }, []);

  const handleReset = useCallback(() => {
    setIsRunning(false);
    setHasStarted(false);
    setStimuli([]);
    stimuliRef.current = [];
    setResponses({});
    responsesRef.current = {};
    setStats(INITIAL_STATS);
    lastEvaluatedRef.current = -1;
    tickStartRef.current = null;
    setTickProgress(0);
    setFeedback(null);
    window.speechSynthesis?.cancel();
  }, []);

  const activeIndex = stimuli.length - 1;
  const activeStimulus = stimuli.at(-1);
  const activeLetter = activeStimulus?.letter ?? "—";
  const activePosition = activeStimulus?.positionIndex ?? -1;

  const handleMatch = useCallback(
    (kind: "position" | "letter") => {
      const currentIndex = stimuliRef.current.length - 1;
      if (currentIndex < 0) {
        return;
      }

      const currentStimulus = stimuliRef.current[currentIndex];
      const existing =
        responsesRef.current[currentIndex] ?? { ...INITIAL_RESPONSE };

      if (existing[kind]) {
        setFeedback({
          message: "Already recorded for this trial.",
          tone: "info",
        });
        return;
      }

      const updatedResponses = {
        ...responsesRef.current,
        [currentIndex]: { ...existing, [kind]: true },
      };
      responsesRef.current = updatedResponses;
      setResponses(updatedResponses);

      const isMatch =
        kind === "position"
          ? currentStimulus.positionMatch
          : currentStimulus.letterMatch;

      setStats((prev) => {
        if (kind === "position") {
          return {
            ...prev,
            correctPosition: prev.correctPosition + (isMatch ? 1 : 0),
            falsePosition: prev.falsePosition + (isMatch ? 0 : 1),
          };
        }
        return {
          ...prev,
          correctLetter: prev.correctLetter + (isMatch ? 1 : 0),
          falseLetter: prev.falseLetter + (isMatch ? 0 : 1),
        };
      });

      setFeedback({
        message: isMatch
          ? kind === "position"
            ? "Spatial match!"
            : "Audio match!"
          : "False alarm.",
        tone: isMatch ? "success" : "error",
      });
    },
    [],
  );

  const recentStimuli = useMemo(() => {
    const limit = 10;
    const sliceStart = Math.max(0, stimuli.length - limit);
    return stimuli.slice(sliceStart).map((stimulus, index) => {
      const absoluteIndex = sliceStart + index;
      const response = responses[absoluteIndex] ?? INITIAL_RESPONSE;
      const row = Math.floor(stimulus.positionIndex / GRID_COLS) + 1;
      const col = (stimulus.positionIndex % GRID_COLS) + 1;
      return {
        absoluteIndex,
        ...stimulus,
        response,
        row,
        col,
      };
    });
  }, [responses, stimuli]);

  const positionOpportunities =
    stats.correctPosition + stats.missedPosition;
  const letterOpportunities = stats.correctLetter + stats.missedLetter;

  const positionAccuracy =
    positionOpportunities > 0
      ? Math.round((stats.correctPosition / positionOpportunities) * 100)
      : 0;

  const letterAccuracy =
    letterOpportunities > 0
      ? Math.round((stats.correctLetter / letterOpportunities) * 100)
      : 0;

  return (
    <div className={styles.wrapper}>
      <main className={styles.surface}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Dual N-Back Trainer</h1>
            <p className={styles.subtitle}>
              Exercise your working memory by tracking both spatial and audio
              streams simultaneously.
            </p>
          </div>
          <div className={styles.settings}>
            <label className={styles.setting}>
              <span>N level</span>
              <select
                value={nLevel}
                onChange={(event) => setNLevel(Number(event.target.value))}
                disabled={isRunning}
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.setting}>
              <span>Tick speed</span>
              <select
                value={pace}
                onChange={(event) => setPace(Number(event.target.value))}
              >
                <option value={3500}>3.5s</option>
                <option value={3000}>3.0s</option>
                <option value={2500}>2.5s</option>
                <option value={2000}>2.0s</option>
                <option value={1500}>1.5s</option>
              </select>
            </label>
            <label className={styles.settingCheckbox}>
              <input
                type="checkbox"
                checked={speechEnabled}
                onChange={(event) => setSpeechEnabled(event.target.checked)}
              />
              <span>Speak letters</span>
            </label>
          </div>
        </header>

        <section className={styles.boardSection}>
          <div className={styles.boardHeader}>
            <div>
              <h2 className={styles.sectionTitle}>Spatial grid</h2>
              <p className={styles.sectionHint}>
                Watch for locations that repeat {nLevel} turns back.
              </p>
            </div>
            <div className={styles.currentCard}>
              <span className={styles.cardLabel}>Current letter</span>
              <span className={styles.cardValue}>{activeLetter}</span>
            </div>
          </div>

          <div className={styles.grid}>
            {Array.from({ length: GRID_SIZE }, (_, index) => {
              const isActive = index === activePosition;
              return (
                <div
                  key={index}
                  className={`${styles.cell} ${
                    isActive ? styles.activeCell : ""
                  }`}
                >
                  <span>{index + 1}</span>
                </div>
              );
            })}
          </div>

          <div className={styles.progressTrack}>
            <div
              className={styles.progressBar}
              style={{ width: `${Math.floor(tickProgress * 100)}%` }}
            />
          </div>
          <p className={styles.nextCue}>
            Next cue in {Math.max(0, ((1 - tickProgress) * pace) / 1000).toFixed(1)}s
          </p>
        </section>

        <section className={styles.controls}>
          {!hasStarted && (
            <button className={styles.primaryButton} onClick={handleStart}>
              Start session
            </button>
          )}
          {hasStarted && !isRunning && (
            <div className={styles.controlRow}>
              <button className={styles.primaryButton} onClick={handleResume}>
                Resume
              </button>
              <button className={styles.secondaryButton} onClick={handleReset}>
                Reset
              </button>
            </div>
          )}
          {isRunning && (
            <div className={styles.controlRow}>
              <button className={styles.secondaryButton} onClick={handlePause}>
                Pause
              </button>
              <button className={styles.dangerButton} onClick={handleReset}>
                Stop &amp; reset
              </button>
            </div>
          )}

          <div className={styles.controlRow}>
            <button
              className={styles.matchButton}
              onClick={() => handleMatch("position")}
            >
              Spatial match
            </button>
            <button
              className={styles.matchButton}
              onClick={() => handleMatch("letter")}
            >
              Audio match
            </button>
          </div>

          {feedback && (
            <div className={`${styles.feedback} ${styles[feedback.tone]}`}>
              {feedback.message}
            </div>
          )}
        </section>

        <section className={styles.statsSection}>
          <h2 className={styles.sectionTitle}>Performance</h2>
          <div className={styles.statsGrid}>
            <div className={styles.statsCard}>
              <span className={styles.cardLabel}>Trials completed</span>
              <span className={styles.cardValue}>{stats.totalTrials}</span>
            </div>
            <div className={styles.statsCard}>
              <span className={styles.cardLabel}>Spatial accuracy</span>
              <span className={styles.cardValue}>
                {Number.isNaN(positionAccuracy) ? 0 : positionAccuracy}%
              </span>
              <p className={styles.cardDetail}>
                {stats.correctPosition} hits · {stats.falsePosition} false alarms ·{" "}
                {stats.missedPosition} misses
              </p>
            </div>
            <div className={styles.statsCard}>
              <span className={styles.cardLabel}>Audio accuracy</span>
              <span className={styles.cardValue}>
                {Number.isNaN(letterAccuracy) ? 0 : letterAccuracy}%
              </span>
              <p className={styles.cardDetail}>
                {stats.correctLetter} hits · {stats.falseLetter} false alarms ·{" "}
                {stats.missedLetter} misses
              </p>
            </div>
          </div>
        </section>

        <section className={styles.historySection}>
          <div>
            <h2 className={styles.sectionTitle}>Recent cues</h2>
            <p className={styles.sectionHint}>
              Review the last few rounds and how you responded.
            </p>
          </div>
          <ul className={styles.historyList}>
            {recentStimuli.map((stimulus) => (
              <li
                key={stimulus.id}
                className={`${styles.historyItem} ${
                  stimulus.absoluteIndex === activeIndex
                    ? styles.historyActive
                    : ""
                }`}
              >
                <div className={styles.historyBadge}>#{stimulus.absoluteIndex + 1}</div>
                <div className={styles.historyDetails}>
                  <div className={styles.historyRow}>
                    <span>Letter</span>
                    <strong>{stimulus.letter}</strong>
                    {stimulus.letterMatch && (
                      <span className={styles.matchTag}>Match</span>
                    )}
                    {stimulus.absoluteIndex - nLevel >= 0 && (
                      <span className={styles.historyHint}>
                        vs #{stimulus.absoluteIndex - nLevel + 1}
                      </span>
                    )}
                  </div>
                  <div className={styles.historyRow}>
                    <span>Position</span>
                    <strong>
                      Row {stimulus.row}, Col {stimulus.col}
                    </strong>
                    {stimulus.positionMatch && (
                      <span className={styles.matchTag}>Match</span>
                    )}
                  </div>
                </div>
                <div className={styles.responseGroup}>
                  <span
                    className={`${styles.responseDot} ${
                      stimulus.response.letter ? styles.responseHit : ""
                    }`}
                    title="Audio response"
                  >
                    A
                  </span>
                  <span
                    className={`${styles.responseDot} ${
                      stimulus.response.position ? styles.responseHit : ""
                    }`}
                    title="Spatial response"
                  >
                    S
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.instructions}>
          <h2 className={styles.sectionTitle}>How to play</h2>
          <ol className={styles.instructionsList}>
            <li>
              Press <strong>Start session</strong> and focus on both the letter and
              highlighted square.
            </li>
            <li>
              Whenever the <strong>letter</strong> matches the one from{" "}
              <strong>{nLevel}</strong> turns ago, hit <strong>Audio match</strong>.
            </li>
            <li>
              Whenever the <strong>position</strong> matches{" "}
              <strong>{nLevel}</strong> turns ago, hit{" "}
              <strong>Spatial match</strong>.
            </li>
            <li>
              Missed matches count against you, so respond within the time bar
              before the next cue appears.
            </li>
            <li>
              Increase N or shorten the tick speed as you master each level.
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
