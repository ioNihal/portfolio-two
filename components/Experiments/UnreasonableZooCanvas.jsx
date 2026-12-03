"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/* ════════════════════════════════════════════════════════════════
   Constants
   ════════════════════════════════════════════════════════════════ */

const TAU = Math.PI * 2;
const MAX_STAGE = 8;
const CUTE_EPITHETS = ["the sleepy", "the velvet", "the button-eyed", "the soft thunder"];
const MUTATED_EPITHETS = ["the crooked", "the unblinking", "the hollow", "the many-eyed"];
const BEHAVIORS = ["drifts", "orbits", "skitters", "pulses"];
const TAIL_STYLES = ["curling", "forked", "feathered"];

/* ════════════════════════════════════════════════════════════════
   Utilities
   ════════════════════════════════════════════════════════════════ */

/** FNV-style string hash, salted. */
function hashSeed(value, salt) {
  let hash = (2166136261 ^ salt) >>> 0;
  for (const character of value) {
    hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  }
  return hash >>> 0 || 1;
}

/** Mulberry32 PRNG. */
function seededRandom(seed) {
  let value = seed;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ result >>> 15, result | 1);
    result ^= result + Math.imul(result ^ result >>> 7, result | 61);
    return ((result ^ result >>> 14) >>> 0) / 4294967296;
  };
}

/** Point on a quadratic bezier. */
function quad(a, control, b, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * control.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * control.y + t * t * b.y,
  };
}

/**
 * Point on an ellipse surface with its outward normal angle.
 * `stretch` scales the radius (ripples), `depth` pulls the point inward.
 */
function ellipsePoint(cx, cy, rx, ry, angle, stretch = 1, depth = 0) {
  const nx = Math.cos(angle) / rx;
  const ny = Math.sin(angle) / ry;
  const length = Math.hypot(nx, ny) || 1;
  const ux = nx / length;
  const uy = ny / length;
  return {
    x: cx + Math.cos(angle) * rx * stretch - ux * depth,
    y: cy + Math.sin(angle) * ry * stretch - uy * depth,
    angle: Math.atan2(uy, ux),
  };
}

/** Theme accent → per-creature palette. Hue drifts further with each mutation. */
function getSeedPalette(seed, accentColor, mutation) {
  const hex = accentColor.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (!hex) {
    throw new Error(`Unsupported theme accent color: ${accentColor}`);
  }

  const red = parseInt(hex.slice(0, 2), 16) / 255;
  const green = parseInt(hex.slice(2, 4), 16) / 255;
  const blue = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  const stage = Math.min(mutation, MAX_STAGE);
  const random = seededRandom(seed ^ 0x9e3779b9);
  const seedHue = hue + (random() - 0.5) * 44 + stage * 7;
  const seedSaturation = Math.max(0.35, saturation * (0.82 + random() * 0.18));
  const seedLightness = lightness + (random() - 0.5) * 0.08 - stage * 0.012;
  const color = (hueOffset, saturationScale, lightnessOffset) => {
    const adjustedHue = (seedHue + hueOffset + 360) % 360;
    const adjustedSaturation = Math.max(0, Math.min(1, seedSaturation * saturationScale));
    const adjustedLightness = Math.max(0.25, Math.min(0.82, seedLightness + lightnessOffset));
    return `hsl(${Math.round(adjustedHue)}, ${Math.round(adjustedSaturation * 100)}%, ${Math.round(adjustedLightness * 100)}%)`;
  };

  return {
    body: color(0, 1, 0),
    limbs: color((random() - 0.5) * 18, 0.9, (random() - 0.5) * 0.08),
    appendages: color((random() - 0.5) * 24, 0.84, (random() - 0.5) * 0.1),
    detail: color((random() - 0.5) * 14, 0.92, (random() - 0.5) * 0.06),
  };
}

/* ════════════════════════════════════════════════════════════════
   Audio
   ════════════════════════════════════════════════════════════════ */

function createGrowlCurve(mutation) {
  const amount = 1.4 + mutation * 1.5;
  const curve = new Float32Array(2048);
  const normalization = Math.tanh(amount);

  for (let index = 0; index < curve.length; index++) {
    const sample = index * 2 / (curve.length - 1) - 1;
    curve[index] = Math.tanh(sample * amount) / normalization;
  }
  return curve;
}

