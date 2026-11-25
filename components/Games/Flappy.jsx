"use client";

import { useEffect, useRef, useState } from "react";
import GameButton from "./GameButton";
import GameFrame from "./GameFrame";

const WIDTH = 480;
const HEIGHT = 640;
const PIPE_WIDTH = 68;
const GAP = 170;
const freshGame = () => ({ y: HEIGHT / 2, velocity: 0, pipes: [{ x: 390, gapY: 260, scored: false }], score: 0 });

export default function Flappy() {
  const canvasRef = useRef(null);
  const gameRef = useRef(freshGame());
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    const styles = getComputedStyle(document.documentElement);
    const background = styles.getPropertyValue("--background").trim() || "#fff";
    const foreground = styles.getPropertyValue("--foreground").trim() || "#111827";
    const accent = styles.getPropertyValue("--accent").trim() || "#4f46e5";
    const border = styles.getPropertyValue("--border").trim() || "rgba(0,0,0,.08)";
    const game = gameRef.current;
    context.fillStyle = background;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.strokeStyle = border;
    context.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 40) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, HEIGHT); context.stroke(); }
    for (let y = 0; y <= HEIGHT; y += 40) { context.beginPath(); context.moveTo(0, y); context.lineTo(WIDTH, y); context.stroke(); }
    context.fillStyle = foreground;
    game.pipes.forEach((pipe) => {
      const top = pipe.gapY - GAP / 2;
      const bottom = pipe.gapY + GAP / 2;
      context.fillRect(pipe.x, 0, PIPE_WIDTH, top);
      context.fillRect(pipe.x, bottom, PIPE_WIDTH, HEIGHT - bottom);
    });
    context.fillStyle = accent;
    context.beginPath();
    context.arc(130, game.y, 14, 0, Math.PI * 2);
    context.fill();
  };

  const reset = (start = false) => {
    gameRef.current = freshGame();
    setScore(0);
    setGameOver(false);
    setRunning(start);
    requestAnimationFrame(draw);
  };
  const flap = () => {
    if (gameOver) { reset(true); return; }
    gameRef.current.velocity = -6.7;
    setRunning(true);
  };

  useEffect(() => { draw(); }, []);

  useEffect(() => {
    if (!running) return undefined;
    let frame;
    const update = () => {
      const game = gameRef.current;
      game.velocity += 0.34;
      game.y += game.velocity;
      game.pipes.forEach((pipe) => { pipe.x -= 2.5; });
      if (game.pipes[game.pipes.length - 1].x < 235) game.pipes.push({ x: WIDTH + 20, gapY: 170 + Math.random() * 300, scored: false });
      game.pipes = game.pipes.filter((pipe) => pipe.x > -PIPE_WIDTH);
      let hit = game.y < 14 || game.y > HEIGHT - 14;
      game.pipes.forEach((pipe) => {
        const withinPipe = 130 + 14 > pipe.x && 130 - 14 < pipe.x + PIPE_WIDTH;
        const outsideGap = game.y - 14 < pipe.gapY - GAP / 2 || game.y + 14 > pipe.gapY + GAP / 2;
        if (withinPipe && outsideGap) hit = true;
        if (!pipe.scored && pipe.x + PIPE_WIDTH < 130) {
          pipe.scored = true;
          game.score += 1;
          setScore(game.score);
        }
      });
      draw();
      if (hit) { setRunning(false); setGameOver(true); return; }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== "Space") return;
      event.preventDefault();
      flap();
    };
    const onVisibility = () => { if (document.hidden) setRunning(false); };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.removeEventListener("keydown", onKeyDown); document.removeEventListener("visibilitychange", onVisibility); };
  }, [gameOver]);

  return (
    <GameFrame title="Flappy" description="A single button is all you get." instructions="Press Space, click, or tap to flap. The game pauses when this tab is hidden." bgm="flappy">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex items-end justify-between font-mono text-xs text-muted"><span>score <strong className="text-foreground">{score}</strong></span><span>{gameOver ? "game over" : running ? "flying" : "ready"}</span><GameButton onClick={() => reset(true)}>restart ↻</GameButton></div>
        <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} onPointerDown={flap} aria-label="Flappy game. Press Space or tap to flap." role="img" className="aspect-[3/4] w-full cursor-pointer touch-none border border-border-main bg-background" />
        <p className="mt-4 text-center font-mono text-xs text-subtle">{gameOver ? "tap or press Space to try again" : running ? "keep going" : "tap to start"}</p>
      </div>
    </GameFrame>
  );
}
