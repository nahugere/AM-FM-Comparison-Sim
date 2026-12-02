import { computeSignalPower, generateGaussianNoise } from './channel';
import { demodulateAM, demodulateFM } from './demodulator';
import { alignAndMeasureRecovery } from './metrics';
import { modulateAM, modulateFM } from './modulator';
import { generateMessageSignal } from './signalGenerator';
import { getEffectiveRxBandwidth } from './simulator';
import { SimulationParams, ThresholdSweepPoint, ThresholdSweepResult } from './types';

/**
 * Sweeps channel Input SNR across [startSnrDb, endSnrDb] and measures FM (and AM reference)
 * Output SNR & NRMSE from actual modulation, AWGN injection, and demodulation.
 * Detects the FM threshold region algorithmically from the simulated curve without hardcoding.
 */
export function runFmThresholdSweep(
  params: SimulationParams,
  startSnrDb = -5,
  endSnrDb = 30,
  stepDb = 1.5
): ThresholdSweepResult {
  const { message, highestFreqHz } = generateMessageSignal(
    params.fsHz,
    params.durationMs,
    params.tones
  );
  const n = message.length;

  const effectiveMu = params.enforceAmLimit
    ? Math.min(1.0, params.amModIndex)
    : params.amModIndex;

  const fmMod = modulateFM(
    message,
    params.fsHz,
    params.fcHz,
    params.carrierAmplitude,
    params.fmDeviationHz,
    highestFreqHz
  );
  const amMod = modulateAM(
    message,
    params.fsHz,
    params.fcHz,
    params.carrierAmplitude,
    effectiveMu
  );

  const fmPower = computeSignalPower(fmMod.signal);
  const amPower = computeSignalPower(amMod.signal);

  const fmRxBw = getEffectiveRxBandwidth('FM', params, highestFreqHz);
  const amRxBw = getEffectiveRxBandwidth('AM', params, highestFreqHz);

  // Clean-channel lag baselines
  const zeroNoise = new Float64Array(n);
  const fmClean = demodulateFM(
    fmMod.signal,
    fmMod.signal,
    zeroNoise,
    params.fsHz,
    params.fcHz,
    params.fmDeviationHz,
    fmRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    0
  );
  const fmLag = alignAndMeasureRecovery(message, fmClean.recoveredRaw, params.fsHz, false).lagSamples;

  const amClean = demodulateAM(
    amMod.signal,
    amMod.signal,
    zeroNoise,
    params.fsHz,
    params.fcHz,
    effectiveMu,
    amRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    0
  );
  const amLag = alignAndMeasureRecovery(message, amClean.recoveredRaw, params.fsHz, false).lagSamples;

  // Base unit-variance Gaussian noise vector reused across SNR points (or distinct seed per point)
  const points: ThresholdSweepPoint[] = [];

  for (let snrDb = startSnrDb; snrDb <= endSnrDb + 1e-6; snrDb += stepDb) {
    const targetNoiseVarFm = fmPower / Math.pow(10, snrDb / 10);
    const targetNoiseVarAm = amPower / Math.pow(10, snrDb / 10);

    const stepSeed = params.noiseSeed + Math.round((snrDb + 50) * 13);
    const fmNoise = generateGaussianNoise(n, Math.sqrt(targetNoiseVarFm), stepSeed);
    const amNoise = generateGaussianNoise(n, Math.sqrt(targetNoiseVarAm), stepSeed);

    const fmRx = new Float64Array(n);
    const amRx = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      fmRx[i] = fmMod.signal[i] + fmNoise[i];
      amRx[i] = amMod.signal[i] + amNoise[i];
    }

    const fmDemod = demodulateFM(
      fmRx,
      fmMod.signal,
      fmNoise,
      params.fsHz,
      params.fcHz,
      params.fmDeviationHz,
      fmRxBw,
      params.lpfCutoffHz,
      params.filterOrder,
      params.rxGainDb
    );
    const fmMetrics = alignAndMeasureRecovery(
      message,
      fmDemod.recoveredRaw,
      params.fsHz,
      false,
      fmLag
    );

    const amDemod = demodulateAM(
      amRx,
      amMod.signal,
      amNoise,
      params.fsHz,
      params.fcHz,
      effectiveMu,
      amRxBw,
      params.lpfCutoffHz,
      params.filterOrder,
      params.rxGainDb
    );
    const amMetrics = alignAndMeasureRecovery(
      message,
      amDemod.recoveredRaw,
      params.fsHz,
      false,
      amLag
    );

    const fmInBandSnrDb =
      fmDemod.inBandNoisePower > 1e-18
        ? 10 * Math.log10(fmDemod.inBandSignalPower / fmDemod.inBandNoisePower)
        : 99.9;

    points.push({
      channelInputSnrDb: Number(snrDb.toFixed(2)),
      fmInBandSnrDb: Number(fmInBandSnrDb.toFixed(2)),
      fmOutputSnrDb: Number(fmMetrics.outputSnrDb.toFixed(2)),
      fmNrmsePercent: Number(fmMetrics.nrmsePercent.toFixed(2)),
      amOutputSnrDb: Number(amMetrics.outputSnrDb.toFixed(2)),
      amNrmsePercent: Number(amMetrics.nrmsePercent.toFixed(2)),
    });
  }

  // Algorithmically detect FM threshold knee from upper linear region
  let estimatedThresholdInputSnrDb: number | null = null;
  let estimatedThresholdInBandSnrDb: number | null = null;
  let asymptoteSlope = 1.0;

  if (points.length >= 6) {
    // Fit linear asymptote over the upper 35% of SNR points (above threshold, before any filter ceiling)
    // Filter out saturated ceiling if any (e.g. > 50 dB) by taking points in the middle-upper linear zone [14..26 dB] if available
    const upperPoints = points.filter(
      (p) => p.channelInputSnrDb >= Math.max(12, endSnrDb - 14) && p.channelInputSnrDb <= endSnrDb - 2
    );
    const fitSet = upperPoints.length >= 3 ? upperPoints : points.slice(Math.floor(points.length * 0.6));

    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    for (const p of fitSet) {
      sumX += p.channelInputSnrDb;
      sumY += p.fmOutputSnrDb;
      sumXX += p.channelInputSnrDb * p.channelInputSnrDb;
      sumXY += p.channelInputSnrDb * p.fmOutputSnrDb;
    }
    const mCount = fitSet.length;
    const denom = mCount * sumXX - sumX * sumX;
    const slope = Math.abs(denom) > 1e-9 ? (mCount * sumXY - sumX * sumY) / denom : 1.0;
    const intercept = (sumY - slope * sumX) / mCount;
    asymptoteSlope = slope;

    // Walk downwards from high SNR to low SNR; threshold occurs where simulated FM Output SNR
    // falls more than 3.0 dB below the linear asymptote
    for (let idx = points.length - 1; idx >= 0; idx--) {
      const p = points[idx];
      const expectedLinear = slope * p.channelInputSnrDb + intercept;
      if (expectedLinear - p.fmOutputSnrDb > 3.0 && p.channelInputSnrDb < fitSet[0].channelInputSnrDb + 2) {
        estimatedThresholdInputSnrDb = p.channelInputSnrDb;
        estimatedThresholdInBandSnrDb = p.fmInBandSnrDb;
        break;
      }
    }
  }

  return {
    points,
    estimatedThresholdInputSnrDb,
    estimatedThresholdInBandSnrDb,
    asymptoteSlope,
    beta: fmMod.beta,
    rxBandwidthHz: fmRxBw,
  };
}
