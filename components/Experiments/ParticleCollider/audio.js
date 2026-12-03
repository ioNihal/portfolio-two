function createNoiseBurst(context, destination, energy) {
  const duration = 0.24;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);

  for (let index = 0; index < samples.length; index++) {
    const fade = 1 - index / samples.length;
    samples[index] = (Math.random() * 2 - 1) * fade;
  }

  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  const now = context.currentTime;

  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(500 + energy * 120, now);
  filter.Q.setValueAtTime(0.7, now);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(0.08, now + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(destination);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    envelope.disconnect();
  };
  source.start(now);
  source.stop(now + duration);
}

export function createColliderAudio(context) {
  const master = context.createGain();
  const filter = context.createBiquadFilter();
  const engineGain = context.createGain();
  const hum = context.createOscillator();
  const overtone = context.createOscillator();
  const modulation = context.createOscillator();
  const modulationDepth = context.createGain();

  master.gain.setValueAtTime(0.0001, context.currentTime);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, context.currentTime);
  filter.Q.setValueAtTime(0.6, context.currentTime);
  engineGain.gain.setValueAtTime(0.0001, context.currentTime);
  hum.type = "triangle";
  hum.frequency.setValueAtTime(48, context.currentTime);
  overtone.type = "sine";
  overtone.frequency.setValueAtTime(76, context.currentTime);
  modulation.type = "sine";
  modulation.frequency.setValueAtTime(2.2, context.currentTime);
  modulationDepth.gain.setValueAtTime(0.0001, context.currentTime);

  hum.connect(filter);
  overtone.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(master);
  master.connect(context.destination);
  modulation.connect(modulationDepth);
  modulationDepth.connect(engineGain.gain);

  hum.start();
  overtone.start();
  modulation.start();

  return { context, master, filter, engineGain, hum, overtone, modulation, modulationDepth };
}

export function setColliderAudioEnabled(audio, enabled) {
  audio.master.gain.setTargetAtTime(enabled ? 0.38 : 0.0001, audio.context.currentTime, 0.04);
}

export function setAcceleratorAudio(audio, running, energy) {
  const { context } = audio;
  const now = context.currentTime;
  const baseFrequency = 42 + energy * 7;

  audio.hum.frequency.setTargetAtTime(running ? baseFrequency : 32, now, running ? 0.35 : 0.12);
  audio.overtone.frequency.setTargetAtTime(running ? baseFrequency * 1.58 : 49, now, running ? 0.35 : 0.12);
  audio.filter.frequency.setTargetAtTime(running ? 180 + energy * 24 : 110, now, 0.25);
  audio.engineGain.gain.setTargetAtTime(running ? 0.075 : 0.0001, now, running ? 0.16 : 0.08);
  audio.modulation.frequency.setTargetAtTime(1.5 + energy * 0.12, now, 0.25);
  audio.modulationDepth.gain.setTargetAtTime(running ? 0.012 : 0.0001, now, 0.12);
}

export function playCollisionAudio(audio, energy) {
  const { context, master } = audio;
  const now = context.currentTime;
  const impact = context.createOscillator();
  const envelope = context.createGain();

  impact.type = "sine";
  impact.frequency.setValueAtTime(110 + energy * 12, now);
  impact.frequency.exponentialRampToValueAtTime(34 + energy * 2, now + 0.32);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(0.32, now + 0.014);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
  impact.connect(envelope);
  envelope.connect(master);
  impact.onended = () => {
    impact.disconnect();
    envelope.disconnect();
  };
  impact.start(now);
  impact.stop(now + 0.4);

  createNoiseBurst(context, master, energy);
}

/** Safe to call twice (e.g. React strict-mode remounts). */
export function disposeColliderAudio(audio) {
  [audio.hum, audio.overtone, audio.modulation].forEach((source) => {
    try {
      source.stop();
    } catch {
      /* already stopped */
    }
    source.disconnect();
  });
  audio.filter.disconnect();
  audio.engineGain.disconnect();
  audio.modulationDepth.disconnect();
  audio.master.disconnect();
}