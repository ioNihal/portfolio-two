import {
  CRANK_RADIUS,
  FIRING_ORDER,
  SLOW_MOTION,
  getCylinderStates,
  getFiringImpulse,
} from "./simulation";

const TAU = Math.PI * 2;
const CENTER_X = 400;
const CRANK_Y = 392;
const HEAD = 142;
const BORE = 15;
const JACKET = 22;
const PISTON_HALF = 14;

const BANK_LAYOUT = [
  { cylinder: 1, offset: -150, direction: -1 },
  { cylinder: 3, offset: -90, direction: -1 },
  { cylinder: 5, offset: -30, direction: -1 },
  { cylinder: 2, offset: 150, direction: 1 },
  { cylinder: 4, offset: 90, direction: 1 },
  { cylinder: 6, offset: 30, direction: 1 },
];

const TEACHING_ORDER = ["intake", "compression", "power", "exhaust"];
const STROKE_LABELS = { intake: "INTAKE", compression: "COMPRESSION", power: "POWER", exhaust: "EXHAUST" };

/** Faint gas charge in the chamber outside the power stroke. */
function getChargeAlpha(state) {
  if (state.stroke === "intake") return 0.03 + state.strokeProgress * 0.06;
  if (state.stroke === "compression") return 0.09 + state.strokeProgress * 0.14;
  if (state.stroke === "exhaust") return 0.1 * (1 - state.strokeProgress);
  return 0;
}

/** Spoked wheel; the dot makes the rotation readable. */
function drawWheel(context, x, y, radius, angle, color, spokes) {
  context.save();
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineCap = "round";
  context.globalAlpha = 0.72;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.stroke();

  context.globalAlpha = 0.3;
  context.lineWidth = 1;
  context.setLineDash([2, 5]);
  context.beginPath();
  context.arc(x, y, radius - 8, 0, TAU);
  context.stroke();
  context.setLineDash([]);

  context.globalAlpha = 0.55;
  context.lineWidth = 1.5;
  context.beginPath();
  for (let spoke = 0; spoke < spokes; spoke++) {
    const spokeAngle = angle + spoke * TAU / spokes;
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(spokeAngle) * (radius - 8), y + Math.sin(spokeAngle) * (radius - 8));
  }
  context.stroke();

  context.globalAlpha = 0.9;
  context.beginPath();
  context.arc(x + Math.cos(angle) * (radius - 4), y + Math.sin(angle) * (radius - 4), 2.6, 0, TAU);
  context.fill();
  context.restore();
}

/**
 * One cylinder: every moving part hangs off the crank pin, so the rod keeps a
 * constant length (slider-crank), and the chamber lights up with the power stroke.
 */
