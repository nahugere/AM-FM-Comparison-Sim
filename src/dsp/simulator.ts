import { transmitThroughAwgnChannel } from './channel';
import { demodulateAM, demodulateFM } from './demodulator';
import { computeSpectrum } from './fft';
import {
  alignAndMeasureRecovery,
  buildPerformanceMetrics,
  computeAmValidation,
  computeFmValidation,
} from './metrics';
import { modulateAM, modulateFM } from './modulator';
import { checkNyquistCriterion, generateMessageSignal } from './signalGenerator';
import { SimulationOutput, SimulationParams, SingleSystemResult, WindowType } from './types';

export function getEffectiveRxBandwidth(
  method: 'AM' | 'FM',
  params: SimulationParams,
  highestMsgFreqHz: number
): number {
  if (!params.autoReceiverBw) {
    return params.rxBandwidthHz;
  }
  if (method === 'AM') {
    // AM theoretical BW is 2*f_m; 3.0*f_m keeps +/- f_m sidebands in the flat Butterworth passband
    return Math.max(2000, Math.round(3.0 * highestMsgFreqHz));
  }
  // FM Carson's rule BW is 2*(delta_f + f_m); 1.3x guard preserves Bessel sidebands within the passband
  return Math.max(4000, Math.round(1.3 * 2 * (params.fmDeviationHz + highestMsgFreqHz)));
}

