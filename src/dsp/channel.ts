/**
 * Deterministic PRNG (Mulberry32) so each simulation run / seed produces repeatable
 * Gaussian noise samples across AM and FM comparisons.
 */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates zero-mean unit-variance Gaussian noise using the Box-Muller transform.
 */
export function generateGaussianNoise(length: number, stdDev: number, seed: number): Float64Array {
  const noise = new Float64Array(length);
  if (stdDev <= 0) return noise;

  const rand = createRng(seed);
  for (let i = 0; i < length; i += 2) {
    let u1 = rand();
    while (u1 <= 1e-12) u1 = rand();
    const u2 = rand();

    const mag = stdDev * Math.sqrt(-2.0 * Math.log(u1));
    const angle = 2.0 * Math.PI * u2;
    noise[i] = mag * Math.cos(angle);
    if (i + 1 < length) {
      noise[i + 1] = mag * Math.sin(angle);
    }
  }
  return noise;
}

export interface ChannelOutput {
  attenuatedSignal: Float64Array;
  noise: Float64Array;
  received: Float64Array;
  signalPower: number;
  noisePower: number;
}

export function computeSignalPower(signal: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < signal.length; i++) {
    sum += signal[i] * signal[i];
  }
  return sum / Math.max(1, signal.length);
}

/**
 * Simulates an AWGN radio propagation channel with path attenuation and additive noise.
 * Noise power is defined relative to a 0.5 W reference carrier power (A_c = 1 => P_c = 0.5),
 * ensuring AM and FM experience identical physical channel attenuation and noise floor N_0.
 */
export function transmitThroughAwgnChannel(
  transmitted: Float64Array,
  attenuationDb: number,
  noiseLevelDb: number,
  noiseFree: boolean,
  seed: number
): ChannelOutput {
  const n = transmitted.length;
  const voltageGain = Math.pow(10, -attenuationDb / 20);
  const attenuatedSignal = new Float64Array(n);

  let sigSumSq = 0;
  for (let i = 0; i < n; i++) {
    const s = transmitted[i] * voltageGain;
    attenuatedSignal[i] = s;
    sigSumSq += s * s;
  }
  const signalPower = sigSumSq / Math.max(1, n);

  // Reference noise variance: 0 dB noise level corresponds to 0.5 W total noise power across [0, fs/2]
  const refPower = 0.5;
  const targetNoiseVariance = noiseFree ? 0 : refPower * Math.pow(10, noiseLevelDb / 10);
  const noiseStd = Math.sqrt(targetNoiseVariance);
  const noise = generateGaussianNoise(n, noiseStd, seed);

  const received = new Float64Array(n);
  let noiseSumSq = 0;
  for (let i = 0; i < n; i++) {
    received[i] = attenuatedSignal[i] + noise[i];
    noiseSumSq += noise[i] * noise[i];
  }
  const noisePower = noiseSumSq / Math.max(1, n);

  return {
    attenuatedSignal,
    noise,
    received,
    signalPower,
    noisePower,
  };
}
