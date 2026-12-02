export type ModulationMode = 'AM' | 'FM' | 'COMPARE';
export type ScenarioId = 'CLEAN' | 'MODERATE' | 'WEAK' | 'CUSTOM';
export type SpectrumScale = 'AMPLITUDE' | 'POWER_DB';
export type WindowType = 'RECTANGULAR' | 'HANN';

export interface ToneComponent {
  frequencyHz: number;
  amplitude: number;
  phaseRad: number;
}

export interface SimulationParams {
  mode: ModulationMode;
  scenario: ScenarioId;
  // Signal parameters
  fsHz: number; // Sampling frequency (default 100,000 Hz)
  durationMs: number; // Message duration (default 50 ms)
  fcHz: number; // Carrier frequency (default 20,000 Hz)
  carrierAmplitude: number; // A_c (default 1.0)
  tones: ToneComponent[];
  // Modulation parameters
  amModIndex: number; // mu (default 0.7, valid 0.1 - 1.0)
  enforceAmLimit: boolean; // Prevent overmodulation > 1.0 when enabled
  fmDeviationHz: number; // delta_f (default 5,000 Hz)
  // Channel parameters
  noiseFree: boolean;
  noiseLevelDb: number; // Noise power in dB relative to 0.5 W reference
  attenuationDb: number; // Channel path loss in dB
  noiseSeed: number;
  // Receiver parameters
  autoReceiverBw: boolean; // Auto-match BPF bandwidth to modulation (2*fm for AM, Carson for FM)
  rxBandwidthHz: number; // Manual receiver BPF bandwidth when autoReceiverBw is false
  lpfCutoffHz: number; // Post-detection LPF cutoff frequency (default 6,000 Hz)
  filterOrder: number; // Butterworth filter order (1 - 8, default 4)
  rxGainDb: number; // Receiver front-end gain in dB (default 0 dB)
  normalizeRecovered: boolean; // Optional peak/RMS normalization for display
}

export interface NyquistCheck {
  valid: boolean;
  nyquistHz: number;
  maxMessageFreqHz: number;
  maxAmFreqHz: number;
  maxFmCarsonFreqHz: number;
  warnings: string[];
  errors: string[];
}

export interface SpectrumData {
  freqsHz: Float64Array;
  amplitude: Float64Array;
  powerDb: Float64Array;
  totalPower: number;
  peakFreqHz: number;
  peakAmp: number;
}

export interface PerformanceMetrics {
  method: 'AM' | 'FM';
  rxBandwidthUsedHz: number;
  inputSnrChannelDb: number; // Signal power vs full-band channel noise at receiver input
  inputSnrInBandDb: number; // Signal power vs in-band noise after receiver BPF
  outputSnrDb: number; // Aligned original message vs recovered error
  mse: number;
  rmse: number;
  nrmsePercent: number;
  alignmentLagSamples: number;
  alignmentLagMs: number;
  theoreticalBwHz: number;
  simulatedObw99Hz: number;
  simulatedObw20dBHz: number;
}

export interface AmValidation {
  configuredMu: number;
  isOvermodulated: boolean;
  envelopeMax: number;
  envelopeMin: number;
  measuredMuFromEnvelope: number;
  muErrorPercent: number;
  theoreticalBwHz: number;
  simulatedObw99Hz: number;
}

export interface FmValidation {
  fmDeviationHz: number;
  highestMessageFreqHz: number;
  modulationIndexBeta: number;
  carsonBwHz: number;
  simulatedObw99Hz: number;
  simulatedObw20dBHz: number;
  bwDiffHz: number;
  bwDiffPercent: number;
}

export interface SingleSystemResult {
  method: 'AM' | 'FM';
  transmitted: Float64Array;
  channelNoise: Float64Array;
  receivedRaw: Float64Array;
  receivedFiltered: Float64Array;
  recoveredRaw: Float64Array;
  recoveredAligned: Float64Array;
  demodIntermediate: Float64Array; // Envelope for AM, instantaneous freq deviation for FM
  metrics: PerformanceMetrics;
  txSpectrumAmp: SpectrumData;
  rxSpectrumAmp: SpectrumData;
  recoveredSpectrumAmp: SpectrumData;
}

export interface SimulationOutput {
  timeSec: Float64Array;
  message: Float64Array;
  messageSpectrumAmp: SpectrumData;
  nyquist: NyquistCheck;
  am: SingleSystemResult;
  fm: SingleSystemResult;
  amValidation: AmValidation;
  fmValidation: FmValidation;
}

export interface ThresholdSweepPoint {
  channelInputSnrDb: number;
  fmInBandSnrDb: number;
  fmOutputSnrDb: number;
  fmNrmsePercent: number;
  amOutputSnrDb: number;
  amNrmsePercent: number;
}

export interface ThresholdSweepResult {
  points: ThresholdSweepPoint[];
  estimatedThresholdInputSnrDb: number | null;
  estimatedThresholdInBandSnrDb: number | null;
  asymptoteSlope: number;
  beta: number;
  rxBandwidthHz: number;
}

export const DEFAULT_TONES: ToneComponent[] = [
  { frequencyHz: 3000, amplitude: 0.5, phaseRad: 0 },
  { frequencyHz: 4000, amplitude: 0.35, phaseRad: 0.65 },
  { frequencyHz: 5000, amplitude: 0.4, phaseRad: 1.57079632679 },
];

export const DEFAULT_RECEIVER_SETTINGS = {
  autoReceiverBw: true,
  rxBandwidthHz: 26000,
  lpfCutoffHz: 8000,
  filterOrder: 6,
  rxGainDb: 0,
  normalizeRecovered: false,
};

export const SCENARIO_PRESETS: Record<
  Exclude<ScenarioId, 'CUSTOM'>,
  {
    label: string;
    shortDesc: string;
    attenuationDb: number;
    noiseLevelDb: number;
    noiseFree: boolean;
  }
> = {
  CLEAN: {
    label: 'Clean Channel',
    shortDesc: 'High signal strength, minimal AWGN (-35 dB noise, 0 dB loss)',
    attenuationDb: 0,
    noiseLevelDb: -35,
    noiseFree: false,
  },
  MODERATE: {
    label: 'Moderate Noise',
    shortDesc: 'Moderate path loss & AWGN (-16 dB noise, 6 dB loss)',
    attenuationDb: 6,
    noiseLevelDb: -16,
    noiseFree: false,
  },
  WEAK: {
    label: 'Weak Signal',
    shortDesc: 'Severe attenuation / FM threshold region (-10 dB noise, 13 dB loss)',
    attenuationDb: 13,
    noiseLevelDb: -10,
    noiseFree: false,
  },
};

export const DEFAULT_PARAMS: SimulationParams = {
  mode: 'COMPARE',
  scenario: 'MODERATE',
  fsHz: 100000,
  durationMs: 50,
  fcHz: 20000,
  carrierAmplitude: 1.0,
  tones: DEFAULT_TONES,
  amModIndex: 0.7,
  enforceAmLimit: false,
  fmDeviationHz: 5000,
  noiseFree: false,
  noiseLevelDb: SCENARIO_PRESETS.MODERATE.noiseLevelDb,
  attenuationDb: SCENARIO_PRESETS.MODERATE.attenuationDb,
  noiseSeed: 1042,
  ...DEFAULT_RECEIVER_SETTINGS,
};
