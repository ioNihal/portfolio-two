"use client";

import { useEffect, useRef, useState } from "react";
import GameButton from "./GameButton";
import GameFrame from "./GameFrame";

const SIZE = 4;
const emptyBoard = () => Array(SIZE * SIZE).fill(0);
const addTile = (board) => {
  const empty = board.flatMap((value, index) => (value ? [] : [index]));
  if (!empty.length) return board;
  const next = [...board];
  next[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  return next;
};
const newBoard = () => addTile(addTile(emptyBoard()));

function slide(line) {
  const compact = line.filter(Boolean);
  let score = 0;
  const merged = [];
  for (let i = 0; i < compact.length; i += 1) {
    if (compact[i] === compact[i + 1]) {
      const value = compact[i] * 2;
      merged.push(value);
      score += value;
      i += 1;
    } else merged.push(compact[i]);
  }
  return { line: [...merged, ...Array(SIZE - merged.length).fill(0)], score };
}

function move(board, direction) {
  const next = emptyBoard();
  let earned = 0;
  for (let row = 0; row < SIZE; row += 1) {
    const indexes = direction === "left" || direction === "right"
      ? Array.from({ length: SIZE }, (_, col) => row * SIZE + col)
      : Array.from({ length: SIZE }, (_, col) => col * SIZE + row);
    const ordered = direction === "right" || direction === "down" ? [...indexes].reverse() : indexes;
    const result = slide(ordered.map((index) => board[index]));
    earned += result.score;
    ordered.forEach((index, i) => { next[index] = result.line[i]; });
  }
  const changed = next.some((value, index) => value !== board[index]);
  return { board: changed ? addTile(next) : board, earned, changed };
}

export default function Game2048() {
  const [board, setBoard] = useState(newBoard);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const touchStart = useRef(null);

  useEffect(() => {
    setBest(Number(window.localStorage.getItem("2048-best") || 0));
  }, []);

  const play = (direction) => {
    const result = move(board, direction);
    if (!result.changed) return;
    const nextScore = score + result.earned;
    setBoard(result.board);
    setScore(nextScore);
    if (nextScore > best) {
      setBest(nextScore);
      window.localStorage.setItem("2048-best", String(nextScore));
    }
  };

  useEffect(() => {
    const keys = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const onKeyDown = (event) => {
      if (!keys[event.key]) return;
      event.preventDefault();
      play(keys[event.key]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [board, score, best]);

  const reset = () => { setBoard(newBoard()); setScore(0); };
  const onPointerUp = (event) => {
    if (!touchStart.current) return;
    const dx = event.clientX - touchStart.current.x;
    const dy = event.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    play(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  };

  return (
    <GameFrame title="2048" description="Make matching numbers make bigger numbers." instructions="Use arrow keys or swipe on the board. Your best score stays on this device." bgm="2048">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex items-end justify-between font-mono text-xs text-muted"><span>score <strong className="text-foreground">{score}</strong></span><span>best <strong className="text-foreground">{best}</strong></span><GameButton onClick={reset}>new game ↻</GameButton></div>
        <div role="application" aria-label="2048 board" onPointerDown={(event) => { touchStart.current = { x: event.clientX, y: event.clientY }; }} onPointerUp={onPointerUp} className="grid aspect-square touch-none grid-cols-4 gap-2 rounded-sm border border-border-main bg-card p-2 select-none">
          {board.map((value, index) => <div key={index} className={`flex items-center justify-center rounded-sm font-mono text-xl font-bold sm:text-2xl ${value ? "bg-foreground text-background" : "bg-btn-sec text-subtle"}`}>{value || ""}</div>)}
        </div>
      </div>
    </GameFrame>
  );
}
