"use client";

import { useEffect, useRef, useState } from "react";
import { drawCollider } from "./draw";
import {
  createColliderAudio,
  disposeColliderAudio,
  playCollisionAudio,
  setColliderAudioEnabled,
  setAcceleratorAudio,
} from "./audio";
import {
  advanceSimulation,
  createSimulation,
  requestCollision,
  setCollisionEnergy,
  setSimulationRunning,
} from "./simulation";

export default function ParticleColliderCanvas() {
  const canvasRef = useRef(null);
  const simulationRef = useRef(null);
  if (simulationRef.current === null) simulationRef.current = createSimulation();
  const audioRef = useRef(null);
  const soundEnabledRef = useRef(false);
  const requestDrawRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [armed, setArmed] = useState(false);
  const [energy, setEnergy] = useState(4);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [stats, setStats] = useState({ collisions: 0, detectedParticles: 0 });
  const [error, setError] = useState("");
  const [soundError, setSoundError] = useState("");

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
    let visible = true;

    const readColors = () => ({
      accent: getComputedStyle(canvas).color,
      ink: getComputedStyle(document.body).color,
      font: getComputedStyle(canvas).fontFamily,
    });
    let colors = readColors();

    const draw = () => {
      drawCollider(context, width, height, simulationRef.current, colors);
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

    /** Collisions now fire inside the loop, so stats and sound follow the visual. */
    const handleCollision = (state) => {
      setStats({ collisions: state.collisions, detectedParticles: state.detectedParticles });
      setArmed(false);
      if (soundEnabledRef.current && audioRef.current) {
        playCollisionAudio(audioRef.current, state.energy);
      }
    };

    const frame = (now) => {
      animationFrame = 0;
      if (!visible) {
        lastFrameTime = 0;
        return;
      }

      const delta = lastFrameTime ? (now - lastFrameTime) / 1000 : 0;
      lastFrameTime = now;
      const previous = simulationRef.current;
      const next = advanceSimulation(previous, delta);
      simulationRef.current = next;
      if (next.collisions !== previous.collisions) handleCollision(next);
      draw();

      if (next.running || next.event) {
        animationFrame = window.requestAnimationFrame(frame);
      } else {
        lastFrameTime = 0;
      }
    };

    const requestDraw = () => {
      if (!animationFrame) {
        lastFrameTime = performance.now();
        animationFrame = window.requestAnimationFrame(frame);
      }
    };

    const updateTheme = () => {
      colors = readColors();
      requestDraw();
    };

    /** Offscreen: stop drawing and silence the hum. */
    const handleVisibility = ([entry]) => {
      visible = entry.isIntersecting;
      const audio = audioRef.current;
      if (audio && soundEnabledRef.current) {
        setAcceleratorAudio(audio, visible && simulationRef.current.running, simulationRef.current.energy);
      }
      if (visible) requestDraw();
    };

    requestDrawRef.current = requestDraw;
    resize();

    const resizeObserver = new ResizeObserver(resize);
    const themeObserver = new MutationObserver(updateTheme);
    const visibilityObserver = new IntersectionObserver(handleVisibility);
    resizeObserver.observe(canvas);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    visibilityObserver.observe(canvas);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      visibilityObserver.disconnect();
      requestDrawRef.current = null;
    };
  }, []);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (!audio) return;

    audioRef.current = null;
    disposeColliderAudio(audio);
    if (audio.context.state !== "closed") {
      audio.context.close().catch((closeError) => {
        console.error("Could not close particle collider audio:", closeError);
      });
    }
  }, []);

  const toggleRunning = () => {
    const nextRunning = !simulationRef.current.running;
    simulationRef.current = setSimulationRunning(simulationRef.current, nextRunning);
    setRunning(nextRunning);
    if (soundEnabled && audioRef.current) {
      setAcceleratorAudio(audioRef.current, nextRunning, energy);
    }
    requestDrawRef.current?.();
  };

  const changeEnergy = (event) => {
    const nextEnergy = Number(event.target.value);
    simulationRef.current = setCollisionEnergy(simulationRef.current, nextEnergy);
    setEnergy(nextEnergy);
    if (soundEnabled && audioRef.current) {
      setAcceleratorAudio(audioRef.current, simulationRef.current.running, nextEnergy);
    }
    requestDrawRef.current?.();
  };

  const armCollision = () => {
    simulationRef.current = requestCollision(simulationRef.current);
    setArmed(simulationRef.current.pending);
    requestDrawRef.current?.();
  };

  const reset = () => {
    simulationRef.current = createSimulation(energy);
    setRunning(false);
    setArmed(false);
    if (soundEnabled && audioRef.current) {
      setAcceleratorAudio(audioRef.current, false, energy);
    }
    setStats({ collisions: 0, detectedParticles: 0 });
    requestDrawRef.current?.();
  };

  const setSound = (enabled) => {
    soundEnabledRef.current = enabled;
    setSoundEnabled(enabled);
  };

  const toggleSound = async () => {
    setSoundError("");
    if (soundEnabled) {
      setSound(false);
      if (audioRef.current) {
        setAcceleratorAudio(audioRef.current, false, energy);
        setColliderAudioEnabled(audioRef.current, false);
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
        audioRef.current = createColliderAudio(context);
      }
      await audioRef.current.context.resume();
      setColliderAudioEnabled(audioRef.current, true);
      setAcceleratorAudio(audioRef.current, simulationRef.current.running, energy);
      setSound(true);
    } catch (audioError) {
      setSoundError(`Sound could not start: ${audioError.message}`);
    }
  };

  const status = armed ? "armed" : running ? "running" : "idle";

  return (
    <div>
      <p className="mb-3 font-mono text-xs leading-relaxed text-muted">
        Start the beams, set an energy, then fire. The collision triggers when the bunches next cross at the interaction point. Sound is opt-in; pause whenever you like.
      </p>

      <div className="overflow-hidden rounded-lg border border-border-main bg-card">
        <canvas
          ref={canvasRef}
          width={800}
          height={500}
          role="img"
          aria-label="Two counter-rotating particle beams orbiting a detector ring"
          className="block aspect-[8/5] h-auto w-full text-accent"
        />
      </div>

      {error && <p className="mt-3 font-mono text-xs text-accent" role="alert">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="button"
          onClick={toggleRunning}
          disabled={Boolean(error)}
          aria-pressed={running}
          className="cursor-pointer font-mono text-xs text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? "pause beams ‖" : "start beams ↻"}
        </button>
        <button
          type="button"
          onClick={armCollision}
          disabled={Boolean(error) || !running || armed}
          className="cursor-pointer font-mono text-xs text-accent underline-offset-4 hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {armed ? "armed · waiting for crossing" : "fire collision ✦"}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={Boolean(error)}
          className="cursor-pointer font-mono text-xs text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          reset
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
        <label htmlFor="collider-energy" className="flex items-baseline justify-between gap-4 font-mono text-xs">
          <span className="text-muted">COLLISION ENERGY</span>
          <span className="text-foreground">{energy} TeV</span>
        </label>
        <input
          id="collider-energy"
          type="range"
          min="1"
          max="10"
          step="1"
          value={energy}
          onChange={changeEnergy}
          disabled={Boolean(error)}
          aria-valuetext={`${energy} TeV`}
          className="mt-3 w-full cursor-pointer accent-accent disabled:cursor-not-allowed"
        />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border-main pt-4 sm:grid-cols-3">
        <div>
          <dt className="font-mono text-[10px] text-subtle">COLLISIONS</dt>
          <dd className="mt-1 font-mono text-xl text-foreground" aria-live="polite">{stats.collisions}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] text-subtle">PARTICLES DETECTED</dt>
          <dd className="mt-1 font-mono text-xl text-foreground" aria-live="polite">{stats.detectedParticles}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] text-subtle">BEAM STATUS</dt>
          <dd className="mt-1 font-mono text-xl text-accent" aria-live="polite">{status}</dd>
        </div>
      </dl>

      <p className="mt-4 font-mono text-[10px] leading-relaxed text-subtle">
        A playful visualization, not a physical simulation.
      </p>
    </div>
  );
}