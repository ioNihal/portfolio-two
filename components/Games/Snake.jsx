"use client";

import { useEffect, useRef, useState } from "react";
import GameButton from "./GameButton";
import GameFrame from "./GameFrame";

const SIZE = 18;
const START = [SIZE * 9 + 7, SIZE * 9 + 6, SIZE * 9 + 5];
const DELTAS = { up: -SIZE, down: SIZE, left: -1, right: 1 };
const opposite = { up: "down", down: "up", left: "right", right: "left" };
const nextFood = (snake) => {
  const choices = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((cell) => !snake.includes(cell));
  return choices[Math.floor(Math.random() * choices.length)] ?? -1;
};

export default function Snake() {
  const [snake, setSnake] = useState(START);
  const [food, setFood] = useState(() => nextFood(START));
  const [direction, setDirection] = useState("right");
  const [running, setRunning] = useState(false);
  const [ended, setEnded] = useState(false);
  const touchStart = useRef(null);

  const steer = (next) => {
    setDirection((current) => (opposite[current] === next ? current : next));
    setRunning(true);
  };
  const restart = () => { setSnake(START); setFood(nextFood(START)); setDirection("right"); setRunning(false); setEnded(false); };

  useEffect(() => {
    const keyMap = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
    const onKeyDown = (event) => {
      const next = keyMap[event.key];
      if (!next) return;
      event.preventDefault();
      steer(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => {
      setSnake((current) => {
        const head = current[0];
        const next = head + DELTAS[direction];
        const crossedEdge = (direction === "left" && head % SIZE === 0) || (direction === "right" && head % SIZE === SIZE - 1);
        if (crossedEdge || next < 0 || next >= SIZE * SIZE || current.slice(0, -1).includes(next)) {
          setRunning(false);
          setEnded(true);
          return current;
        }
        const ate = next === food;
        const updated = [next, ...current];
        if (!ate) updated.pop();
        if (ate) setFood(nextFood(updated));
        return updated;
      });
    }, 125);
    return () => window.clearInterval(timer);
  }, [running, direction, food]);

  const onPointerUp = (event) => {
    if (!touchStart.current) return;
    const dx = event.clientX - touchStart.current.x;
    const dy = event.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  };

  return (
    <GameFrame title="Snake" description="Keep moving. Eat the square. Become an inconvenience." instructions="Use arrow keys or WASD. Swipe the board on touch screens." bgm="snake">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex items-end justify-between font-mono text-xs text-muted"><span>length <strong className="text-foreground">{snake.length}</strong></span><span>{ended ? "game over" : running ? "running" : "ready"}</span><GameButton onClick={restart}>reset ↻</GameButton></div>
        <div role="application" aria-label="Snake game board" onPointerDown={(event) => { touchStart.current = { x: event.clientX, y: event.clientY }; }} onPointerUp={onPointerUp} className="grid aspect-square touch-none grid-cols-[repeat(18,minmax(0,1fr))] gap-px border border-border-main bg-border-main p-px select-none">
          {Array.from({ length: SIZE * SIZE }, (_, cell) => <span key={cell} className={snake.includes(cell) ? "bg-foreground" : cell === food ? "bg-accent" : "bg-background"} />)}
        </div>
        <div className="mx-auto mt-6 grid w-36 grid-cols-3 gap-2 font-mono text-xs sm:hidden">
          <span /><GameButton onClick={() => steer("up")}>↑</GameButton><span />
          <GameButton onClick={() => steer("left")}>←</GameButton><GameButton onClick={() => setRunning((value) => !value)}>{running ? "pause" : "start"}</GameButton><GameButton onClick={() => steer("right")}>→</GameButton>
          <span /><GameButton onClick={() => steer("down")}>↓</GameButton><span />
        </div>
      </div>
    </GameFrame>
  );
}
