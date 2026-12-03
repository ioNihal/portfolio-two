import { FIRING_ORDER } from "./simulation";

const TAU = Math.PI * 2;

function createFiringCycleBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const hitLength = Math.floor(context.sampleRate * 0.1);

  FIRING_ORDER.forEach((cylinder, slot) => {
    let seed = cylinder * 0x45d9f3b;
    const start = Math.floor(slot * context.sampleRate / FIRING_ORDER.length);

    for (let index = 0; index < hitLength; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const time = index / context.sampleRate;
      const attack = Math.min(1, index / (context.sampleRate * 0.002));
      const low = Math.sin(TAU * ((68 + cylinder * 1.5) * time - 12 * time * time)) * Math.exp(-time * 23);
      const click = Math.sin(TAU * (210 + cylinder * 8) * time) * Math.exp(-time * 70);
      const noise = (seed / 4294967295 * 2 - 1) * Math.exp(-time * 85);
      const sample = (low * 0.65 + click * 0.3 + noise * 0.12) * attack * 0.8;
      samples[start + index] += sample;
    }
  });

  return buffer;
}

function createRoarCurve() {
  const curve = new Float32Array(512);
  const amount = 2.4;
  const normalization = Math.tanh(amount);

  for (let index = 0; index < curve.length; index++) {
    const sample = index * 2 / (curve.length - 1) - 1;
    curve[index] = Math.tanh(sample * amount) / normalization;
  }

  return curve;
}

export function createEngineAudio(context) {
  const master = context.createGain();
  const engineGain = context.createGain();
  const highpass = context.createBiquadFilter();
  const filter = context.createBiquadFilter();
  const distortion = context.createWaveShaper();
  const crank = context.createOscillator();
  const firing = context.createOscillator();
  const harmonic = context.createOscillator();
  const pulse = context.createOscillator();
  const pulseDepth = context.createGain();
  const strokeGain = context.createGain();
  const strokeBuffer = createFiringCycleBuffer(context);

  master.gain.setValueAtTime(0.0001, context.currentTime);
  engineGain.gain.setValueAtTime(0.0001, context.currentTime);
  strokeGain.gain.setValueAtTime(0.0001, context.currentTime);
  highpass.type = "highpass";
  highpass.frequency.setValueAtTime(120, context.currentTime);
  highpass.Q.setValueAtTime(0.7, context.currentTime);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1500, context.currentTime);
  filter.Q.setValueAtTime(0.65, context.currentTime);
  distortion.curve = createRoarCurve();
  distortion.oversample = "2x";
  crank.type = "triangle";
  firing.type = "sawtooth";
  harmonic.type = "triangle";
  pulse.type = "sine";
  pulseDepth.gain.setValueAtTime(0.0001, context.currentTime);

  crank.connect(highpass);
  firing.connect(highpass);
  harmonic.connect(highpass);
  highpass.connect(filter);
  filter.connect(distortion);
  distortion.connect(engineGain);
  engineGain.connect(master);
  strokeGain.connect(master);
  master.connect(context.destination);
  pulse.connect(pulseDepth);
  pulseDepth.connect(engineGain.gain);

  [crank, firing, harmonic, pulse].forEach((oscillator) => oscillator.start());

  return {
    context,
    master,
    engineGain,
    highpass,
    filter,
    distortion,
    crank,
    firing,
    harmonic,
    pulse,
    pulseDepth,
    strokeGain,
    strokeBuffer,
    strokeSource: null,
  };
}

export function syncEngineAudio(audio, { enabled, running, rpm, playbackSpeed, phase }) {
  const now = audio.context.currentTime;
  const firingFrequency = rpm / 20;

  audio.master.gain.setTargetAtTime(enabled ? 0.5 : 0.0001, now, 0.06);
  audio.engineGain.gain.setTargetAtTime(running ? 0.030 : 0.0001, now, running ? 0.14 : 0.08);
  audio.crank.frequency.setTargetAtTime(rpm / 30, now, 0.18);
  audio.firing.frequency.setTargetAtTime(firingFrequency, now, 0.18);
  audio.harmonic.frequency.setTargetAtTime(firingFrequency * 2, now, 0.18);
  audio.pulse.frequency.setTargetAtTime(playbackSpeed * FIRING_ORDER.length, now, 0.18);
  audio.highpass.frequency.setTargetAtTime(105 + rpm * 0.018, now, 0.22);
  audio.filter.frequency.setTargetAtTime(1500 + rpm * 0.12, now, 0.22);
  audio.pulseDepth.gain.setTargetAtTime(running ? 0.005 : 0.0001, now, running ? 0.12 : 0.08);
  audio.strokeGain.gain.setTargetAtTime(enabled && running ? 0.38 : 0.0001, now, 0.025);

  if (enabled && running) {
    if (audio.strokeSource) {
      audio.strokeSource.playbackRate.setTargetAtTime(playbackSpeed, now, 0.025);
      return;
    }

    const source = audio.context.createBufferSource();
    source.buffer = audio.strokeBuffer;
    source.loop = true;
    source.playbackRate.setValueAtTime(playbackSpeed, now);
    source.connect(audio.strokeGain);
    source.onended = () => source.disconnect();
    source.start(now, (phase / (Math.PI * 2)) * audio.strokeBuffer.duration);
    audio.strokeSource = source;
    return;
  }

  if (audio.strokeSource) {
    const source = audio.strokeSource;
    audio.strokeSource = null;
    source.stop(now + 0.035);
  }
}

export function disposeEngineAudio(audio) {
  if (audio.strokeSource) {
    audio.strokeSource.stop();
    audio.strokeSource.disconnect();
  }
  [audio.crank, audio.firing, audio.harmonic, audio.pulse].forEach((oscillator) => {
    oscillator.stop();
    oscillator.disconnect();
  });
  audio.pulseDepth.disconnect();
  audio.highpass.disconnect();
  audio.filter.disconnect();
  audio.distortion.disconnect();
  audio.engineGain.disconnect();
  audio.strokeGain.disconnect();
  audio.master.disconnect();
}
