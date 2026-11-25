"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TRACKS = {
  "2048": { tempo: 310, wave: "sine", notes: [261.63, 329.63, 392, 329.63, 293.66, 369.99, 440, 369.99] },
  snake: { tempo: 180, wave: "square", notes: [110, 146.83, 164.81, 146.83, 110, 130.81, 164.81, 196] },
  "tic-tac-toe": { tempo: 390, wave: "triangle", notes: [293.66, 369.99, 440, 369.99, 329.63, 415.3] },
  flappy: { tempo: 145, wave: "triangle", notes: [440, 523.25, 659.25, 523.25, 587.33, 698.46, 587.33, 523.25] },
};

export default function useGameBgm(trackName) {
  const contextRef = useRef(null);
  const timerRef = useRef(null);
  const stepRef = useRef(0);
  const enabledRef = useRef(true);
  const [enabled, setEnabled] = useState(true);
  const [playing, setPlaying] = useState(false);
  const track = TRACKS[trackName];

  const stop = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (contextRef.current?.state === "running") contextRef.current.suspend();
    setPlaying(false);
  }, []);

  const playNote = useCallback(() => {
    const context = contextRef.current;
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = track.wave;
    oscillator.frequency.setValueAtTime(track.notes[stepRef.current % track.notes.length], now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + track.tempo / 1300);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + track.tempo / 1000);
    stepRef.current += 1;
  }, [track]);

  const start = useCallback(async () => {
    if (!enabledRef.current || timerRef.current) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!contextRef.current || contextRef.current.state === "closed") contextRef.current = new AudioContext();
    try {
      await contextRef.current.resume();
      playNote();
      timerRef.current = window.setInterval(playNote, track.tempo);
      setPlaying(true);
    } catch {
      // Audio is optional; browsers may refuse it until a direct user gesture.
    }
  }, [playNote, track.tempo]);

  const toggle = useCallback(() => {
    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      stop();
      return;
    }
    enabledRef.current = true;
    setEnabled(true);
    start();
  }, [start, stop]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      start();
    };
    const onVisibilityChange = () => { if (document.hidden) stop(); };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stop();
      contextRef.current?.close();
    };
  }, [start, stop]);

  return { enabled, playing, start, toggle };
}
