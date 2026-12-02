import { DEFAULT_TONES, NyquistCheck, SimulationParams, ToneComponent } from './types';

export interface GeneratedMessage {
  timeSec: Float64Array;
  message: Float64Array;
  peakRawAmplitude: number;
  rmsAmplitude: number;
  highestFreqHz: number;
}

/**
 * Generates a composite message signal normalized to max(|m(t)|) = 1.0.
 */
export function generateMessageSignal(
  fsHz: number,
  durationMs: number,
  tones: ToneComponent[]
): GeneratedMessage {
  const numSamples = Math.max(64, Math.round((fsHz * durationMs) / 1000));
  const timeSec = new Float64Array(numSamples);
  const message = new Float64Array(numSamples);

  const activeTones = tones.length > 0 ? tones : DEFAULT_TONES;
  let highestFreqHz = 0;

  for (const tone of activeTones) {
    if (tone.frequencyHz > highestFreqHz) {
      highestFreqHz = tone.frequencyHz;
    }
  }

  let peakAbs = 0;
  for (let n = 0; n < numSamples; n++) {
    const t = n / fsHz;
    timeSec[n] = t;
    let val = 0;
    for (let k = 0; k < activeTones.length; k++) {
      const tone = activeTones[k];
      val += tone.amplitude * Math.sin(2 * Math.PI * tone.frequencyHz * t + tone.phaseRad);
    }
    message[n] = val;
    const absVal = Math.abs(val);
    if (absVal > peakAbs) peakAbs = absVal;
  }

  const normFactor = peakAbs > 1e-12 ? 1.0 / peakAbs : 1.0;
  let sumSq = 0;
  for (let n = 0; n < numSamples; n++) {
    message[n] *= normFactor;
    sumSq += message[n] * message[n];
  }

  return {
    timeSec,
    message,
    peakRawAmplitude: peakAbs,
    rmsAmplitude: Math.sqrt(sumSq / numSamples),
    highestFreqHz,
  };
}

/**
 * Generates a fresh composite 3-tone message signal inside the 3-5 kHz band.
 * Keeps components inside [3000, 5000] Hz so highest frequency f_m <= 5 kHz.
 */
export function createRandomMessageTones(seed?: number): ToneComponent[] {
  let state = (seed ?? Date.now()) >>> 0;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  // Pick 3 distinct frequencies in 3.0 - 5.0 kHz (in 100 Hz steps, keeping 5 kHz or near 5 kHz as upper component)
  const candidates = [3000, 3200, 3400, 3500, 3800, 4000, 4200, 4400, 4600, 4800, 5000];
  const f1 = candidates[Math.floor(rand() * 4)]; // 3.0 - 3.5 kHz
  const f2 = candidates[4 + Math.floor(rand() * 4)]; // 3.8 - 4.4 kHz
  const f3 = candidates[8 + Math.floor(rand() * 3)]; // 4.6 - 5.0 kHz

  return [
    {
      frequencyHz: f1,
      amplitude: Number((0.35 + rand() * 0.45).toFixed(2)),
      phaseRad: Number((rand() * 2 * Math.PI).toFixed(3)),
    },
    {
      frequencyHz: f2,
      amplitude: Number((0.3 + rand() * 0.45).toFixed(2)),
      phaseRad: Number((rand() * 2 * Math.PI).toFixed(3)),
    },
    {
      frequencyHz: f3,
      amplitude: Number((0.35 + rand() * 0.45).toFixed(2)),
      phaseRad: Number((rand() * 2 * Math.PI).toFixed(3)),
    },
  ];
}

/**
 * Validates sampling frequency against Nyquist criterion for message, AM, and FM signals.
 */
export function checkNyquistCriterion(params: SimulationParams): NyquistCheck {
  const nyquistHz = params.fsHz / 2;
  const maxMessageFreqHz = params.tones.reduce(
    (max, t) => Math.max(max, t.frequencyHz),
    0
  );
  const maxAmFreqHz = params.fcHz + maxMessageFreqHz;
  const maxFmCarsonFreqHz = params.fcHz + params.fmDeviationHz + maxMessageFreqHz;

  const warnings: string[] = [];
  const errors: string[] = [];

  if (params.fsHz <= 0 || params.durationMs <= 0) {
    errors.push('Sampling frequency and duration must be strictly positive.');
  }
  if (maxMessageFreqHz >= nyquistHz) {
    errors.push(
      `Message component (${(maxMessageFreqHz / 1000).toFixed(1)} kHz) violates Nyquist limit (${(nyquistHz / 1000).toFixed(1)} kHz).`
    );
  }
  if (params.fcHz <= maxMessageFreqHz) {
    errors.push(
      `Carrier frequency (${(params.fcHz / 1000).toFixed(1)} kHz) must exceed highest message frequency (${(maxMessageFreqHz / 1000).toFixed(1)} kHz).`
    );
  }
  if (maxAmFreqHz >= nyquistHz) {
    errors.push(
      `AM upper sideband (${(maxAmFreqHz / 1000).toFixed(1)} kHz) meets or exceeds Nyquist frequency (${(nyquistHz / 1000).toFixed(1)} kHz).`
    );
  }
  if (maxFmCarsonFreqHz >= nyquistHz) {
    errors.push(
      `FM Carson upper edge (${(maxFmCarsonFreqHz / 1000).toFixed(1)} kHz) meets or exceeds Nyquist frequency (${(nyquistHz / 1000).toFixed(1)} kHz). Increase fs or reduce fc / deviation.`
    );
  } else if (maxFmCarsonFreqHz > 0.85 * nyquistHz) {
    warnings.push(
      `FM Carson upper edge (${(maxFmCarsonFreqHz / 1000).toFixed(1)} kHz) is near Nyquist (${(nyquistHz / 1000).toFixed(1)} kHz); higher-order Bessel sidebands may experience slight aliasing.`
    );
  }

  if (params.lpfCutoffHz < maxMessageFreqHz) {
    warnings.push(
      `Post-detection LPF cutoff (${(params.lpfCutoffHz / 1000).toFixed(1)} kHz) is below highest message tone (${(maxMessageFreqHz / 1000).toFixed(1)} kHz), attenuating message highs.`
    );
  }

  return {
    valid: errors.length === 0,
    nyquistHz,
    maxMessageFreqHz,
    maxAmFreqHz,
    maxFmCarsonFreqHz,
    warnings,
    errors,
  };
}
