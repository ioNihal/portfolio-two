const TAU = Math.PI * 2;

export const COLLISION_DURATION = 1.8;
export const BUNCH_COUNT = 4;
/** Angular gap between bunches; beams meet at the interaction point every BUNCH_SPACING of phase. */
export const BUNCH_SPACING = TAU / BUNCH_COUNT;

const TAIL_LENGTH = 5;
const TAIL_STEP = 0.07;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function clampEnergy(energy) {
  return clamp(Math.round(energy), 1, 10);
}

/** Mulberry32 PRNG. */
function createRandom(seed) {
  let value = seed >>> 0;

  return () => {
    value += 0x6d2b79f5;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Beam angular speed in rad/s. */
export function getBeamSpeed(energy) {
  return 0.9 + energy * 0.22;
}

export function createSimulation(energy = 4, seed = (Math.random() * 4294967296) >>> 0) {
  return {
    seed,
    phase: 0,
    running: false,
    pending: false,
    energy: clampEnergy(energy),
    collisions: 0,
    detectedParticles: 0,
    event: null,
  };
}

export function setSimulationRunning(simulation, running) {
  return { ...simulation, running };
}

export function setCollisionEnergy(simulation, energy) {
  return { ...simulation, energy: clampEnergy(energy) };
}

/** Arms a collision for the next bunch crossing. Needs running beams. */
export function requestCollision(simulation) {
  return simulation.running && !simulation.pending ? { ...simulation, pending: true } : simulation;
}

function fireCollision(simulation) {
  const id = simulation.collisions + 1;
  const random = createRandom(simulation.seed ^ Math.imul(id, 0x45d9f3b) ^ Math.imul(simulation.energy, 0x9e3779b9));
  const count = 8 + simulation.energy * 2;
  const particles = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * TAU + (random() - 0.5) * 0.22;
    const speed = 0.35 + random() * 0.8;
    const charged = random() > 0.35;
    const curve = charged ? (random() - 0.5) * 2.4 : 0;
    return { angle, speed, charged, curve };
  });

  return {
    ...simulation,
    pending: false,
    collisions: id,
    detectedParticles: simulation.detectedParticles + count,
    event: { id, age: 0, particles },
  };
}

/** Steps beams and the active event; fires an armed collision when bunches cross. */
export function advanceSimulation(simulation, deltaSeconds) {
  const delta = clamp(deltaSeconds, 0, 0.05);
  let next = simulation;

  if (simulation.event) {
    const age = simulation.event.age + delta;
    next = { ...next, event: age < COLLISION_DURATION ? { ...simulation.event, age } : null };
  }

  if (simulation.running) {
    const phase = simulation.phase + getBeamSpeed(simulation.energy) * delta;
    const crossed = Math.floor(phase / BUNCH_SPACING) > Math.floor(simulation.phase / BUNCH_SPACING);
    next = { ...next, phase };
    if (crossed && next.pending) next = fireCollision(next);
  }

  return next;
}

/** Bunch heads plus fading tails for one beam (0 = clockwise, 1 = counter-clockwise). */
export function getBeamParticles(simulation, beam) {
  const direction = beam === 0 ? 1 : -1;
  const head = simulation.phase * direction;
  const particles = [];

  for (let bunch = 0; bunch < BUNCH_COUNT; bunch++) {
    for (let tail = 0; tail < TAIL_LENGTH; tail++) {
      particles.push({
        angle: head + bunch * BUNCH_SPACING - direction * tail * TAIL_STEP,
        isLeading: tail === 0,
        fade: 1 - tail / TAIL_LENGTH,
      });
    }
  }

  return particles;
}