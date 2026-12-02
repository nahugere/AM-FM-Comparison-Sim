import { analyticSignal } from './fft';
import { butterworthBandpass, butterworthLowpass, removeDc } from './filters';

export interface DemodulationResult {
  receivedFiltered: Float64Array;
  inBandSignalPower: number;
  inBandNoisePower: number;
  demodIntermediate: Float64Array;
  recoveredRaw: Float64Array;
}

/**
 * Unwraps phase values in radians across +/- pi discontinuities.
 */
export function unwrapPhase(wrapped: Float64Array): Float64Array {
  const n = wrapped.length;
  const unwrapped = new Float64Array(n);
  if (n === 0) return unwrapped;

  unwrapped[0] = wrapped[0];
  let offset = 0;
  for (let i = 1; i < n; i++) {
    let diff = wrapped[i] - wrapped[i - 1];
    while (diff > Math.PI) {
      offset -= 2 * Math.PI;
      diff -= 2 * Math.PI;
    }
    while (diff < -Math.PI) {
      offset += 2 * Math.PI;
      diff += 2 * Math.PI;
    }
    unwrapped[i] = wrapped[i] + offset;
  }
  return unwrapped;
}

/**
 * Receiver front-end: applies receiver gain and RF/IF Butterworth bandpass filter.
 * Also filters signal and noise components separately (linearity of BPF) to measure exact in-band SNR.
 */
function applyReceiverFrontEnd(
  received: Float64Array,
  attenuatedSignal: Float64Array,
  noise: Float64Array,
  fsHz: number,
  fcHz: number,
  rxBandwidthHz: number,
  filterOrder: number,
  rxGainDb: number
) {
  const gainLinear = Math.pow(10, rxGainDb / 20);
  const n = received.length;

  const gainedRx = new Float64Array(n);
  const gainedSig = new Float64Array(n);
  const gainedNoise = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    gainedRx[i] = received[i] * gainLinear;
    gainedSig[i] = attenuatedSignal[i] * gainLinear;
    gainedNoise[i] = noise[i] * gainLinear;
  }

  const receivedFiltered = butterworthBandpass(gainedRx, fcHz, rxBandwidthHz, fsHz, filterOrder);
  const sigFiltered = butterworthBandpass(gainedSig, fcHz, rxBandwidthHz, fsHz, filterOrder);
  const noiseFiltered = butterworthBandpass(gainedNoise, fcHz, rxBandwidthHz, fsHz, filterOrder);

  // Measure steady-state in-band powers (skip initial 2ms filter startup transient)
  const skip = Math.min(Math.floor(n * 0.1), Math.round(0.002 * fsHz));
  let pSig = 0;
  let pNoise = 0;
  const count = Math.max(1, n - skip);
  for (let i = skip; i < n; i++) {
    pSig += sigFiltered[i] * sigFiltered[i];
    pNoise += noiseFiltered[i] * noiseFiltered[i];
  }

  return {
    receivedFiltered,
    inBandSignalPower: pSig / count,
    inBandNoisePower: pNoise / count,
  };
}

/**
 * AM Envelope Detector:
 * 1. Receiver gain + IF bandpass filter
 * 2. Compute analytic envelope |z(t)| = sqrt(r(t)^2 + H{r(t)}^2)
 * 3. Remove DC component (carrier mean)
 * 4. Apply post-detection Butterworth low-pass filter
 * 5. Scale by 1 / (mu * DC_mean) to recover message amplitude
 */