export function runSimulation(
  params: SimulationParams,
  windowType: WindowType = 'RECTANGULAR'
): SimulationOutput {
  const nyquist = checkNyquistCriterion(params);
  const { timeSec, message, highestFreqHz } = generateMessageSignal(
    params.fsHz,
    params.durationMs,
    params.tones
  );

  const effectiveMu = params.enforceAmLimit
    ? Math.min(1.0, params.amModIndex)
    : params.amModIndex;

  // 1. Modulate both AM and FM from the exact same normalized message m(t)
  const amMod = modulateAM(
    message,
    params.fsHz,
    params.fcHz,
    params.carrierAmplitude,
    effectiveMu
  );
  const fmMod = modulateFM(
    message,
    params.fsHz,
    params.fcHz,
    params.carrierAmplitude,
    params.fmDeviationHz,
    highestFreqHz
  );

  // 2. Transmit both through the same AWGN channel assumptions (same attenuation, same noise seed/power)
  const amChannel = transmitThroughAwgnChannel(
    amMod.signal,
    params.attenuationDb,
    params.noiseLevelDb,
    params.noiseFree,
    params.noiseSeed
  );
  const fmChannel = transmitThroughAwgnChannel(
    fmMod.signal,
    params.attenuationDb,
    params.noiseLevelDb,
    params.noiseFree,
    params.noiseSeed
  );

  const amRxBw = getEffectiveRxBandwidth('AM', params, highestFreqHz);
  const fmRxBw = getEffectiveRxBandwidth('FM', params, highestFreqHz);

  // Estimate deterministic clean-channel filter group delay for robust alignment under severe noise
  const amCleanDemod = demodulateAM(
    amMod.signal,
    amMod.signal,
    new Float64Array(message.length),
    params.fsHz,
    params.fcHz,
    effectiveMu,
    amRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    0
  );
  const amCleanAlign = alignAndMeasureRecovery(message, amCleanDemod.recoveredRaw, params.fsHz, false);

  const fmCleanDemod = demodulateFM(
    fmMod.signal,
    fmMod.signal,
    new Float64Array(message.length),
    params.fsHz,
    params.fcHz,
    params.fmDeviationHz,
    fmRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    0
  );
  const fmCleanAlign = alignAndMeasureRecovery(message, fmCleanDemod.recoveredRaw, params.fsHz, false);

  // 3. Demodulate noisy received signals
  const amDemod = demodulateAM(
    amChannel.received,
    amChannel.attenuatedSignal,
    amChannel.noise,
    params.fsHz,
    params.fcHz,
    effectiveMu,
    amRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    params.rxGainDb
  );
  const fmDemod = demodulateFM(
    fmChannel.received,
    fmChannel.attenuatedSignal,
    fmChannel.noise,
    params.fsHz,
    params.fcHz,
    params.fmDeviationHz,
    fmRxBw,
    params.lpfCutoffHz,
    params.filterOrder,
    params.rxGainDb
  );

  // 4. Align and compute metrics
  const amAlign = alignAndMeasureRecovery(
    message,
    amDemod.recoveredRaw,
    params.fsHz,
    params.normalizeRecovered,
    amCleanAlign.lagSamples
  );
  const fmAlign = alignAndMeasureRecovery(
    message,
    fmDemod.recoveredRaw,
    params.fsHz,
    params.normalizeRecovered,
    fmCleanAlign.lagSamples
  );

  // 5. Compute FFT spectra
  const messageSpectrumAmp = computeSpectrum(message, params.fsHz, windowType);
  const amTxSpectrum = computeSpectrum(amMod.signal, params.fsHz, windowType);
  const amRxSpectrum = computeSpectrum(amChannel.received, params.fsHz, windowType);
  const amRecSpectrum = computeSpectrum(amAlign.recoveredAligned, params.fsHz, windowType);

  const fmTxSpectrum = computeSpectrum(fmMod.signal, params.fsHz, windowType);
  const fmRxSpectrum = computeSpectrum(fmChannel.received, params.fsHz, windowType);
  const fmRecSpectrum = computeSpectrum(fmAlign.recoveredAligned, params.fsHz, windowType);

  const amMetrics = buildPerformanceMetrics(
    'AM',
    amRxBw,
    amChannel.signalPower,
    amChannel.noisePower,
    amDemod.inBandSignalPower,
    amDemod.inBandNoisePower,
    amAlign,
    2 * highestFreqHz,
    amTxSpectrum
  );

  const fmMetrics = buildPerformanceMetrics(
    'FM',
    fmRxBw,
    fmChannel.signalPower,
    fmChannel.noisePower,
    fmDemod.inBandSignalPower,
    fmDemod.inBandNoisePower,
    fmAlign,
    2 * (params.fmDeviationHz + highestFreqHz),
    fmTxSpectrum
  );

  const am: SingleSystemResult = {
    method: 'AM',
    transmitted: amMod.signal,
    channelNoise: amChannel.noise,
    receivedRaw: amChannel.received,
    receivedFiltered: amDemod.receivedFiltered,
    recoveredRaw: amDemod.recoveredRaw,
    recoveredAligned: amAlign.recoveredAligned,
    demodIntermediate: amDemod.demodIntermediate,
    metrics: amMetrics,
    txSpectrumAmp: amTxSpectrum,
    rxSpectrumAmp: amRxSpectrum,
    recoveredSpectrumAmp: amRecSpectrum,
  };

  const fm: SingleSystemResult = {
    method: 'FM',
    transmitted: fmMod.signal,
    channelNoise: fmChannel.noise,
    receivedRaw: fmChannel.received,
    receivedFiltered: fmDemod.receivedFiltered,
    recoveredRaw: fmDemod.recoveredRaw,
    recoveredAligned: fmAlign.recoveredAligned,
    demodIntermediate: fmDemod.demodIntermediate,
    metrics: fmMetrics,
    txSpectrumAmp: fmTxSpectrum,
    rxSpectrumAmp: fmRxSpectrum,
    recoveredSpectrumAmp: fmRecSpectrum,
  };

  const amValidation = computeAmValidation(
    effectiveMu,
    amMod.envelope,
    highestFreqHz,
    amTxSpectrum
  );
  const fmValidation = computeFmValidation(
    params.fmDeviationHz,
    highestFreqHz,
    fmTxSpectrum
  );

  return {
    timeSec,
    message,
    messageSpectrumAmp,
    nyquist,
    am,
    fm,
    amValidation,
    fmValidation,
  };
}
