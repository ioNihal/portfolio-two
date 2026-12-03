"use client";

import { useEffect, useRef, useState } from "react";

const WIDTH = 300;
const HEIGHT = 200;
const CELL_SIZE = 2;
const STROKES_PER_CELL = 6;

function mulberry32(seed) {
  return function random() {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function generateStrokes(data, angles, seed) {
  const random = mulberry32(seed);
  const strokes = [];

  for (let y = 0; y < HEIGHT; y += CELL_SIZE) {
    for (let x = 0; x < WIDTH; x += CELL_SIZE) {
      const pixel = x + y * WIDTH;
      const angle = angles[pixel];
      const red = data[pixel * 4];
      const green = data[pixel * 4 + 1];
      const blue = data[pixel * 4 + 2];

      for (let index = 0; index < STROKES_PER_CELL; index++) {
        const jitterX = (random() - 0.5) * CELL_SIZE;
        const jitterY = (random() - 0.5) * CELL_SIZE;
        const strokeAngle = angle + (random() - 0.5) * 0.45;
        const length = 4 * (0.4 + random() * 1.3);

        strokes.push({
          x: x + jitterX,
          y: y + jitterY,
          dx: Math.cos(strokeAngle) * length,
          dy: Math.sin(strokeAngle) * length,
          width: 0.4 + random() * 1.2,
          color: `rgb(${red},${green},${blue})`,
        });
      }
    }
  }

  for (let index = strokes.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [strokes[index], strokes[other]] = [strokes[other], strokes[index]];
  }

  return strokes;
}

function buildPaintingData(image) {
  const source = document.createElement("canvas");
  source.width = WIDTH;
  source.height = HEIGHT;
  const sourceContext = source.getContext("2d", { willReadFrequently: true });

  if (!sourceContext) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  sourceContext.drawImage(image, 0, 0, WIDTH, HEIGHT);
  const data = sourceContext.getImageData(0, 0, WIDTH, HEIGHT).data;
  const grayscale = new Float32Array(WIDTH * HEIGHT);
  const angles = new Float32Array(WIDTH * HEIGHT);

  for (let pixel = 0; pixel < WIDTH * HEIGHT; pixel++) {
    const offset = pixel * 4;
    grayscale[pixel] = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
  }

  for (let y = 1; y < HEIGHT - 1; y++) {
    for (let x = 1; x < WIDTH - 1; x++) {
      const pixel = x + y * WIDTH;
      const gradientX = grayscale[pixel + 1] - grayscale[pixel - 1];
      const gradientY = grayscale[pixel + WIDTH] - grayscale[pixel - WIDTH];
      angles[pixel] = 0.5 * Math.atan2(2 * gradientX * gradientY, gradientX * gradientX - gradientY * gradientY);
    }
  }

  return { data, angles };
}

export default function StarryNightCanvas() {
  const canvasRef = useRef(null);
  const [paintingData, setPaintingData] = useState(null);
  const [seed, setSeed] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    const image = new Image();
    let cancelled = false;

    image.onload = () => {
      try {
        const data = buildPaintingData(image);
        if (!cancelled) setPaintingData(data);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message);
      }
    };
    image.onerror = () => {
      if (!cancelled) setError("The reference image could not be loaded.");
    };
    image.src = "/assets/starrynight-by-van-gogh.webp";

    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !paintingData) return;

    const strokes = generateStrokes(paintingData.data, paintingData.angles, seed);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const strokesPerFrame = reducedMotion ? strokes.length : 250;
    let index = 0;
    let animationFrame = 0;

    context.clearRect(0, 0, WIDTH, HEIGHT);

    const drawFrame = () => {
      const end = Math.min(index + strokesPerFrame, strokes.length);
      for (; index < end; index++) {
        const stroke = strokes[index];
        context.strokeStyle = stroke.color;
        context.lineWidth = stroke.width;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(stroke.x - stroke.dx, stroke.y - stroke.dy);
        context.lineTo(stroke.x + stroke.dx, stroke.y + stroke.dy);
        context.stroke();
      }
      if (index < strokes.length) animationFrame = window.requestAnimationFrame(drawFrame);
    };

    drawFrame();
    return () => window.cancelAnimationFrame(animationFrame);
  }, [paintingData, seed]);

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-border-main bg-card">
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="A procedural brush-stroke interpretation of The Starry Night"
          className="block h-auto w-full"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-muted">
        <p aria-live="polite">
          {error || (paintingData ? `seed ${seed} · ${STROKES_PER_CELL.toLocaleString()} strokes per tile` : "Preparing the canvas…")}
        </p>
        <button
          type="button"
          onClick={() => setSeed((current) => current + 1)}
          disabled={!paintingData || Boolean(error)}
          className="cursor-pointer text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          randomize ↻
        </button>
      </div>
    </div>
  );
}
