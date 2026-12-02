import { estimateOccupiedBandwidth } from './fft';
import { AmValidation, FmValidation, PerformanceMetrics, SpectrumData } from './types';

export interface AlignmentAndErrorResult {
  recoveredAligned: Float64Array;
  lagSamples: number;
  lagMs: number;
  mse: number;
  rmse: number;
  nrmsePercent: number;
  outputSnrDb: number;
}

/**
 * Aligns recovered signal to the original message using cross-correlation over causal lags
 * (compensating for causal Butterworth BPF + LPF group delay) and computes MSE, RMSE, NRMSE, and Output SNR.
 */
export function alignAndMeasureRecovery(
  original: Float64Array,
  recovered: Float64Array,
  fsHz: number,
  normalizeForDisplay: boolean,
  fallbackLagSamples?: number
): AlignmentAndErrorResult {
  const n = original.length;
  const maxLag = Math.min(Math.floor(n * 0.1), Math.max(8, Math.round(0.0005 * fsHz))); // Causal filter group delay < 0.5 ms
  const edgeSkip = Math.min(Math.floor(n * 0.08), Math.round(0.003 * fsHz)); // Skip 3 ms startup transient
  const evalEnd = Math.max(edgeSkip + 16, n - maxLag - Math.round(0.001 * fsHz));

  let bestLag = fallbackLagSamples ?? 0;
  let bestCorr = -Infinity;

  let origEnergy = 0;
  for (let i = edgeSkip; i < evalEnd; i++) {
    origEnergy += original[i] * original[i];
  }

  for (let lag = 0; lag <= maxLag; lag++) {
    let corr = 0;
    let recEnergy = 0;
    for (let i = edgeSkip; i < evalEnd; i++) {
      const r = recovered[i + lag];
      corr += original[i] * r;
      recEnergy += r * r;
    }
    const normDenom = Math.sqrt(origEnergy * recEnergy) + 1e-18;
    const normCorr = corr / normDenom;
    if (normCorr > bestCorr) {
      bestCorr = normCorr;
      bestLag = lag;
    }
  }

  // If signal is buried in noise so normalized cross-correlation is noisy, prefer deterministic filter lag
  if (fallbackLagSamples !== undefined && bestCorr < 0.25) {
    bestLag = fallbackLagSamples;
  }

  // Shift recovered by -bestLag so index i aligns with original[i]
  const recoveredAligned = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const srcIdx = i + bestLag;
    recoveredAligned[i] = srcIdx < n ? recovered[srcIdx] : 0;
  }

  if (normalizeForDisplay) {
    let peak = 0;
    for (let i = edgeSkip; i < evalEnd; i++) {
      const a = Math.abs(recoveredAligned[i]);
      if (a > peak) peak = a;
    }
    if (peak > 1e-9) {
      const factor = 1.0 / peak;
      for (let i = 0; i < n; i++) {
        recoveredAligned[i] *= factor;
      }
    }
  }

  let sumOrigSq = 0;
  let sumErrSq = 0;
  const count = Math.max(1, evalEnd - edgeSkip);

  for (let i = edgeSkip; i < evalEnd; i++) {
    const x = original[i];
    const xHat = recoveredAligned[i];
    const err = x - xHat;
    sumOrigSq += x * x;
    sumErrSq += err * err;
  }

  const pOrig = sumOrigSq / count;
  const mse = sumErrSq / count;
  const rmse = Math.sqrt(mse);
  const rmsOrig = Math.sqrt(pOrig);
  const nrmsePercent = rmsOrig > 1e-12 ? (100 * rmse) / rmsOrig : 0;
  const outputSnrDb =
    mse > 1e-18 ? 10 * Math.log10(Math.max(pOrig, 1e-18) / mse) : 99.9;

  return {
    recoveredAligned,
    lagSamples: bestLag,
    lagMs: (bestLag / fsHz) * 1000,
    mse,
    rmse,
    nrmsePercent,
    outputSnrDb: Math.min(outputSnrDb, 99.9),
  };
}

