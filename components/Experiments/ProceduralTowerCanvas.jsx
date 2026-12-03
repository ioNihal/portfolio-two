"use client";

import { useEffect, useRef, useState } from "react";

const WIDTH = 600;
const HEIGHT = 600;
const DEPTH = 600;
const BOX_COUNT = 20;

function rotateY(x, z, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return { x: x * cosine - z * sine, z: x * sine + z * cosine };
}

function rotateX(y, z, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return { y: y * cosine - z * sine, z: y * cosine + z * sine };
}

function project(x, y, z) {
  const safeZ = Math.max(z, -DEPTH + 50);
  const scale = DEPTH / (DEPTH + safeZ);
  return {
    x: WIDTH / 2 + x * scale,
    y: HEIGHT / 2 + y * scale,
    scale,
  };
}

function getCorners(box) {
  const half = box.size * box.scale / 2;
  return [
    { x: box.x - half, y: box.y - half },
    { x: box.x + half, y: box.y - half },
    { x: box.x + half, y: box.y + half },
    { x: box.x - half, y: box.y + half },
  ];
}

export default function ProceduralTowerCanvas() {
  const canvasRef = useRef(null);
  const showCoordsRef = useRef(false);
  const [showCoords, setShowCoords] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const boxes = [];
    let size = 10;
    let radius = 10;
    for (let index = 0; index < BOX_COUNT; index++) {
      boxes.push({ size, radius, z: index * 20, x: 0, y: 0, scale: 1 });
      size += index * 2;
      radius += index * 2;
    }

    const target = { x: WIDTH / 2, y: HEIGHT / 2, active: false };
    let yaw = 0;
    let pitch = 0;
    let time = 0;
    let last = performance.now();
    let animationFrame = 0;

    const updateTarget = (event) => {
      const bounds = canvas.getBoundingClientRect();
      target.x = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
      target.y = ((event.clientY - bounds.top) / bounds.height) * HEIGHT;
      target.active = true;
    };
    const resetTarget = () => {
      target.active = false;
    };
    canvas.addEventListener("pointermove", updateTarget);
    canvas.addEventListener("pointerleave", resetTarget);

    const draw = (now) => {
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += delta;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rotationTime = reducedMotion ? 0 : time;

      if (target.active) {
        const desiredYaw = ((target.x - WIDTH / 2) / WIDTH) * Math.PI * 0.6;
        const desiredPitch = Math.max(-0.6, Math.min(0.6, ((target.y - HEIGHT / 2) / HEIGHT) * Math.PI * 0.6));
        yaw += (desiredYaw - yaw) * 0.08;
        pitch += (desiredPitch - pitch) * 0.08;
      }

      boxes.forEach((box, index) => {
        const angle = rotationTime * 0.6;
        let x = box.radius * Math.cos(angle);
        let z = box.radius * Math.sin(angle) + box.z;
        let y = 0;

        ({ x, z } = rotateY(x, z, rotationTime * 0.6));
        ({ y, z } = rotateX(y, z, rotationTime * 0.4));

        const influence = Math.pow(1 - index / boxes.length, 2);
        if (target.active) {
          ({ x, z } = rotateY(x, z, yaw * influence));
          ({ y, z } = rotateX(y, z, pitch * influence));
        }

        const point = project(x, y, z);
        box.x = point.x;
        box.y = point.y;
        box.scale = point.scale;
      });

      context.clearRect(0, 0, WIDTH, HEIGHT);
      const accent = getComputedStyle(canvas).color;
      context.fillStyle = accent;
      context.strokeStyle = accent;
      context.lineWidth = 1;

      for (let index = 0; index < boxes.length - 1; index++) {
        const current = getCorners(boxes[index]);
        const next = getCorners(boxes[index + 1]);
        for (let corner = 0; corner < 4; corner++) {
          const following = (corner + 1) % 4;
          context.beginPath();
          context.moveTo(current[corner].x, current[corner].y);
          context.lineTo(current[following].x, current[following].y);
          context.lineTo(next[following].x, next[following].y);
          context.lineTo(next[corner].x, next[corner].y);
          context.closePath();
          context.globalAlpha = 0.08;
          context.fill();
        }
      }

      context.globalAlpha = 0.7;
      boxes.forEach((box) => {
        const side = box.size * box.scale;
        context.strokeRect(box.x - side / 2, box.y - side / 2, side, side);
      });

      context.globalAlpha = 0.3;
      for (let index = 0; index < boxes.length - 1; index++) {
        const current = getCorners(boxes[index]);
        const next = getCorners(boxes[index + 1]);
        for (let corner = 0; corner < 4; corner++) {
          context.beginPath();
          context.moveTo(current[corner].x, current[corner].y);
          context.lineTo(next[corner].x, next[corner].y);
          context.stroke();
        }
      }
      context.globalAlpha = 1;

      if (showCoordsRef.current) {
        context.font = "10px monospace";
        context.fillStyle = accent;
        context.globalAlpha = 0.8;
        boxes.forEach((box, index) => {
          context.fillText(`${index}: (${box.x.toFixed(1)}, ${box.y.toFixed(1)})`, box.x + box.size / 2, box.y - box.size / 2);
        });
        if (target.active) {
          context.fillText(`target: (${target.x.toFixed(1)}, ${target.y.toFixed(1)})`, target.x + 8, target.y - 8);
          context.beginPath();
          context.arc(target.x, target.y, 3, 0, Math.PI * 2);
          context.fill();
        }
        context.globalAlpha = 1;
      }

      animationFrame = window.requestAnimationFrame(draw);
    };

    animationFrame = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      canvas.removeEventListener("pointermove", updateTarget);
      canvas.removeEventListener("pointerleave", resetTarget);
    };
  }, []);

  const toggleCoords = () => {
    showCoordsRef.current = !showCoordsRef.current;
    setShowCoords(showCoordsRef.current);
  };

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-border-main bg-card">
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="A rotating procedural tower of squares that responds to pointer movement"
          className="block aspect-square h-auto w-full text-accent"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-muted">
        <p>20 projected boxes · pointer-responsive</p>
        <button
          type="button"
          onClick={toggleCoords}
          aria-pressed={showCoords}
          className="cursor-pointer text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline"
        >
          {showCoords ? "hide coordinates" : "show coordinates"}
        </button>
      </div>
    </div>
  );
}