function drawCylinder(context, layout, state, ui) {
  const { colors, font } = ui;
  const axis = { x: layout.direction * 0.5, y: -0.866 };
  const normal = { x: -axis.y, y: axis.x };
  const origin = { x: CENTER_X + layout.offset, y: CRANK_Y };
  const at = (distance, side = 0) => ({
    x: origin.x + axis.x * distance + normal.x * side,
    y: origin.y + axis.y * distance + normal.y * side,
  });
  const polygon = (...points) => {
    context.beginPath();
    points.forEach((point, index) => (index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y)));
    context.closePath();
  };
  const segment = (from, to) => {
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
  };

  const live = state.firing ? colors.accent : colors.ink;
  const crown = state.piston + 8;
  const wrist = at(state.piston);
  const pin = at(CRANK_RADIUS * Math.cos(state.crankAngle), CRANK_RADIUS * Math.sin(state.crankAngle));

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";

  polygon(at(34, -JACKET), at(HEAD + 8, -JACKET), at(HEAD + 8, JACKET), at(34, JACKET));
  context.fillStyle = colors.ink;
  context.globalAlpha = 0.05;
  context.fill();
  context.strokeStyle = colors.ink;
  context.globalAlpha = 0.28;
  context.lineWidth = 1.5;
  context.stroke();

  polygon(at(crown, -BORE), at(HEAD, -BORE), at(HEAD, BORE), at(crown, BORE));
  context.fillStyle = colors.ink;
  context.globalAlpha = getChargeAlpha(state);
  context.fill();
  if (state.burn > 0.01) {
    context.fillStyle = colors.accent;
    context.globalAlpha = Math.min(0.9, 0.08 + state.burn * 0.55 + state.ignition * 0.3);
    context.fill();
  }

  context.strokeStyle = colors.ink;
  context.globalAlpha = 0.55;
  context.lineWidth = 2;
  segment(at(34, -BORE), at(HEAD, -BORE));
  context.moveTo(at(34, BORE).x, at(34, BORE).y);
  context.lineTo(at(HEAD, BORE).x, at(HEAD, BORE).y);
  context.stroke();
  context.lineWidth = 4;
  context.globalAlpha = 0.7;
  segment(at(HEAD, -BORE), at(HEAD, BORE));
  context.stroke();

  const plug = at(HEAD + 14);
  context.lineWidth = 3;
  segment(at(HEAD), plug);
  context.stroke();
  context.beginPath();
  context.arc(plug.x, plug.y, 2.5, 0, TAU);
  context.fillStyle = colors.ink;
  context.fill();

  if (state.ignition > 0.02) {
    const axisAngle = Math.atan2(axis.y, axis.x);
    context.strokeStyle = colors.accent;
    context.lineWidth = 1.5;
    context.globalAlpha = state.ignition;
    context.beginPath();
    for (let ray = 0; ray < 7; ray++) {
      const angle = axisAngle + (ray - 3) * 0.42;
      context.moveTo(plug.x + Math.cos(angle) * 4, plug.y + Math.sin(angle) * 4);
      context.lineTo(plug.x + Math.cos(angle) * (6 + state.ignition * 12), plug.y + Math.sin(angle) * (6 + state.ignition * 12));
    }
    context.stroke();
  }

  if (state.stroke === "exhaust") {
    context.fillStyle = colors.ink;
    for (let puff = 0; puff < 3; puff++) {
      const position = at(HEAD + 22 + state.strokeProgress * 46 + puff * 13, (puff - 1) * 7 * (0.4 + state.strokeProgress));
      context.globalAlpha = 0.3 * (1 - state.strokeProgress);
      context.beginPath();
      context.arc(position.x, position.y, 2.2 + puff * 0.9 + state.strokeProgress * 2, 0, TAU);
      context.fill();
    }
  }

  context.strokeStyle = colors.ink;
  context.globalAlpha = 0.14;
  context.lineWidth = 1;
  context.setLineDash([2, 4]);
  context.beginPath();
  context.arc(origin.x, origin.y, CRANK_RADIUS, 0, TAU);
  context.stroke();
  context.setLineDash([]);

  context.strokeStyle = live;
  context.globalAlpha = state.firing ? 0.95 : 0.6;
  context.lineWidth = state.burn > 0.2 ? 4 : 3;
  segment(wrist, pin);
  context.stroke();

  context.strokeStyle = colors.ink;
  context.globalAlpha = 0.42;
  context.lineWidth = 6;
  segment(origin, pin);
  context.stroke();
  context.fillStyle = colors.ink;
  context.globalAlpha = 0.5;
  context.beginPath();
  context.arc(origin.x, origin.y, 8, 0, TAU);
  context.fill();
  context.fillStyle = live;
  context.globalAlpha = 0.95;
  context.beginPath();
  context.arc(pin.x, pin.y, state.firing ? 5.2 : 4.4, 0, TAU);
  context.fill();

  polygon(at(state.piston - 16, -PISTON_HALF), at(crown, -PISTON_HALF), at(crown, PISTON_HALF), at(state.piston - 16, PISTON_HALF));
  context.fillStyle = live;
  context.globalAlpha = state.firing ? 0.3 : 0.18;
  context.fill();
  context.strokeStyle = live;
  context.globalAlpha = state.firing ? 1 : 0.75;
  context.lineWidth = 2;
  context.stroke();
  context.lineWidth = 1;
  segment(at(state.piston + 3, -PISTON_HALF), at(state.piston + 3, PISTON_HALF));
  context.stroke();
  context.fillStyle = live;
  context.beginPath();
  context.arc(wrist.x, wrist.y, 3.2, 0, TAU);
  context.fill();

  const label = at(HEAD + 98);
  context.textAlign = "center";
  context.fillStyle = live;
  context.globalAlpha = 0.9;
  context.font = font(12, "bold");
  context.fillText(String(layout.cylinder), label.x, label.y);
  context.globalAlpha = state.firing ? 0.9 : 0.5;
  context.font = font(8);
  context.fillText(state.stroke[0].toUpperCase(), label.x, label.y + 11);

  context.restore();
}

function drawFiringOrder(context, activeCylinder, ui) {
  const { colors, font } = ui;
  const startX = 315;
  const gap = 34;

  context.font = font(10);
  context.textAlign = "left";
  context.globalAlpha = 0.65;
  context.fillStyle = colors.ink;
  context.fillText("FIRING ORDER", 28, 54);

  FIRING_ORDER.forEach((cylinder, index) => {
    context.globalAlpha = cylinder === activeCylinder ? 1 : 0.38;
    context.fillStyle = cylinder === activeCylinder ? colors.accent : colors.ink;
    context.fillText(String(cylinder), startX + index * gap, 54);
    if (index < FIRING_ORDER.length - 1) {
      context.globalAlpha = 0.35;
      context.fillStyle = colors.ink;
      context.fillText("·", startX + index * gap + 20, 54);
    }
  });
}

