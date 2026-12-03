"use client";

import { useEffect, useRef, useState } from "react";
import {
  createEngineAudio,
  disposeEngineAudio,
  syncEngineAudio,
} from "./audio";
import { drawEngine } from "./draw";
import {
  advanceEngine,
  advanceEngineClock,
  createEngineSimulation,
  getEngineRpm,
  setEnginePlaybackSpeed,
  setEngineRunning,
} from "./simulation";

const INITIAL_SPEED = 0.5;

export default function V6EngineCanvas() {
  const canvasRef = useRef(null);
  const simulationRef = useRef(createEngineSimulation(INITIAL_SPEED));
  const audioRef = useRef(null);
  const soundEnabledRef = useRef(false);
  const requestFrameRef = useRef(null);
  const [running, setRunning] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(INITIAL_SPEED);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [error, setError] = useState("");
  const [soundError, setSoundError] = useState("");
  const rpm = getEngineRpm(playbackSpeed);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) {
      setError("This browser does not support the canvas needed for this experiment.");
      return undefined;
    }

    let width = 0;
    let height = 0;
    let animationFrame = 0;
    let lastFrameTime = 0;
    let hiddenAt = 0;
    let hiddenAudioTime = null;
    let colors = { accent: getComputedStyle(canvas).color, ink: getComputedStyle(document.body).color };

    const draw = () => {
      drawEngine(context, width, height, simulationRef.current, colors);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      draw();
    };

    const frame = (now) => {
      animationFrame = 0;
      const delta = lastFrameTime ? (now - lastFrameTime) / 1000 : 0;
      lastFrameTime = now;
      simulationRef.current = advanceEngine(simulationRef.current, delta);
      draw();

      if (simulationRef.current.running) {
        animationFrame = window.requestAnimationFrame(frame);
      } else {
        lastFrameTime = 0;
      }
    };

    const requestFrame = () => {
      if (document.hidden) return;
      if (!animationFrame) {
        lastFrameTime = performance.now();
        animationFrame = window.requestAnimationFrame(frame);
      }
    };

    const updateTheme = () => {
      colors = {
        accent: getComputedStyle(canvas).color,
        ink: getComputedStyle(document.body).color,
      };
      requestFrame();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hiddenAt = performance.now();
        const audio = audioRef.current;
        hiddenAudioTime = audio && audio.context.state !== "closed"
          ? audio.context.currentTime
          : null;
        window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        lastFrameTime = 0;
        return;
      }

      const audio = audioRef.current;
      if (hiddenAt) {
        const elapsed = hiddenAudioTime !== null && audio && audio.context.state !== "closed"
          ? Math.max(0, audio.context.currentTime - hiddenAudioTime)
          : (performance.now() - hiddenAt) / 1000;
        simulationRef.current = advanceEngineClock(simulationRef.current, elapsed);
        hiddenAt = 0;
        hiddenAudioTime = null;
      }

      if (soundEnabledRef.current && audio && audio.context.state === "suspended") {
        audio.context.resume().then(() => {
          const simulation = simulationRef.current;
          syncEngineAudio(audio, {
            enabled: soundEnabledRef.current,
            running: simulation.running,
            rpm: simulation.rpm,
            playbackSpeed: simulation.playbackSpeed,
            phase: simulation.phase,
          });
        }).catch((audioError) => {
          setSoundError(`Sound could not resume: ${audioError.message}`);
        });
      }
      requestFrame();
    };

    requestFrameRef.current = requestFrame;
    resize();

    const resizeObserver = new ResizeObserver(resize);
    const themeObserver = new MutationObserver(updateTheme);
    resizeObserver.observe(canvas);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (document.hidden) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        simulationRef.current = setEngineRunning(simulationRef.current, false);
        setRunning(false);
      }
      handleVisibilityChange();
    } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      simulationRef.current = setEngineRunning(simulationRef.current, false);
      setRunning(false);
    } else {
      requestFrame();
    }

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      requestFrameRef.current = null;
    };
  }, []);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (!audio) return;

    disposeEngineAudio(audio);
    if (audio.context.state !== "closed") {
      audio.context.close().catch((closeError) => {
        console.error("Could not close V6 engine audio:", closeError);
      });
    }
  }, []);

  const toggleEngine = () => {
    const nextRunning = !simulationRef.current.running;
    simulationRef.current = setEngineRunning(simulationRef.current, nextRunning);
    setRunning(nextRunning);
    if (audioRef.current) {
      syncEngineAudio(audioRef.current, {
        enabled: soundEnabled,
        running: nextRunning,
        rpm: simulationRef.current.rpm,
        playbackSpeed: simulationRef.current.playbackSpeed,
        phase: simulationRef.current.phase,
      });
    }
    requestFrameRef.current?.();
  };

  const changePlaybackSpeed = (event) => {
    const nextSpeed = Number(event.target.value);
    simulationRef.current = setEnginePlaybackSpeed(simulationRef.current, nextSpeed);
    setPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      syncEngineAudio(audioRef.current, {
        enabled: soundEnabled,
        running: simulationRef.current.running,
        rpm: simulationRef.current.rpm,
        playbackSpeed: simulationRef.current.playbackSpeed,
        phase: simulationRef.current.phase,
      });
    }
    requestFrameRef.current?.();
  };

  const toggleSound = async () => {
    setSoundError("");
    if (soundEnabled) {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      if (audioRef.current) {
        syncEngineAudio(audioRef.current, {
          enabled: false,
          running: false,
          rpm: simulationRef.current.rpm,
          playbackSpeed: simulationRef.current.playbackSpeed,
          phase: simulationRef.current.phase,
        });
      }
      return;
    }

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      setSoundError("This browser does not support synthesized sound.");
      return;
    }

    try {
      if (!audioRef.current || audioRef.current.context.state === "closed") {
        const context = new AudioContextConstructor();
        audioRef.current = createEngineAudio(context);
      }
      await audioRef.current.context.resume();
      syncEngineAudio(audioRef.current, {
        enabled: true,
        running: simulationRef.current.running,
        rpm: simulationRef.current.rpm,
        playbackSpeed: simulationRef.current.playbackSpeed,
        phase: simulationRef.current.phase,
      });
      soundEnabledRef.current = true;
      setSoundEnabled(true);
    } catch (audioError) {
      setSoundError(`Sound could not start: ${audioError.message}`);
    }
  };

  return (
    <div>
      <p className="mb-3 font-mono text-xs leading-relaxed text-muted">
        Watch the pistons cycle through a V6 firing order. Opt-in sound adds a low engine loop and a combustion hit for each firing.
      </p>

      <div className="overflow-hidden rounded-lg border border-border-main bg-card">
        <canvas
          ref={canvasRef}
          width={800}
          height={480}
          role="img"
          aria-label="Animated cutaway diagram of six pistons and a crankshaft in a V6 engine"
          className="block aspect-[5/3] h-auto w-full text-accent"
        />
      </div>

      {error && <p className="mt-3 font-mono text-xs text-accent" role="alert">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="button"
          onClick={toggleEngine}
          disabled={Boolean(error)}
          aria-pressed={running}
          className="cursor-pointer font-mono text-xs text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? "pause engine ‖" : "start engine ↻"}
        </button>
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundEnabled}
          className="cursor-pointer font-mono text-xs text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:underline"
        >
          sound: {soundEnabled ? "on" : "off"}
        </button>
      </div>

      {soundError && <p className="mt-3 font-mono text-xs text-accent" role="alert">{soundError}</p>}

      <div className="mt-5 border-t border-border-main pt-4">
        <label htmlFor="v6-playback-speed" className="flex items-baseline justify-between gap-4 font-mono text-xs">
          <span className="text-muted">PLAYBACK SPEED</span>
          <span className="text-foreground">{playbackSpeed.toFixed(2)}× · {rpm.toLocaleString()} RPM</span>
        </label>
        <input
          id="v6-playback-speed"
          type="range"
          min="0.25"
          max="2"
          step="0.25"
          value={playbackSpeed}
          onChange={changePlaybackSpeed}
          disabled={Boolean(error)}
          className="mt-3 w-full cursor-pointer accent-accent disabled:cursor-not-allowed"
        />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border-main pt-4 sm:grid-cols-3">
        <div>
          <p className="font-mono text-[10px] text-subtle">ENGINE RPM</p>
          <p className="mt-1 font-mono text-xl text-foreground" aria-live="polite">{rpm.toLocaleString()}</p>
        </div>
        <div>
          <p className="font-mono text-[10px] text-subtle">FIRING ORDER</p>
          <p className="mt-1 font-mono text-xl text-foreground">1-4-2-5-3-6</p>
        </div>
        <div>
          <p className="font-mono text-[10px] text-subtle">STATUS</p>
          <p className="mt-1 font-mono text-xl text-accent" aria-live="polite">{running ? "running" : "paused"}</p>
        </div>
      </div>

      <p className="mt-4 font-mono text-[10px] leading-relaxed text-subtle">
        Simplified animated model · engine speed and firing hits shape the synthesized browser audio.
      </p>
    </div>
  );
}