export function demodulateAM(
  received: Float64Array,
  attenuatedSignal: Float64Array,
  noise: Float64Array,
  fsHz: number,
  fcHz: number,
  mu: number,
  rxBandwidthHz: number,
  lpfCutoffHz: number,
  filterOrder: number,
  rxGainDb: number
): DemodulationResult {
  const frontEnd = applyReceiverFrontEnd(
    received,
    attenuatedSignal,
    noise,
    fsHz,
    fcHz,
    rxBandwidthHz,
    filterOrder,
    rxGainDb
  );

  const { re, im } = analyticSignal(frontEnd.receivedFiltered);
  const n = re.length;
  const envelope = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    envelope[i] = Math.hypot(re[i], im[i]);
  }

  // Estimate DC carrier level from steady-state interior to avoid startup dip
  const skip = Math.min(Math.floor(n * 0.1), Math.round(0.002 * fsHz));
  let dcSum = 0;
  for (let i = skip; i < n - skip; i++) {
    dcSum += envelope[i];
  }
  const steadyCount = Math.max(1, n - 2 * skip);
  const steadyMean = dcSum / steadyCount;

  const { ac: envelopeAc } = removeDc(envelope);
  const filteredAc = butterworthLowpass(envelopeAc, lpfCutoffHz, fsHz, filterOrder);

  const scale = mu > 1e-6 && steadyMean > 1e-9 ? 1 / (mu * steadyMean) : 1.0;
  const recoveredRaw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    recoveredRaw[i] = filteredAc[i] * scale;
  }

  return {
    receivedFiltered: frontEnd.receivedFiltered,
    inBandSignalPower: frontEnd.inBandSignalPower,
    inBandNoisePower: frontEnd.inBandNoisePower,
    demodIntermediate: envelope,
    recoveredRaw,
  };
}

/**
 * FM Phase-Differentiation Discriminator:
 * 1. Receiver gain + IF bandpass filter
 * 2. Compute analytic signal z(t) and instantaneous wrapped phase atan2(im, re)
 * 3. Unwrap phase across +/- pi discontinuities
 * 4. Differentiate unwrapped phase to obtain instantaneous angular frequency
 * 5. Remove carrier frequency f_c to isolate frequency deviation f_dev(t)
 * 6. Scale by 1 / delta_f and apply post-detection Butterworth low-pass filter
 */
export function demodulateFM(
  received: Float64Array,
  attenuatedSignal: Float64Array,
  noise: Float64Array,
  fsHz: number,
  fcHz: number,
  fmDeviationHz: number,
  rxBandwidthHz: number,
  lpfCutoffHz: number,
  filterOrder: number,
  rxGainDb: number
): DemodulationResult {
  const frontEnd = applyReceiverFrontEnd(
    received,
    attenuatedSignal,
    noise,
    fsHz,
    fcHz,
    rxBandwidthHz,
    filterOrder,
    rxGainDb
  );

  const { re, im } = analyticSignal(frontEnd.receivedFiltered);
  const n = re.length;
  const wrappedPhase = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    wrappedPhase[i] = Math.atan2(im[i], re[i]);
  }

  const unwrappedPhase = unwrapPhase(wrappedPhase);
  const instFreqDevHz = new Float64Array(n);
  const twoPi = 2 * Math.PI;

  // Central numerical differentiation in interior; one-sided at boundaries
  for (let i = 0; i < n; i++) {
    let dPhiDt = 0;
    if (i === 0 && n > 1) {
      dPhiDt = (unwrappedPhase[1] - unwrappedPhase[0]) * fsHz;
    } else if (i === n - 1 && n > 1) {
      dPhiDt = (unwrappedPhase[n - 1] - unwrappedPhase[n - 2]) * fsHz;
    } else if (n > 2) {
      dPhiDt = (unwrappedPhase[i + 1] - unwrappedPhase[i - 1]) * (0.5 * fsHz);
    }
    instFreqDevHz[i] = dPhiDt / twoPi - fcHz;
  }

  const scaled = new Float64Array(n);
  const invKf = fmDeviationHz > 1e-6 ? 1 / fmDeviationHz : 1.0;
  for (let i = 0; i < n; i++) {
    scaled[i] = instFreqDevHz[i] * invKf;
  }

  // Remove any tiny residual DC offset before/after LPF
  const filtered = butterworthLowpass(scaled, lpfCutoffHz, fsHz, filterOrder);
  const { ac: recoveredRaw } = removeDc(filtered);

  return {
    receivedFiltered: frontEnd.receivedFiltered,
    inBandSignalPower: frontEnd.inBandSignalPower,
    inBandNoisePower: frontEnd.inBandNoisePower,
    demodIntermediate: instFreqDevHz,
    recoveredRaw,
  };
}
