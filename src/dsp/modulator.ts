export interface AmModulationResult {
  signal: Float64Array;
  envelope: Float64Array;
  carrier: Float64Array;
}

export interface FmModulationResult {
  signal: Float64Array;
  instantaneousFreqHz: Float64Array;
  accumulatedPhaseRad: Float64Array;
  beta: number;
}

/**
 * Conventional Double-Sideband Full-Carrier AM:
 * s_AM(t) = A_c [1 + mu * m(t)] cos(2 * pi * f_c * t)
 */
export function modulateAM(
  message: Float64Array,
  fsHz: number,
  fcHz: number,
  carrierAmplitude: number,
  mu: number
): AmModulationResult {
  const n = message.length;
  const signal = new Float64Array(n);
  const envelope = new Float64Array(n);
  const carrier = new Float64Array(n);
  const omegaC = 2 * Math.PI * fcHz;

  for (let i = 0; i < n; i++) {
    const t = i / fsHz;
    const c = Math.cos(omegaC * t);
    const env = carrierAmplitude * (1 + mu * message[i]);
    carrier[i] = carrierAmplitude * c;
    envelope[i] = env;
    signal[i] = env * c;
  }

  return { signal, envelope, carrier };
}

/**
 * Frequency Modulation:
 * s_FM(t) = A_c cos(2 * pi * f_c * t + 2 * pi * k_f * integral(m(tau) dtau))
 * Since max(|m(t)|) = 1, frequency sensitivity k_f equals peak deviation delta_f (Hz).
 */
export function modulateFM(
  message: Float64Array,
  fsHz: number,
  fcHz: number,
  carrierAmplitude: number,
  fmDeviationHz: number,
  highestMessageFreqHz: number
): FmModulationResult {
  const n = message.length;
  const signal = new Float64Array(n);
  const instantaneousFreqHz = new Float64Array(n);
  const accumulatedPhaseRad = new Float64Array(n);

  const dt = 1 / fsHz;
  const omegaC = 2 * Math.PI * fcHz;
  const twoPiKf = 2 * Math.PI * fmDeviationHz;

  let integral = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    if (i > 0) {
      // Trapezoidal numerical integration of m(t)
      integral += 0.5 * (message[i] + message[i - 1]) * dt;
    }
    const msgPhase = twoPiKf * integral;
    accumulatedPhaseRad[i] = msgPhase;
    instantaneousFreqHz[i] = fcHz + fmDeviationHz * message[i];
    signal[i] = carrierAmplitude * Math.cos(omegaC * t + msgPhase);
  }

  const beta = highestMessageFreqHz > 0 ? fmDeviationHz / highestMessageFreqHz : 0;

  return {
    signal,
    instantaneousFreqHz,
    accumulatedPhaseRad,
    beta,
  };
}