function createNoiseSource(audioContext, seed) {
  const buffer = audioContext.createBuffer(1, audioContext.sampleRate, audioContext.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = seededRandom(seed);

  for (let index = 0; index < samples.length; index++) {
    samples[index] = random() * 2 - 1;
  }

  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function createCreatureVoice(audioContext, creature) {
  const random = seededRandom(creature.seed ^ 0x85ebca6b);
  const mutation = creature.stage;
  const baseFrequency = (150 + random() * 70) * (1 - mutation * 0.055);
  const harmonicRatio = 1.42 + random() * 0.035 + mutation * 0.015;
  const now = audioContext.currentTime;
  const carrier = audioContext.createOscillator();
  const harmonic = audioContext.createOscillator();
  const harmonicGain = audioContext.createGain();
  const filter = audioContext.createBiquadFilter();
  const raspFilter = audioContext.createBiquadFilter();
  const raspGain = audioContext.createGain();
  const noise = createNoiseSource(audioContext, creature.seed ^ 0x27d4eb2f);
  const tremolo = audioContext.createGain();
  const tremoloOscillator = audioContext.createOscillator();
  const tremoloDepth = audioContext.createGain();
  const vibratoOscillator = audioContext.createOscillator();
  const vibratoDepth = audioContext.createGain();
  const distortion = audioContext.createWaveShaper();
  const masterGain = audioContext.createGain();

  carrier.type = mutation > 4 ? "sawtooth" : mutation > 0 ? "triangle" : "sine";
  carrier.frequency.setValueAtTime(baseFrequency, now);
  harmonic.type = mutation > 5 ? "sawtooth" : "triangle";
  harmonic.frequency.setValueAtTime(baseFrequency * harmonicRatio, now);
  harmonicGain.gain.setValueAtTime(0.12 + mutation * 0.045, now);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900 + random() * 250 - mutation * 42, now);
  filter.Q.setValueAtTime(0.8 + mutation * 0.16, now);
  raspFilter.type = "bandpass";
  raspFilter.frequency.setValueAtTime(420 + random() * 180 + mutation * 55, now);
  raspFilter.Q.setValueAtTime(0.7 + mutation * 0.08, now);
  raspGain.gain.setValueAtTime(0.004 + mutation * 0.006, now);
  tremolo.gain.setValueAtTime(0.72, now);
  tremoloOscillator.frequency.setValueAtTime(0.28 + random() * 0.2 + mutation * 0.075, now);
  tremoloDepth.gain.setValueAtTime(0.12 + mutation * 0.04, now);
  vibratoOscillator.frequency.setValueAtTime(3.2 + random() * 1.2 + mutation * 0.2, now);
  vibratoDepth.gain.setValueAtTime(1.2 + mutation * 0.8, now);
  distortion.curve = createGrowlCurve(mutation);
  distortion.oversample = "2x";
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.exponentialRampToValueAtTime(0.018, now + 0.2);

  carrier.connect(filter);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(filter);
  filter.connect(tremolo);
  noise.connect(raspFilter);
  raspFilter.connect(raspGain);
  raspGain.connect(tremolo);
  tremolo.connect(distortion);
  distortion.connect(masterGain);
  masterGain.connect(audioContext.destination);
  tremoloOscillator.connect(tremoloDepth);
  tremoloDepth.connect(tremolo.gain);
  vibratoOscillator.connect(vibratoDepth);
  vibratoDepth.connect(carrier.frequency);

  const sources = [carrier, harmonic, noise, tremoloOscillator, vibratoOscillator];
  sources.forEach((source) => source.start(now));
  return { masterGain, sources };
}

function playTransformationSound(audioContext, creature) {
  const random = seededRandom(creature.seed ^ 0xc2b2ae35);
  const mutation = creature.stage;
  const now = audioContext.currentTime;
  const duration = 0.2 + random() * 0.12 + mutation * 0.018;
  const frequency = 300 + random() * 100 - mutation * 24;
  const endingFrequency = frequency * (0.55 + random() * 0.2);
  const oscillator = audioContext.createOscillator();
  const sub = audioContext.createOscillator();
  const subGain = audioContext.createGain();
  const filter = audioContext.createBiquadFilter();
  const envelope = audioContext.createGain();
  const distortion = audioContext.createWaveShaper();

  oscillator.type = mutation > 4 ? "sawtooth" : mutation > 0 ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(frequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(endingFrequency, now + duration);
  sub.type = mutation > 4 ? "triangle" : "sine";
  sub.frequency.setValueAtTime(frequency * 0.48, now);
  sub.frequency.exponentialRampToValueAtTime(endingFrequency * 0.46, now + duration);
  subGain.gain.setValueAtTime(0.1 + mutation * 0.04, now);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1300 + random() * 300 - mutation * 62, now);
  distortion.curve = createGrowlCurve(mutation);
  distortion.oversample = "2x";
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(0.02 + mutation * 0.0015, now + 0.025);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(filter);
  sub.connect(subGain);
  subGain.connect(filter);
  filter.connect(distortion);
  distortion.connect(envelope);
  envelope.connect(audioContext.destination);
  const sources = [oscillator, sub];
  let sourcesRemaining = sources.length;
  sources.forEach((source) => {
    source.onended = () => {
      source.disconnect();
      sourcesRemaining -= 1;
      if (sourcesRemaining === 0) {
        subGain.disconnect();
        filter.disconnect();
        distortion.disconnect();
        envelope.disconnect();
      }
    };
    source.start(now);
    source.stop(now + duration + 0.01);
  });
}

function stopCreatureVoice(audioContext, voice) {
  if (audioContext.state === "closed") {
    voice.sources.forEach((source) => source.disconnect());
    return;
  }

  const now = audioContext.currentTime;
  voice.masterGain.gain.cancelScheduledValues(now);
  voice.masterGain.gain.setValueAtTime(Math.max(voice.masterGain.gain.value, 0.0001), now);
  voice.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  voice.sources.forEach((source) => {
    source.onended = () => source.disconnect();
    source.stop(now + 0.13);
  });
}

/* ════════════════════════════════════════════════════════════════
   Movement — body offset per behavior. (phase, scale) → {x, y}
   ════════════════════════════════════════════════════════════════ */

const MOVEMENTS = {
  drifts: (p, s) => ({ x: Math.sin(p * 0.7) * 17 * s, y: Math.cos(p * 0.9) * 8 * s }),
  orbits: (p, s) => ({ x: Math.cos(p) * 11 * s, y: Math.sin(p) * 15 * s }),
  skitters: (p, s) => ({ x: Math.sin(p * 2.6) * 5 * s, y: Math.cos(p * 3.1) * 4 * s }),
  pulses: (p, s) => ({ x: Math.sin(p * 0.6) * 4 * s, y: Math.sin(p * 1.4) * 12 * s }),
};

/* ════════════════════════════════════════════════════════════════
   Anatomy parts
   Every part is drawn from an anchor {x, y, angle} that the body rig
   places ON its surface, so nothing can float away from the body.
   ════════════════════════════════════════════════════════════════ */

/** Jointed limb with a pointer-reactive sway and forked tip. */
function drawLimb(frame, anchor, index) {
  const { ctx, creature, scale, time, colors, pointerAngle, pointerInfluence } = frame;
  const { stage, mutation } = creature;
  const tug = Math.cos(anchor.angle - pointerAngle) * pointerInfluence * 0.62;
  const step = creature.limbLength * scale / creature.segments;
  const points = [{ x: anchor.x, y: anchor.y }];
  let angle = anchor.angle;

  for (let segment = 0; segment < creature.segments; segment++) {
    angle = anchor.angle + tug + Math.sin(time * creature.motionRate + index * 1.7 + segment * 0.8) * (0.14 + segment * 0.025);
    const previous = points[points.length - 1];
    points.push({ x: previous.x + Math.cos(angle) * step, y: previous.y + Math.sin(angle) * step });
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let point = 1; point < points.length - 1; point++) {
    const midX = (points[point].x + points[point + 1].x) / 2;
    const midY = (points[point].y + points[point + 1].y) / 2;
    ctx.quadraticCurveTo(points[point].x, points[point].y, midX, midY);
  }
  const tip = points[points.length - 1];
  ctx.lineTo(tip.x, tip.y);
  ctx.strokeStyle = colors.limbs;
  ctx.lineCap = "round";
  const limbWidth = mutation === 0 ? 3 : Math.max(1.3, 3 - stage * 0.2);
  ctx.lineWidth = (limbWidth + 4) * scale;
  ctx.globalAlpha = 0.2;
  ctx.stroke();
  ctx.lineWidth = limbWidth * scale;
  ctx.globalAlpha = 0.9;
  ctx.stroke();

  const branches = creature.branchBase[index % creature.branchBase.length] + creature.branchBonus;
  for (let branch = 0; branch < branches; branch++) {
    const branchAngle = angle + (branch - (branches - 1) / 2) * 0.48;
    const branchLength = (10 + ((index + branch) % 4) * 3) * scale;
    const endX = tip.x + Math.cos(branchAngle) * branchLength;
    const endY = tip.y + Math.sin(branchAngle) * branchLength;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 0.9 * scale;
    ctx.globalAlpha = 0.82;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(endX, endY, 1.5 * scale, 0, TAU);
    ctx.fillStyle = colors.detail;
    ctx.fill();
  }

  ctx.fillStyle = colors.detail;
  ctx.globalAlpha = 0.76;
  for (let segment = 2; segment < points.length - 1; segment += 2) {
    ctx.beginPath();
    ctx.arc(points[segment].x, points[segment].y, 1.4 * scale, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, 2 * scale, 0, TAU);
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Tail in one of three styles, growing out along the anchor normal. */
function drawTail(frame, anchor, index) {
  const { ctx, creature, scale, time, colors } = frame;
  const dx = Math.cos(anchor.angle);
  const dy = Math.sin(anchor.angle);
  const px = -dy;
  const py = dx;
  const length = creature.tailLength * scale;
  const sway = Math.sin(time * creature.motionRate + creature.phase + index) * 9 * scale;
  const start = { x: anchor.x, y: anchor.y };
  const end = { x: start.x + dx * length + px * sway, y: start.y + dy * length + py * sway };
  const { tailStyle } = creature;

  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  let control;
  if (tailStyle === "curling") {
    const curl = (index % 2 === 0 ? 1 : -1) * 24 * scale;
    ctx.bezierCurveTo(
      start.x + dx * length * 0.5 + px * sway * 0.5,
      start.y + dy * length * 0.5 + py * sway * 0.5,
      end.x - dx * length * 0.3 + px * curl,
      end.y - dy * length * 0.3 + py * curl,
      end.x,
      end.y,
    );
  } else {
    control = {
      x: start.x + dx * length * 0.58 + px * sway,
      y: start.y + dy * length * 0.58 + py * sway,
    };
    ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
  }
  ctx.strokeStyle = colors.appendages;
  ctx.lineCap = "round";
  ctx.lineWidth = (tailStyle === "feathered" ? 4 : 2.2) * scale;
  ctx.globalAlpha = 0.82;
  ctx.stroke();

  if (tailStyle === "forked") {
    for (const branch of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x + Math.cos(anchor.angle + branch * 0.58) * 15 * scale,
        end.y + Math.sin(anchor.angle + branch * 0.58) * 15 * scale,
      );
      ctx.lineWidth = 1.1 * scale;
      ctx.stroke();
    }
  } else if (tailStyle === "feathered") {
    for (let feather = 1; feather <= 4; feather++) {
      const point = quad(start, control, end, feather / 5);
      const side = feather % 2 === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(
        point.x + Math.cos(anchor.angle + side * 0.9) * 11 * scale,
        point.y + Math.sin(anchor.angle + side * 0.9) * 11 * scale,
      );
      ctx.lineWidth = 0.8 * scale;
      ctx.globalAlpha = 0.62;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** Triangular spine rooted on the surface. */
function drawSpine(frame, anchor) {
  const { ctx, creature, scale, colors } = frame;
  const halfWidth = (2 + creature.stage * 0.45) * scale;
  const length = creature.spineLength * scale;
  const dx = Math.cos(anchor.angle);
  const dy = Math.sin(anchor.angle);

  ctx.beginPath();
  ctx.moveTo(anchor.x - dy * halfWidth, anchor.y + dx * halfWidth);
  ctx.lineTo(anchor.x + dx * length, anchor.y + dy * length);
  ctx.lineTo(anchor.x + dy * halfWidth, anchor.y - dx * halfWidth);
  ctx.closePath();
  ctx.fillStyle = colors.appendages;
  ctx.globalAlpha = 0.86;
  ctx.fill();
  ctx.strokeStyle = colors.detail;
  ctx.lineWidth = 0.8 * scale;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Leaf-shaped wing hinged at a shoulder anchor. */
function drawWing(frame, wing) {
  const { ctx, creature, scale, time, colors } = frame;
  const { x, y, side, vertical } = wing;
  const length = (creature.bodyWidth * 1.25 + 10) * scale * (vertical < 0 ? 1.15 : 0.9);
  const flap = Math.sin(time * creature.motionRate * 2.4 + creature.phase + side) * 0.2;
  const tilt = (vertical < 0 ? 0.7 : 0.4) + flap;
  const angle = side > 0 ? vertical * tilt : Math.PI - vertical * tilt;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const px = -dy;
  const py = dx;
  const tip = { x: x + dx * length, y: y + dy * length };
  const upper = { x: x + dx * length * 0.5 + px * length * 0.3, y: y + dy * length * 0.5 + py * length * 0.3 };
  const lower = { x: x + dx * length * 0.45 - px * length * 0.2, y: y + dy * length * 0.45 - py * length * 0.2 };

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(upper.x, upper.y, tip.x, tip.y);
  ctx.quadraticCurveTo(lower.x, lower.y, x, y);
  ctx.closePath();
  ctx.fillStyle = colors.appendages;
  ctx.globalAlpha = 0.12;
  ctx.fill();
  ctx.strokeStyle = colors.appendages;
  ctx.lineWidth = 1 * scale;
  ctx.globalAlpha = 0.76;
  ctx.stroke();

  for (let vein = 1; vein <= 3; vein++) {
    const ratio = vein / 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(
      upper.x + (lower.x - upper.x) * ratio + dx * length * 0.3,
      upper.y + (lower.y - upper.y) * ratio + dy * length * 0.3,
    );
    ctx.globalAlpha = 0.46;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Whisker-like antenna on the serpent's head. */
function drawAntenna(frame, anchor, index) {
  const { ctx, creature, scale, time, colors } = frame;
  const length = (16 + creature.stage * 2.5) * scale;
  const dx = Math.cos(anchor.angle);
  const dy = Math.sin(anchor.angle);
  const sway = Math.sin(time * creature.motionRate * 1.3 + creature.phase + index * 2) * 4 * scale;
  const control = { x: anchor.x + dx * length * 0.6, y: anchor.y + dy * length * 0.6 };
  const tip = { x: anchor.x + dx * length + length * 0.4, y: anchor.y + dy * length + sway };

  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  ctx.quadraticCurveTo(control.x, control.y, tip.x, tip.y);
  ctx.strokeStyle = colors.appendages;
  ctx.lineCap = "round";
  ctx.lineWidth = 1 * scale;
  ctx.globalAlpha = 0.72;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 1.3 * scale, 0, TAU);
  ctx.fillStyle = colors.detail;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Eyes laid out in rows of up to four; pupils follow the pointer. */
function drawEyes(frame, face) {
  const { ctx, creature, pointer, colors, background, scale } = frame;
  const { eyes, mutation, stage } = creature;
  const radius = face.eyeSize * (mutation === 0 ? 1 : Math.max(0.37, 0.85 - stage * 0.055));
  const columns = Math.min(eyes, 4);
  const rows = Math.ceil(eyes / columns);
  const spacing = Math.max(radius * 2.1, Math.min(face.spacing, face.width / Math.max(1, columns - 1)));
  const rowGap = radius * 2.4;

  for (let eye = 0; eye < eyes; eye++) {
    const row = Math.floor(eye / columns);
    const inRow = Math.min(columns, eyes - row * columns);
    const column = eye - row * columns;
    const eyeX = face.x + (column - (inRow - 1) / 2) * spacing;
    const eyeY = face.y + (row - (rows - 1) / 2) * rowGap;
    const look = pointer.active ? Math.atan2(pointer.y - eyeY, pointer.x - eyeX) : 0;
    const lookOffset = pointer.active ? radius * 0.45 : 0;

    ctx.beginPath();
    ctx.arc(eyeX, eyeY, radius, 0, TAU);
    ctx.fillStyle = background;
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.strokeStyle = colors.detail;
    ctx.lineWidth = 1 * scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX + Math.cos(look) * lookOffset, eyeY + Math.sin(look) * lookOffset, radius * 0.42, 0, TAU);
    ctx.fillStyle = colors.detail;
    ctx.globalAlpha = 0.9;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Smile when newborn, zigzag teeth once mutated. */
function drawMouth(frame, face) {
  const { ctx, creature, scale, colors } = frame;
  const { mutation, stage } = creature;
  const { x, y, maxWidth } = face.mouth;

  ctx.beginPath();
  ctx.strokeStyle = colors.detail;
  ctx.lineCap = "round";
  ctx.lineWidth = (mutation === 0 ? 1.5 : 1 + stage * 0.18) * scale;
  ctx.globalAlpha = 0.9;

  if (mutation === 0) {
    ctx.moveTo(x - 5 * scale, y);
    ctx.quadraticCurveTo(x, y + 6 * scale, x + 5 * scale, y);
  } else {
    const width = Math.min((7 + stage * 2) * scale, maxWidth);
    const teeth = 3 + Math.min(stage, 5);
    ctx.moveTo(x - width, y);
    for (let tooth = 1; tooth <= teeth; tooth++) {
      ctx.lineTo(
        x - width + width * 2 * tooth / teeth,
        y + (tooth % 2 === 0 ? 1 : -1) * (2 + stage * 0.45) * scale,
      );
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/* ════════════════════════════════════════════════════════════════
   Structure — body rigs
   A rig returns: drawBack?, drawBody, face, and anchors:
   { limbs(n), tails(n), spines(n), wings?(), antennae?() }
   ════════════════════════════════════════════════════════════════ */

const WING_MOUNTS = [
  { angle: -0.8, side: 1, vertical: -1 },
  { angle: 0.5, side: 1, vertical: 1 },
  { angle: Math.PI + 0.8, side: -1, vertical: -1 },
  { angle: Math.PI - 0.5, side: -1, vertical: 1 },
];

/**
 * Rippling ellipse body shared by radial / crawler / winged.
 * Anchors use the same ripple as the outline, so parts stay glued on.
 * opts: { limbArc, limbBias, spineArc, rear, faceShift, wings, orbit }
 */
function createEllipseRig(frame, opts) {
  const { ctx, creature, scale, time, center, colors } = frame;
  const { stage } = creature;
  const w = creature.bodyWidth * scale;
  const h = creature.bodyHeight * scale;
  const rippleAmp = 0.035 + stage * 0.012;
  const ripple = (a) => 1 + Math.sin(a * creature.ridges + time * creature.motionRate + creature.phase) * rippleAmp;
  const surface = (a, depth = 2 * scale) => ellipsePoint(center.x, center.y, w, h, a, ripple(a), depth);
  const spread = (n, from, to) => Array.from({ length: n }, (_, i) => from + (to - from) * (i + 0.5) / n);
  const ring = (n, offset = 0) => Array.from({ length: n }, (_, i) => creature.phase + (i + offset) * TAU / n);

  const anchors = {
    limbs: (n) => (opts.limbArc ? spread(n, ...opts.limbArc) : ring(n)).map((a) => {
      const point = surface(a);
      if (opts.limbBias) {
        point.angle = Math.atan2(
          Math.sin(point.angle) + opts.limbBias.y * 0.9,
          Math.cos(point.angle) + opts.limbBias.x * 0.9,
        );
      }
      return point;
    }),
    tails: (n) => Array.from({ length: n }, (_, i) => surface(opts.rear + (i - (n - 1) / 2) * 0.42)),
    spines: (n) => (opts.spineArc ? spread(n, ...opts.spineArc) : ring(n, 0.5)).map((a) => surface(a)),
  };
  if (opts.wings) {
    anchors.wings = () => WING_MOUNTS.map((mount) => ({ ...surface(mount.angle), side: mount.side, vertical: mount.vertical }));
  }

  const faceX = center.x + w * opts.faceShift;
  const face = {
    x: faceX,
    y: center.y - 5 * scale,
    width: w * 1.5,
    eyeSize: 6 * scale,
    spacing: 13 * scale,
    mouth: { x: faceX, y: center.y + (10 + stage * 0.6) * scale, maxWidth: w * 0.7 },
  };

  const drawBack = opts.orbit ? () => {
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(creature.phase + time * 0.08);
    ctx.strokeStyle = colors.detail;
    ctx.lineWidth = 0.8 * scale;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 2.45, h * 1.65, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([2 * scale, 9 * scale]);
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 2.9, h * 2.15, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let index = 0; index < creature.orbitCount; index++) {
      const angle = time * creature.motionRate * (0.25 + index * 0.06) + creature.phase + index * TAU / creature.orbitCount;
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = colors.detail;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * w * 2.45, Math.sin(angle) * h * 1.65, (1.4 + (index % 2)) * scale, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  } : undefined;

  const drawBody = () => {
    const steps = 180;
    ctx.beginPath();
    for (let step = 0; step <= steps; step++) {
      const point = surface(step / steps * TAU, 0);
      if (step === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fillStyle = colors.body;
    ctx.globalAlpha = 0.15;
    ctx.fill();
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = 1.6 * scale;
    ctx.globalAlpha = 0.88;
    ctx.stroke();

    for (let ridge = 1; ridge <= Math.min(creature.ridges, 6); ridge++) {
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, w * ridge / (Math.min(creature.ridges, 6) + 1) * 0.86, h * 0.55, creature.phase, 0, TAU);
      ctx.lineWidth = 0.7 * scale;
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = colors.detail;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  return { drawBack, drawBody, face, anchors };
}

/**
 * Tapered ribbon body. Edge points double as anchors:
 * top edge → spines, belly edge → legs, tail point → tails, head → antennae.
 */
function createSerpentRig(frame) {
  const { ctx, creature, scale, time, center, pointer, width, height, colors, background } = frame;
  const { stage } = creature;
  const count = Math.max(24, creature.segments * 3 + 6);
  const length = creature.bodyWidth * 3.2 * scale;
  const maxHalf = creature.bodyHeight * 0.36 * scale;
  const inset = 2 * scale;
  const points = [];

  for (let index = 0; index <= count; index++) {
    const progress = index / count;
    const x = center.x + (progress - 0.5) * length;
    const tug = pointer.active ? Math.max(0, 1 - Math.abs(pointer.x - x) / (Math.min(width, height) * 0.3)) : 0;
    const wave = Math.sin(progress * Math.PI * 3 + creature.phase - time * creature.motionRate) * creature.bodyHeight * 0.55 * scale;
    points.push({
      x,
      y: center.y + wave + (pointer.y - center.y) * tug * 0.18,
      progress,
      hw: maxHalf * (0.14 + 0.86 * Math.pow(progress, 0.6)),
    });
  }
  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(count, index + 1)];
    const tx = after.x - before.x;
    const ty = after.y - before.y;
    const magnitude = Math.hypot(tx, ty) || 1;
    point.tx = tx / magnitude;
    point.ty = ty / magnitude;
    point.nx = point.ty;
    point.ny = -point.tx;
    if (point.ny > 0) {
      point.nx *= -1;
      point.ny *= -1;
    }
  });

  const top = (p, depth = 0) => {
    const reach = Math.max(0, p.hw - depth);
    return { x: p.x + p.nx * reach, y: p.y + p.ny * reach, angle: Math.atan2(p.ny, p.nx) };
  };
  const belly = (p, depth = 0) => {
    const reach = Math.max(0, p.hw - depth);
    return { x: p.x - p.nx * reach, y: p.y - p.ny * reach, angle: Math.atan2(-p.ny, -p.nx) };
  };
  const pick = (n, k, from = 0.08, to = 0.92) => {
    const index = Math.round((from + (to - from) * (k + 0.5) / n) * count);
    return points[Math.min(count - 1, Math.max(1, index))];
  };

  const tip = points[count];
  const headRy = maxHalf * 1.12;
  const headRx = headRy * 1.25 + stage * 0.5 * scale;
  const head = { x: tip.x + headRx * 0.3, y: tip.y, rx: headRx, ry: headRy };

  const anchors = {
    limbs: (n) => Array.from({ length: n }, (_, k) => {
      const anchor = belly(pick(n, k), inset);
      anchor.angle += k % 2 === 0 ? -0.35 : 0.35;
      return anchor;
    }),
    tails: (n) => {
      const root = points[0];
      return Array.from({ length: n }, (_, i) => ({
        x: root.x + root.tx * inset,
        y: root.y + root.ty * inset,
        angle: Math.atan2(-root.ty, -root.tx) + (i - (n - 1) / 2) * 0.4,
      }));
    },
    spines: (n) => Array.from({ length: n }, (_, k) => top(pick(n, k, 0.1, 0.9), inset)),
    antennae: () => [-1.15, -0.55].map((a) => ellipsePoint(head.x, head.y, head.rx, head.ry, a, 1, inset)),
  };

  const face = {
    x: head.x,
    y: head.y - head.ry * 0.15,
    width: head.rx * 1.4,
    eyeSize: 4.2 * scale,
    spacing: 5.5 * scale,
    mouth: { x: head.x + head.rx * 0.35, y: head.y + head.ry * 0.5, maxWidth: head.rx * 0.8 },
  };

  const drawBody = () => {
    ctx.beginPath();
    points.forEach((p, index) => {
      const edge = top(p);
      if (index === 0) ctx.moveTo(edge.x, edge.y);
      else ctx.lineTo(edge.x, edge.y);
    });
    for (let index = count; index >= 0; index--) {
      const edge = belly(points[index]);
      ctx.lineTo(edge.x, edge.y);
    }
    ctx.closePath();
    ctx.fillStyle = colors.body;
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = 1.6 * scale;
    ctx.globalAlpha = 0.88;
    ctx.stroke();

    ctx.fillStyle = colors.detail;
    ctx.globalAlpha = 0.65;
    points.forEach((p, index) => {
      if (index % 2 !== 0 || index === 0 || index === count) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (1.3 + Math.sin(p.progress * Math.PI) * 1.5) * scale, 0, TAU);
      ctx.fill();
    });

    ctx.beginPath();
    ctx.ellipse(head.x, head.y, head.rx, head.ry, 0, 0, TAU);
    ctx.fillStyle = background;
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.fillStyle = colors.body;
    ctx.globalAlpha = 0.2;
    ctx.fill();
    ctx.strokeStyle = colors.detail;
    ctx.lineWidth = 1.2 * scale;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  return { drawBody, face, anchors };
}

/* ════════════════════════════════════════════════════════════════
   Forms — genome (base traits) + rig (structure)
   ════════════════════════════════════════════════════════════════ */

const FORMS = {
  radial: {
    label: "radial wanderer",
    genome: (r) => ({
      limbs: 4 + Math.floor(r() * 3),
      bodyWidth: 44 + r() * 16,
      bodyHeight: 36 + r() * 16,
      tailCount: r() < 0.3 ? 0 : 1,
      orbitCount: 2 + Math.floor(r() * 4),
    }),
    rig: (frame) => createEllipseRig(frame, {
      rear: frame.creature.phase + Math.PI,
      faceShift: 0,
      orbit: true,
    }),
  },
  crawler: {
    label: "many-legged crawler",
    genome: (r) => ({
      limbs: 4 + Math.floor(r() * 3),
      bodyWidth: 54 + r() * 14,
      bodyHeight: 38 + r() * 14,
      tailCount: r() < 0.3 ? 0 : 1,
      orbitCount: 0,
    }),
    rig: (frame) => createEllipseRig(frame, {
      limbArc: [0.12 * Math.PI, 0.88 * Math.PI],
      limbBias: { x: 0, y: 1 },
      spineArc: [-0.88 * Math.PI, -0.12 * Math.PI],
      rear: Math.PI,
      faceShift: 0.43,
    }),
  },
  serpent: {
    label: "ribbon serpent",
    genome: (r) => ({
      limbs: 0,
      bodyWidth: 78 + r() * 18,
      bodyHeight: 26 + r() * 10,
      tailCount: 0,
      orbitCount: 0,
    }),
    rig: createSerpentRig,
  },
  winged: {
    label: "four-winged drifter",
    genome: (r) => ({
      limbs: 2 + Math.floor(r() * 3),
      bodyWidth: 44 + r() * 16,
      bodyHeight: 36 + r() * 16,
      tailCount: r() < 0.3 ? 0 : 1,
      orbitCount: 0,
    }),
    rig: (frame) => createEllipseRig(frame, {
      limbArc: [0.22 * Math.PI, 0.78 * Math.PI],
      limbBias: { x: 0, y: 1 },
      spineArc: [-0.88 * Math.PI, -0.12 * Math.PI],
      rear: Math.PI,
      faceShift: 0,
      wings: true,
    }),
  },
};
const FORM_KEYS = ["radial", "crawler", "serpent", "winged"];

/* ════════════════════════════════════════════════════════════════
   Mutation — stage steps applied cumulatively (1..stage).
   Base traits never reshuffle, so each stage only builds on the last.
   Add a new step here to add a new mutation.
   ════════════════════════════════════════════════════════════════ */

const MUTATION_STEPS = {
  limbs: (c) => {
    c.limbs += 1;
    c.limbLength += 5;
  },
  eyes: (c, stage) => {
    if (stage <= 6) c.eyes += 1;
  },
  spines: (c) => {
    c.spines = Math.min(c.spines + 2, 18);
    c.spineLength += 2.5;
  },
  body: (c) => {
    c.ridges += 2;
    c.bodyWidth *= 1.025;
    c.bodyHeight *= 1.018;
  },
  motion: (c, stage) => {
    c.motionRate += 0.2;
    c.segments += 1;
    if (stage === 1) c.behavior = c.strangeBehavior;
  },
  tail: (c, stage, random) => {
    c.tailLength += 9;
    if (stage % 2 === 0) {
      c.tailCount = Math.min(c.tailCount + 1, 4);
      c.branchBonus += 1;
    }
    if (stage === 2) c.tailStyle = TAIL_STYLES[1 + Math.floor(random() * 2)];
  },
};

function applyMutation(creature, stage) {
  for (let step = 1; step <= stage; step++) {
    const random = seededRandom(hashSeed(creature.word, 500 + step));
    Object.values(MUTATION_STEPS).forEach((mutate) => mutate(creature, step, random));
  }
}

/* ════════════════════════════════════════════════════════════════
   Creature factory + renderer
   ════════════════════════════════════════════════════════════════ */

function createCreature(word, mutation) {
  const stage = Math.min(mutation, MAX_STAGE);
  const baseSeed = hashSeed(word, 0);
  const random = seededRandom(baseSeed);
  const form = FORM_KEYS[Math.floor(random() * FORM_KEYS.length)];

  const creature = {
    word,
    form,
    mutation,
    stage,
    baseSeed,
    seed: hashSeed(word, mutation + 1),
    phase: random() * TAU,
    ridges: 1 + Math.floor(random() * 2),
    eyes: 2 + Math.floor(random() * 2),
    segments: 3 + Math.floor(random() * 3),
    limbLength: 34 + random() * 18,
    motionRate: 0.65 + random() * 0.8,
    branchBase: Array.from({ length: 20 }, () => 1 + Math.floor(random() * 2)),
    branchBonus: 0,
    behavior: BEHAVIORS[Math.floor(random() * 2)],
    strangeBehavior: BEHAVIORS[2 + Math.floor(random() * 2)],
    epithet: Math.floor(random() * 4),
    spines: 0,
    spineLength: 7,
    tailStyle: "curling",
    tailLength: 42 + random() * 28,
    ...FORMS[form].genome(random),
  };

  applyMutation(creature, stage);
  creature.name = `${word} ${mutation === 0
    ? CUTE_EPITHETS[creature.epithet]
    : MUTATED_EPITHETS[(creature.epithet + mutation) % MUTATED_EPITHETS.length]}`;
  return creature;
}

function getSpecimenReadings(creature, time) {
  const random = seededRandom(creature.seed ^ 0x165667b1);
  const heartRate = Math.round(62 + random() * 12 + creature.motionRate * 14 + creature.stage * 9);
  const movement = Math.sin(time * creature.motionRate + creature.phase);
  const breath = Math.sin(time * 0.55 + creature.phase * 0.7);
  const respiration = Math.round(9 + random() * 4 + creature.motionRate * 2.4 + creature.stage * 1.8 + breath * 1.5);
  const length = (creature.bodyWidth * 1.6 + creature.limbLength * 0.25 + breath * 1.2 + movement * 0.5).toFixed(1);
  const baseBiomass = creature.bodyWidth * creature.bodyHeight * 0.05 + creature.limbs * 2.7 + creature.tailCount * 1.8;
  const biomass = Math.round(baseBiomass * (1 + breath * 0.02 + movement * 0.006));
  const specimenId = creature.baseSeed.toString(16).slice(-6).toUpperCase();

  return { heartRate, respiration, length, biomass, specimenId };
}

function getHeartbeatPath(heartRate, seed, stage) {
  const beatWidth = 3600 / heartRate;
  const phraseBeats = 5 + Math.floor(seededRandom(seed ^ 0x68bc21eb)() * 2);
  const random = seededRandom(seed ^ 0x02e5be93);
  const intervalWobble = 0.025 + stage * 0.008;
  const intervals = Array.from({ length: phraseBeats }, () => 1 + (random() - 0.5) * 2 * intervalWobble);
  const averageInterval = intervals.reduce((sum, interval) => sum + interval, 0) / phraseBeats;
  const beats = intervals.map((interval) => {
    return {
      width: beatWidth * interval / averageInterval,
      baseline: 24,
      pWave: 1 + random() * 1.5,
      qWave: 3 + random() * 2,
      rWave: 13 + random() * 5 + stage * 0.2,
      sWave: 7 + random() * 3 + stage * 0.35,
      tWave: 2 + random() * 2,
    };
  });
  const phraseWidth = beats.reduce((sum, beat) => sum + beat.width, 0);
  const repeats = Math.ceil((240 + phraseWidth) / phraseWidth) + 1;
  const points = [];
  const waveform = [0, 0.1, 0.15, 0.2, 0.38, 0.42, 0.46, 0.49, 0.53, 0.57, 0.7, 0.76, 0.83, 1];

  for (let repeat = 0; repeat < repeats; repeat++) {
    let startX = repeat * phraseWidth;
    for (const beat of beats) {
      for (const position of waveform) {
        const offset = position === 0.15
          ? -beat.pWave
          : position === 0.42
            ? beat.qWave
            : position === 0.49
              ? -beat.rWave
              : position === 0.53
                ? beat.sWave
                : position === 0.76
                  ? -beat.tWave
                  : 0;
        points.push(`${(startX + position * beat.width).toFixed(2)},${(beat.baseline + offset).toFixed(2)}`);
      }
      startX += beat.width;
    }
  }

  return {
    d: `M ${points.join(" L ")}`,
    scrollDistance: phraseWidth,
    duration: phraseWidth / 60,
  };
}

/** Builds the frame, asks the form for its rig, then draws every part from the rig's anchors. */
function drawCreature(ctx, creature, size, time, pointer, colors, background) {
  const { width, height } = size;
  const scale = Math.min(width, height) / 350;
  const motion = MOVEMENTS[creature.behavior](time * creature.motionRate + creature.phase, scale);
  const center = { x: width / 2 + motion.x, y: height / 2 + motion.y };
  const pointerDistance = Math.hypot(pointer.x - center.x, pointer.y - center.y);
  const frame = {
    ctx,
    creature,
    width,
    height,
    time,
    scale,
    pointer,
    colors,
    background,
    center,
    pointerAngle: Math.atan2(pointer.y - center.y, pointer.x - center.x),
    pointerInfluence: pointer.active ? Math.max(0, 1 - pointerDistance / (Math.min(width, height) * 0.55)) : 0,
  };

  const rig = FORMS[creature.form].rig(frame);
  const { anchors } = rig;

  rig.drawBack?.();
  anchors.tails(creature.tailCount).forEach((anchor, index) => drawTail(frame, anchor, index));
  anchors.wings?.().forEach((wing) => drawWing(frame, wing));
  anchors.limbs(creature.limbs).forEach((anchor, index) => drawLimb(frame, anchor, index));
  anchors.spines(creature.spines).forEach((anchor) => drawSpine(frame, anchor));
  rig.drawBody();
  anchors.antennae?.().forEach((anchor, index) => drawAntenna(frame, anchor, index));
  drawEyes(frame, rig.face);
  drawMouth(frame, rig.face);
  ctx.globalAlpha = 1;
}

/* ════════════════════════════════════════════════════════════════
   Component
   ════════════════════════════════════════════════════════════════ */

export default function UnreasonableZooCanvas() {
  const canvasRef = useRef(null);
  const audioContextRef = useRef(null);
  const [wordInput, setWordInput] = useState("curiosity");
  const [creatureWord, setCreatureWord] = useState("curiosity");
  const [mutation, setMutation] = useState(0);
  const creature = useMemo(() => createCreature(creatureWord, mutation), [creatureWord, mutation]);
  const [telemetryTime, setTelemetryTime] = useState(0);
  const readings = useMemo(() => getSpecimenReadings(creature, telemetryTime), [creature, telemetryTime]);
  const heartbeat = useMemo(
    () => getHeartbeatPath(readings.heartRate, creature.seed, creature.stage),
    [creature.seed, creature.stage, readings.heartRate],
  );
  const [error, setError] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState("");

  useEffect(() => {
    const startedAt = performance.now();
    const interval = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1000 : 250;
    const timer = window.setInterval(() => {
      setTelemetryTime((performance.now() - startedAt) / 1000);
    }, interval);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const audioContext = audioContextRef.current;
    if (!soundEnabled || !audioContext || audioContext.state !== "running") return undefined;
    const voice = createCreatureVoice(audioContext, creature);
    playTransformationSound(audioContext, creature);
    return () => stopCreatureVoice(audioContext, voice);
  }, [creature, soundEnabled]);

  useEffect(() => () => {
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });

    if (!canvas || !context) {
      setError("This browser does not support the canvas needed for this experiment.");
      return;
    }

    let width = 0;
    let height = 0;
    let time = 0;
    let lastFrame = 0;
    let animationFrame = 0;
    let background = "";
    let accent = "";
    let colors;
    const pointer = { x: 0, y: 0, active: false };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const readThemeColors = () => {
      background = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
      accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      colors = getSeedPalette(creature.baseSeed, accent, creature.mutation);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      pointer.x = width / 2;
      pointer.y = height / 2;
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    };

    const draw = (now) => {
      const delta = Math.min((now - lastFrame) / 1000 || 0, 0.05);
      lastFrame = now;
      time += delta;
      context.globalAlpha = 1;
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
      drawCreature(context, creature, { width, height }, time, pointer, colors, background);

      if (!reducedMotion) {
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const requestStaticDraw = () => {
      if (reducedMotion) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const updatePointer = (event) => {
      const bounds = canvas.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      pointer.active = true;
      requestStaticDraw();
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      requestStaticDraw();
    };

    const handleKeyDown = (event) => {
      const step = 24;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        pointer.active = true;
        if (event.key === "ArrowUp") pointer.y -= step;
        if (event.key === "ArrowDown") pointer.y += step;
        if (event.key === "ArrowLeft") pointer.x -= step;
        if (event.key === "ArrowRight") pointer.x += step;
        pointer.x = Math.max(0, Math.min(width, pointer.x));
        pointer.y = Math.max(0, Math.min(height, pointer.y));
        requestStaticDraw();
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setMutation((current) => current + 1);
      }
    };

    const updateTheme = () => {
      readThemeColors();
      context.globalAlpha = 1;
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
      requestStaticDraw();
    };

    const handleResize = () => {
      resize();
      requestStaticDraw();
    };

    readThemeColors();
    resize();
    canvas.addEventListener("pointermove", updatePointer);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    canvas.addEventListener("keydown", handleKeyDown);

    const resizeObserver = new ResizeObserver(handleResize);
    const themeObserver = new MutationObserver(updateTheme);
    resizeObserver.observe(canvas);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    if (reducedMotion) requestStaticDraw();
    else animationFrame = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      canvas.removeEventListener("pointermove", updatePointer);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("keydown", handleKeyDown);
    };
  }, [creature]);

  const growCreature = (event) => {
    event.preventDefault();
    const nextWord = wordInput.trim().slice(0, 32) || "nameless";
    setCreatureWord(nextWord);
    setWordInput(nextWord);
    setMutation(0);
  };

  const mutateCreature = () => setMutation((current) => current + 1);

  const toggleSound = async () => {
    setSoundError("");
    if (soundEnabled) {
      setSoundEnabled(false);
      if (audioContextRef.current?.state === "running") {
        try {
          await audioContextRef.current.suspend();
        } catch (audioError) {
          setSoundError(`Sound could not be paused: ${audioError.message}`);
        }
      }
      return;
    }

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      setSoundError("This browser does not support synthesized sound.");
      return;
    }

    try {
      if (!audioContextRef.current || audioContextRef.current.state === "closed") {
        audioContextRef.current = new AudioContextConstructor();
      }
      await audioContextRef.current.resume();
      setSoundEnabled(true);
    } catch (audioError) {
      setSoundError(`Sound could not start: ${audioError.message}`);
    }
  };

  return (
    <div>
      <div className="mt-4 flex flex-col gap-3 border-t border-border-main py-4">
        <p id="unreasonable-zoo-help" className="max-w-prose font-mono text-xs leading-relaxed text-muted">
          Move to tug · click or Enter to mutate from cute to strange · new words reset.
        </p>
        <form onSubmit={growCreature} className="flex items-center gap-3">
          <label htmlFor="zoo-seed-word" className="sr-only">Seed word</label>
          <input
            id="zoo-seed-word"
            value={wordInput}
            onChange={(event) => setWordInput(event.target.value)}
            maxLength={32}
            className="w-28 border-b border-border-main bg-transparent py-1 font-mono text-xs text-foreground outline-none placeholder:text-subtle focus:border-accent sm:w-36"
            placeholder="type a word"
          />
          <button
            type="submit"
            className="cursor-pointer font-mono text-xs text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
          >
            grow ↗
          </button>
        </form>
      </div>
      {error && <p className="mt-3 font-mono text-xs text-accent" role="alert">{error}</p>}
      {soundError && <p className="mt-3 font-mono text-xs text-accent" role="alert">{soundError}</p>}
      <div className="overflow-hidden rounded-lg border border-border-main bg-card">
        <canvas
          ref={canvasRef}
          width={800}
          height={500}
          role="img"
          tabIndex={0}
          aria-label="A living, procedurally generated creature. Move with arrow keys or your pointer; press Enter to mutate it."
          aria-describedby="unreasonable-zoo-help"
          onClick={mutateCreature}
          className="block aspect-[8/5] h-auto w-full bg-background text-accent touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="font-mono text-[11px] text-subtle">CURRENT SPECIMEN</p>
          <p className="mt-1 font-serif text-2xl text-accent" aria-live="polite">{creature.name}</p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {FORMS[creature.form].label} · {creature.limbs || "no"} limbs · {creature.eyes} eyes · {creature.behavior}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {creature.tailCount ? `${creature.tailCount} ${creature.tailStyle} ${creature.tailCount === 1 ? "tail" : "tails"}` : "no tail"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {creature.mutation === 0 ? "newborn" : `mutation ${creature.mutation}`}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={mutateCreature}
            className="cursor-pointer font-mono text-xs text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
          >
            mutate specimen ↻
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundEnabled}
            aria-label="Toggle creature voice loop"
            className="cursor-pointer font-mono text-xs text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
          >
            voice: {soundEnabled ? "on" : "off"}
          </button>
        </div>
      </div>

      <section aria-label="Specimen research estimates" className="mt-6 border-t border-border-main pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-mono text-[11px] text-subtle">SPECIMEN READINGS</h2>
          <p className="font-mono text-[10px] text-muted">LIVE · ID {readings.specimenId}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-subtle">HEART RATE</p>
            <p className="mt-1 font-mono text-xl text-foreground">
              {readings.heartRate}<span className="ml-1 text-[10px] text-muted">bpm</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-subtle">RESPIRATION</p>
            <p className="mt-1 font-mono text-xl text-foreground">
              {readings.respiration}<span className="ml-1 text-[10px] text-muted">/ min</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-subtle">LENGTH EST.</p>
            <p className="mt-1 font-mono text-xl text-foreground">
              {readings.length}<span className="ml-1 text-[10px] text-muted">cm</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-subtle">BIOMASS EST.</p>
            <p className="mt-1 font-mono text-xl text-foreground">
              {readings.biomass}<span className="ml-1 text-[10px] text-muted">g</span>
            </p>
          </div>
        </div>

        <div className="mt-4 border-t border-border-main pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-mono text-[10px] text-subtle">CARDIAC TRACE</p>
            <p className="font-mono text-[10px] text-muted">4s sample · {creature.behavior}</p>
          </div>
          <svg
            viewBox="0 0 240 48"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Seed-derived heartbeat trace at ${readings.heartRate} beats per minute`}
            className="mt-2 block h-12 w-full overflow-hidden text-accent"
          >
            <path d="M 0 24 H 240" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
            <path
              key={`${creature.seed}-${readings.heartRate}`}
              d={heartbeat.d}
              className="heartbeat-trace"
              style={{
                "--scroll-distance": `${(heartbeat.scrollDistance / 240) * 100}%`,
                "--beat-duration": `${heartbeat.duration}s`,
              }}
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-subtle">
          Fictional, seed- and motion-derived estimates · not clinical measurements.
        </p>
      </section>


    </div>
  );
}