/** Teaching-order strip (intake → compression → power → exhaust) for cylinder 1. */
function drawCycleStrip(context, state, ui) {
  const { colors, font, compact } = ui;
  const x = 250;
  const y = 80;
  const width = 300;
  const segment = width / 4;
  const active = TEACHING_ORDER.indexOf(state.stroke);

  context.textAlign = "left";
  context.font = font(10);
  context.fillStyle = colors.ink;
  context.globalAlpha = 0.62;
  context.fillText("CYLINDER 1 STROKE", 28, y + 6);

  TEACHING_ORDER.forEach((stroke, index) => {
    const isActive = index === active;
    context.fillStyle = isActive ? colors.accent : colors.ink;
    context.globalAlpha = isActive ? 0.55 : 0.14;
    context.fillRect(x + index * segment + 1.5, y, segment - 3, 6);
    context.globalAlpha = isActive ? 1 : 0.45;
    context.textAlign = "center";
    context.font = font(9);
    context.fillText(compact ? STROKE_LABELS[stroke][0] : STROKE_LABELS[stroke], x + (index + 0.5) * segment, y + 21);
  });

  const markerX = x + (active + state.strokeProgress) / 4 * width;
  context.strokeStyle = colors.accent;
  context.globalAlpha = 1;
  context.lineWidth = 2;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(markerX, y - 4);
  context.lineTo(markerX, y + 10);
  context.stroke();
}

export function drawEngine(context, width, height, simulation, colors, options = {}) {
  context.clearRect(0, 0, width, height);

  const scale = Math.min(width / 800, height / 480);
  const offsetX = (width - 800 * scale) / 2;
  const offsetY = (height - 480 * scale) / 2;
  const mono = colors.font || "monospace";
  /** Keeps text at least 9 screen px on small canvases. */
  const font = (size, weight = "") => `${weight} ${Math.max(size, 9 / scale)}px ${mono}`.trim();
  const ui = { colors, font, compact: scale < 0.6 };

  context.save();
  context.translate(offsetX, offsetY);
  context.scale(scale, scale);

  const states = getCylinderStates(simulation);
  const stateByCylinder = new Map(states.map((state) => [state.cylinder, state]));
  const activeCylinder = states.find((state) => state.firing)?.cylinder;

  context.font = font(10);
  context.textAlign = "left";
  context.fillStyle = colors.ink;
  context.globalAlpha = 0.62;
  context.fillText(`V6 · FOUR-STROKE · ${SLOW_MOTION}× SLOW MOTION`, 28, 30);
  context.textAlign = "right";
  context.fillStyle = colors.accent;
  context.globalAlpha = 0.9;
  context.fillText(`${simulation.rpm.toLocaleString()} RPM`, 772, 30);

  drawFiringOrder(context, activeCylinder, ui);
  drawCycleStrip(context, stateByCylinder.get(1), ui);

  const loadNorm = Math.min(1, Math.max(0, (simulation.rpm - 750) / 5250));
  const impulse = simulation.running && options.shake ? getFiringImpulse(simulation) : 0;
  const shake = (1.2 + loadNorm * 1.8) * impulse;

  context.save();
  context.translate(Math.sin(simulation.phase * 83) * shake, Math.cos(simulation.phase * 127) * shake * 0.8);

  context.globalAlpha = 0.24;
  context.strokeStyle = colors.ink;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(CENTER_X, 150);
  context.lineTo(CENTER_X, CRANK_Y);
  context.stroke();

  context.globalAlpha = 0.28;
  context.lineWidth = 8;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(150, CRANK_Y);
  context.lineTo(650, CRANK_Y);
  context.stroke();

  const crankAngle = simulation.phase * 2;
  drawWheel(context, 650, CRANK_Y, 34, crankAngle, colors.accent, 3);
  drawWheel(context, 150, CRANK_Y, 18, crankAngle, colors.ink, 2);

  BANK_LAYOUT.forEach((layout) => {
    drawCylinder(context, layout, stateByCylinder.get(layout.cylinder), ui);
  });

  context.globalAlpha = 0.62;
  context.fillStyle = colors.ink;
  context.font = font(9);
  context.textAlign = "center";
  context.fillText("CRANKSHAFT", CENTER_X, 452);
  context.restore();

  context.restore();
}