export function buildPerformanceMetrics(
  method: 'AM' | 'FM',
  rxBandwidthUsedHz: number,
  channelSignalPower: number,
  channelNoisePower: number,
  inBandSignalPower: number,
  inBandNoisePower: number,
  alignment: AlignmentAndErrorResult,
  theoreticalBwHz: number,
  txSpectrum: SpectrumData
): PerformanceMetrics {
  const inputSnrChannelDb =
    channelNoisePower > 1e-18
      ? 10 * Math.log10(Math.max(channelSignalPower, 1e-18) / channelNoisePower)
      : 99.9;
  const inputSnrInBandDb =
    inBandNoisePower > 1e-18
      ? 10 * Math.log10(Math.max(inBandSignalPower, 1e-18) / inBandNoisePower)
      : 99.9;

  const { obw99Hz, obw20dBHz } = estimateOccupiedBandwidth(txSpectrum);

  return {
    method,
    rxBandwidthUsedHz,
    inputSnrChannelDb: Math.min(inputSnrChannelDb, 99.9),
    inputSnrInBandDb: Math.min(inputSnrInBandDb, 99.9),
    outputSnrDb: alignment.outputSnrDb,
    mse: alignment.mse,
    rmse: alignment.rmse,
    nrmsePercent: alignment.nrmsePercent,
    alignmentLagSamples: alignment.lagSamples,
    alignmentLagMs: alignment.lagMs,
    theoreticalBwHz,
    simulatedObw99Hz: obw99Hz,
    simulatedObw20dBHz: obw20dBHz,
  };
}

export function computeAmValidation(
  configuredMu: number,
  transmittedEnvelope: Float64Array,
  highestMsgFreqHz: number,
  txSpectrum: SpectrumData
): AmValidation {
  let maxEnv = -Infinity;
  let minEnv = Infinity;
  for (let i = 0; i < transmittedEnvelope.length; i++) {
    const v = transmittedEnvelope[i];
    if (v > maxEnv) maxEnv = v;
    if (v < minEnv) minEnv = v;
  }
  const denom = maxEnv + minEnv;
  const measuredMuFromEnvelope =
    Math.abs(denom) > 1e-12 ? (maxEnv - minEnv) / denom : configuredMu;
  const muErrorPercent =
    configuredMu > 1e-9
      ? (Math.abs(measuredMuFromEnvelope - configuredMu) / configuredMu) * 100
      : 0;

  const { obw99Hz } = estimateOccupiedBandwidth(txSpectrum);

  return {
    configuredMu,
    isOvermodulated: configuredMu > 1.0,
    envelopeMax: maxEnv,
    envelopeMin: minEnv,
    measuredMuFromEnvelope,
    muErrorPercent,
    theoreticalBwHz: 2 * highestMsgFreqHz,
    simulatedObw99Hz: obw99Hz,
  };
}

export function computeFmValidation(
  fmDeviationHz: number,
  highestMsgFreqHz: number,
  txSpectrum: SpectrumData
): FmValidation {
  const beta = highestMsgFreqHz > 0 ? fmDeviationHz / highestMsgFreqHz : 0;
  const carsonBwHz = 2 * (fmDeviationHz + highestMsgFreqHz);
  const { obw99Hz, obw20dBHz } = estimateOccupiedBandwidth(txSpectrum);
  const bwDiffHz = obw99Hz - carsonBwHz;
  const bwDiffPercent = carsonBwHz > 0 ? (bwDiffHz / carsonBwHz) * 100 : 0;

  return {
    fmDeviationHz,
    highestMessageFreqHz: highestMsgFreqHz,
    modulationIndexBeta: beta,
    carsonBwHz,
    simulatedObw99Hz: obw99Hz,
    simulatedObw20dBHz: obw20dBHz,
    bwDiffHz,
    bwDiffPercent,
  };
}
