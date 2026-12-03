import { BUNCH_SPACING, COLLISION_DURATION, getBeamParticles } from "./simulation";

const TAU = Math.PI * 2;
const TRACK_STEPS = 16;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function drawBeam(context, particles, geometry, color, shape) {
  const { centerX, centerY, radiusX, radiusY } = geometry;
  context.fillStyle = color;

  particles.forEach(({ angle, isLeading, fade }) => {
    const x = centerX + Math.cos(angle) * radiusX;
    const y = centerY + Math.sin(angle) * radiusY;
    const radius = isLeading ? 3 : 1 + fade * 1.1;
    context.globalAlpha = isLeading ? 1 : 0.15 + fade * 0.5;
    context.beginPath();

    if (shape === "square") {
      context.rect(x - radius, y - radius, radius * 2, radius * 2);
    } else {
      context.arc(x, y, radius, 0, TAU);
    }

    context.fill();
  });
}

/** Charged tracks bend in the "magnetic field"; neutral ones go straight. */
function drawTrack(context, particle, originX, originY, reach, progress, colors, opacity) {
  const travelled = easeOut(progress);
  const stepLength = particle.speed * reach * travelled / TRACK_STEPS;
  let x = originX;
  let y = originY;

  context.beginPath();
  context.moveTo(x, y);
  for (let step = 1; step <= TRACK_STEPS; step++) {
    const heading = particle.angle + particle.curve * (step / TRACK_STEPS) * travelled;
    x += Math.cos(heading) * stepLength;
    y += Math.sin(heading) * stepLength;
    context.lineTo(x, y);
  }

  context.globalAlpha = opacity * (particle.charged ? 0.7 : 0.4);
  context.strokeStyle = particle.charged ? colors.accent : colors.ink;
  context.stroke();

  context.globalAlpha = opacity * (particle.charged ? 0.95 : 0.6);
  context.fillStyle = particle.charged ? colors.accent : colors.ink;
  context.beginPath();
  context.arc(x, y, particle.charged ? 1.8 : 1.2, 0, TAU);
  context.fill();
}

function drawCollision(context, event, geometry, colors, reach) {
  if (!event) return;

  const progress = event.age / COLLISION_DURATION;
  const opacity = 1 - progress * progress;
  const originX = geometry.centerX + geometry.radiusX;
  const originY = geometry.centerY;

  context.save();
  context.lineWidth = 1.1;
  context.lineCap = "round";

  context.globalAlpha = opacity;
  context.strokeStyle = colors.accent;
  context.beginPath();
  context.arc(originX, originY, 4 + easeOut(progress) * reach * 0.15, 0, TAU);
  context.stroke();

  event.particles.forEach((particle) => {
    drawTrack(context, particle, originX, originY, reach, progress, colors, opacity);
  });

  context.restore();
}

export function drawCollider(context, width, height, simulation, colors) {
  context.clearRect(0, 0, width, height);

  const geometry = {
    centerX: width / 2,
    centerY: height / 2,
    radiusX: Math.min(width * 0.36, height * 0.54),
    radiusY: Math.min(height * 0.32, width * 0.24),
  };
  const { centerX, centerY, radiusX, radiusY } = geometry;
  const reach = Math.min(width, height) * 0.62;
  const font = `9px ${colors.font || "monospace"}`;

  context.save();
  context.strokeStyle = colors.ink;
  context.globalAlpha = 0.22;
  context.lineWidth = 1;
  context.setLineDash([3, 5]);
  context.beginPath();
  context.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, TAU);
  context.stroke();
  context.setLineDash([]);

  context.globalAlpha = 0.1;
  context.beginPath();
  context.ellipse(centerX, centerY, radiusX - 7, radiusY - 5, 0, 0, TAU);
  context.stroke();

  context.strokeStyle = colors.accent;
  context.globalAlpha = 0.42;
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((angle) => {
    const x = centerX + Math.cos(angle) * radiusX;
    const y = centerY + Math.sin(angle) * radiusY;
    context.beginPath();
    context.moveTo(x - Math.cos(angle) * 5, y - Math.sin(angle) * 5);
    context.lineTo(x + Math.cos(angle) * 5, y + Math.sin(angle) * 5);
    context.stroke();
  });

  const interactionX = centerX + radiusX;

  if (simulation.pending) {
    const pulse = (simulation.phase / BUNCH_SPACING) % 1;
    context.strokeStyle = colors.accent;
    context.lineWidth = 1.2;
    context.globalAlpha = 0.55 * (1 - pulse);
    context.beginPath();
    context.arc(interactionX, centerY, 6 + pulse * 14, 0, TAU);
    context.stroke();
  }

  drawBeam(context, getBeamParticles(simulation, 0), geometry, colors.accent, "circle");
  drawBeam(context, getBeamParticles(simulation, 1), geometry, colors.ink, "square");

  context.globalAlpha = 0.9;
  context.fillStyle = colors.accent;
  context.beginPath();
  context.arc(interactionX, centerY, 3, 0, TAU);
  context.fill();
  context.font = font;
  context.textAlign = "right";
  context.fillText("INTERACTION POINT", interactionX - 8, centerY - 9);
  context.textAlign = "left";
  context.globalAlpha = 0.72;
  context.fillText("BEAM A  ↻", 12, 20);
  context.fillStyle = colors.ink;
  context.fillText("BEAM B  ↺", 12, 34);
  context.restore();

  drawCollision(context, simulation.event, geometry, colors, reach);
}