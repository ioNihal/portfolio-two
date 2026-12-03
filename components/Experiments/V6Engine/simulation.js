export const FIRING_ORDER = [1, 4, 2, 5, 3, 6];
/** Order a cylinder goes through after its spark (cycle angle 0 = firing TDC). */
export const STROKES = ["power", "exhaust", "intake", "compression"];
/** Crank throw and connecting-rod length, in drawing units. */
export const CRANK_RADIUS = 26;
export const ROD_LENGTH = 104;

const TAU = Math.PI * 2;
const SLOT = TAU / FIRING_ORDER.length;
const MIN_SPEED = 0.25;
const MAX_SPEED = 2;
/** Equivalent engine rpm at 1× playback. */
const RPM_PER_SPEED = 3000;
/** Real engines turn too fast to animate; at 1× the cycle runs once per second. */
export const SLOW_MOTION = RPM_PER_SPEED / 120;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

export function getEngineRpm(playbackSpeed) {
  return Math.round(clamp(playbackSpeed, MIN_SPEED, MAX_SPEED) * RPM_PER_SPEED);
}

export function createEngineSimulation(playbackSpeed = 0.5) {
  const speed = clamp(playbackSpeed, MIN_SPEED, MAX_SPEED);

  return {
    phase: 0,
    playbackSpeed: speed,
    rpm: getEngineRpm(speed),
    running: true,
    fired: [],
  };
}

export function setEngineRunning(simulation, running) {
  return { ...simulation, running, fired: [] };
}

export function setEnginePlaybackSpeed(simulation, playbackSpeed) {
  const speed = clamp(playbackSpeed, MIN_SPEED, MAX_SPEED);
  return { ...simulation, playbackSpeed: speed, rpm: getEngineRpm(speed) };
}

/** Steps the cycle. `fired` lists cylinders whose spark happened during this step. */
export function advanceEngine(simulation, deltaSeconds) {
  const delta = clamp(deltaSeconds, 0, 0.05);

  if (!simulation.running || delta === 0) {
    return simulation.fired.length ? { ...simulation, fired: [] } : simulation;
  }

  const start = simulation.phase / SLOT;
  const end = start + delta * simulation.playbackSpeed * TAU / SLOT;
  const fired = [];
  for (let tick = Math.floor(start) + 1; tick <= Math.floor(end); tick++) {
    fired.push(FIRING_ORDER[tick % FIRING_ORDER.length]);
  }

  return { ...simulation, phase: (end * SLOT) % TAU, fired };
}

export function advanceEngineClock(simulation, deltaSeconds) {
  const delta = Math.max(0, deltaSeconds);
  if (!simulation.running || delta === 0) return { ...simulation, fired: [] };

  return {
    ...simulation,
    phase: mod(simulation.phase + delta * simulation.playbackSpeed * TAU, TAU),
    fired: [],
  };
}

/** Piston distance from the crank centre along the cylinder axis (slider-crank). */
export function getPistonDistance(crankAngle) {
  const lateral = CRANK_RADIUS * Math.sin(crankAngle);
  return CRANK_RADIUS * Math.cos(crankAngle) + Math.sqrt(ROD_LENGTH ** 2 - lateral ** 2);
}

/** Per-cylinder stroke, piston position and combustion levels for the current phase. */
export function getCylinderStates(simulation) {
  const firingSlot = Math.floor(simulation.phase / SLOT);

  return FIRING_ORDER.map((cylinder, orderIndex) => {
    const cylinderPhase = mod(simulation.phase - orderIndex * SLOT, TAU);
    const crankAngle = cylinderPhase * 2;
    const strokeIndex = Math.min(3, Math.floor(crankAngle / Math.PI));
    const strokeProgress = (crankAngle - strokeIndex * Math.PI) / Math.PI;
    const stroke = STROKES[strokeIndex];
    const power = stroke === "power";

    return {
      cylinder,
      orderIndex,
      crankAngle,
      stroke,
      strokeProgress,
      piston: getPistonDistance(crankAngle),
      burn: power ? Math.pow(1 - strokeProgress, 1.8) : 0,
      ignition: power ? Math.max(0, 1 - strokeProgress / 0.1) : 0,
      firing: orderIndex === firingSlot,
    };
  });
}

/** 1 right at a firing, decaying to 0 before the next. Drives the block shake. */
export function getFiringImpulse(simulation) {
  const progress = (simulation.phase % SLOT) / SLOT;
  return Math.pow(1 - progress, 3);
}
