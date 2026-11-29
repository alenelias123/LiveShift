const PITCHES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

class LiveKeyShift extends AudioWorkletProcessor {
  constructor() {
    super();
    this.semitones = 0;
    this.bufferSize = 32768;
    this.rings = [new Float32Array(this.bufferSize), new Float32Array(this.bufferSize)];
    this.write = 0;
    this.phase = 0;
    this.samples = new Float32Array(0);
    this.analyzeEvery = Math.floor(sampleRate * 2.5);
    this.port.onmessage = ({ data }) => { if (data.type === "shift") this.semitones = Math.max(-12, Math.min(12, Number(data.semitones) || 0)); };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input?.length || !output?.length) return true;
    const mono = input.length > 1
      ? input[0].map((value, i) => (value + input[1][i]) * 0.5)
      : input[0];
    this.collect(mono);
    const ratio = 2 ** (this.semitones / 12);
    const delay = 2048;
    const span = 4096;
    for (let i = 0; i < output[0].length; i++) {
      const writeIndex = this.write;
      const p = this.phase;
      const aDelay = delay + p * span;
      const bDelay = delay + ((p + 0.5) % 1) * span;
      const wa = 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
      const wb = 1 - wa;
      for (let channel = 0; channel < output.length; channel++) {
        const sourceChannel = input[Math.min(channel, input.length - 1)];
        const ring = this.rings[channel] ?? this.rings[0];
        ring[writeIndex] = sourceChannel[i] ?? 0;
        if (ratio === 1) {
          output[channel][i] = sourceChannel[i] ?? 0;
        } else {
          const a = this.read(ring, writeIndex, aDelay);
          const b = this.read(ring, writeIndex, bDelay);
          output[channel][i] = a * wa + b * wb;
        }
      }
      this.write = (writeIndex + 1) % this.bufferSize;
      this.phase = (p + (1 - ratio) / span) % 1;
      if (this.phase < 0) this.phase += 1;
    }
    return true;
  }

  read(ring, writeIndex, delay) {
    const position = (writeIndex - delay + this.bufferSize) % this.bufferSize;
    const lo = Math.floor(position);
    const hi = (lo + 1) % this.bufferSize;
    const frac = position - lo;
    return ring[lo] * (1 - frac) + ring[hi] * frac;
  }

  collect(frame) {
    const combined = new Float32Array(this.samples.length + frame.length);
    combined.set(this.samples);
    combined.set(frame, this.samples.length);
    if (combined.length >= this.analyzeEvery) {
      const segment = combined.slice(-Math.min(combined.length, Math.floor(sampleRate * 4)));
      const analysis = estimateKey(segment, sampleRate);
      if (analysis) this.port.postMessage({ type: "key", ...analysis });
      this.samples = combined.slice(-Math.floor(sampleRate * 2));
    } else this.samples = combined;
  }
}

function estimateKey(samples, rate) {
  const size = 8192;
  const chroma = new Float64Array(12);
  let frames = 0;
  const availableFrames = Math.floor((samples.length - size) / 4096) + 1;
  const frameCount = Math.min(4, availableFrames);
  const hop = frameCount > 1 ? Math.floor((samples.length - size) / (frameCount - 1)) : 0;
  for (let frame = 0; frame < frameCount; frame++) {
    const offset = frame * hop;
    const real = new Float64Array(size);
    const imag = new Float64Array(size);
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const sample = samples[offset + i];
      energy += sample * sample;
      real[i] = sample * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
    }
    if (energy < size * 1e-7) continue;
    fft(real, imag);
    for (let bin = 1; bin < size / 2; bin++) {
      const frequency = bin * rate / size;
      if (frequency < 65 || frequency > 2000) continue;
      const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
      const cents = Math.abs(69 + 12 * Math.log2(frequency / 440) - midi);
      if (midi >= 36 && midi <= 84 && cents < 0.45) {
        chroma[((midi % 12) + 12) % 12] += Math.hypot(real[bin], imag[bin]);
      }
    }
    frames++;
  }
  if (!frames) return null;
  const mean = chroma.reduce((a, b) => a + b, 0) / 12;
  const centered = chroma.map(value => value - mean);
  let best = { score: -Infinity, root: 0, minor: false };
  for (let root = 0; root < 12; root++) for (const minor of [false, true]) {
    const profile = minor ? MINOR : MAJOR;
    let score = 0, norm = 0;
    for (let i = 0; i < 12; i++) { score += centered[(i + root) % 12] * profile[i]; norm += profile[i] ** 2; }
    score /= Math.sqrt(norm);
    if (score > best.score) best = { score, root, minor };
  }
  const chord = estimateChord(centered);
  return {
    key: `${PITCHES[best.root]} ${best.minor ? "minor" : "major"}`,
    root: best.root,
    chord
  };
}

function estimateChord(chroma) {
  const qualities = [
    { name: "major", intervals: [0, 4, 7] },
    { name: "minor", intervals: [0, 3, 7] },
    { name: "diminished", intervals: [0, 3, 6] }
  ];
  let best = { score: -Infinity, root: 0, quality: "major" };
  for (let root = 0; root < 12; root++) {
    for (const quality of qualities) {
      let score = 0;
      for (let i = 0; i < 12; i++) {
        const isChordTone = quality.intervals.includes((i - root + 12) % 12);
        score += chroma[i] * (isChordTone ? 1 : -0.25);
      }
      if (score > best.score) best = { score, root, quality: quality.name };
    }
  }
  return { root: best.root, quality: best.quality };
}

function fft(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = -2 * Math.PI / length;
    const stepReal = Math.cos(angle);
    const stepImag = Math.sin(angle);
    for (let start = 0; start < n; start += length) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      for (let offset = 0; offset < length / 2; offset++) {
        const even = start + offset;
        const odd = even + length / 2;
        const oddReal = real[odd] * twiddleReal - imag[odd] * twiddleImag;
        const oddImag = real[odd] * twiddleImag + imag[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imag[odd] = imag[even] - oddImag;
        real[even] += oddReal;
        imag[even] += oddImag;
        [twiddleReal, twiddleImag] = [twiddleReal * stepReal - twiddleImag * stepImag, twiddleReal * stepImag + twiddleImag * stepReal];
      }
    }
  }
}

registerProcessor("live-key-shift", LiveKeyShift);
