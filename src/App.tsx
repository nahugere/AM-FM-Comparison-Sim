import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ComparisonAndValidation } from './components/ComparisonAndValidation';
import { ControlSidebar } from './components/ControlSidebar';
import { EngineeringPlot, PlotTrace } from './components/EngineeringPlot';
import { EngineeringReference } from './components/EngineeringReference';
import { ThresholdChart } from './components/ThresholdChart';
import { createRandomMessageTones } from './dsp/signalGenerator';
import { runSimulation } from './dsp/simulator';
import { runFmThresholdSweep } from './dsp/thresholdSweep';
import {
  DEFAULT_PARAMS,
  SCENARIO_PRESETS,
  ScenarioId,
  SimulationParams,
  SpectrumData,
  SpectrumScale,
  ThresholdSweepResult,
  WindowType,
} from './dsp/types';
import { exportSimulationCsv } from './utils/exportCsv';

function toMsArray(timeSec: Float64Array): Float64Array {
  const out = new Float64Array(timeSec.length);
  for (let i = 0; i < timeSec.length; i++) out[i] = timeSec[i] * 1000;
  return out;
}

function toKhzArray(freqsHz: Float64Array): Float64Array {
  const out = new Float64Array(freqsHz.length);
  for (let i = 0; i < freqsHz.length; i++) out[i] = freqsHz[i] / 1000;
  return out;
}

function getSpectrumY(spec: SpectrumData, scale: SpectrumScale): Float64Array {
  return scale === 'AMPLITUDE' ? spec.amplitude : spec.powerDb;
}

export default function App() {
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [windowType, setWindowType] = useState<WindowType>('RECTANGULAR');
  const [spectrumScale, setSpectrumScale] = useState<SpectrumScale>('AMPLITUDE');
  const [rxWaveformStage, setRxWaveformStage] = useState<'RAW' | 'FILTERED'>('RAW');

  // FM Threshold sweep configuration
  const [sweepStartDb, setSweepStartDb] = useState(-5);
  const [sweepEndDb, setSweepEndDb] = useState(30);
  const [sweepStepDb, setSweepStepDb] = useState(1.5);
  const [showAmInSweep, setShowAmInSweep] = useState(true);
  const [sweepResult, setSweepResult] = useState<ThresholdSweepResult | null>(null);

  // Core simulation computation
  const output = useMemo(() => runSimulation(params, windowType), [params, windowType]);

  // Run FM threshold sweep automatically on mount and whenever modulation/receiver params change significantly
  const executeSweep = useCallback(() => {
    const start = Math.min(sweepStartDb, sweepEndDb - 5);
    const end = Math.max(sweepEndDb, start + 5);
    const res = runFmThresholdSweep(params, start, end, sweepStepDb);
    setSweepResult(res);
  }, [params, sweepStartDb, sweepEndDb, sweepStepDb]);

  useEffect(() => {
    if (sweepResult === null) {
      executeSweep();
      return;
    }
    const timer = window.setTimeout(() => {
      executeSweep();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    params.fsHz,
    params.durationMs,
    params.fcHz,
    params.fmDeviationHz,
    params.amModIndex,
    params.autoReceiverBw,
    params.rxBandwidthHz,
    params.lpfCutoffHz,
    params.filterOrder,
    params.tones,
    sweepStartDb,
    sweepEndDb,
    sweepStepDb,
  ]);

  const handleSelectScenario = (scenario: Exclude<ScenarioId, 'CUSTOM'>) => {
    const preset = SCENARIO_PRESETS[scenario];
    setParams((prev) => ({
      ...prev,
      scenario,
      attenuationDb: preset.attenuationDb,
      noiseLevelDb: preset.noiseLevelDb,
      noiseFree: preset.noiseFree,
    }));
  };

  const handleGenerateNewMessage = () => {
    const nextTones = createRandomMessageTones(Date.now());
    setParams((prev) => ({
      ...prev,
      tones: nextTones,
    }));
  };

  const handleRunSimulation = () => {
    setParams((prev) => ({
      ...prev,
      noiseSeed: prev.noiseSeed + 1,
    }));
  };

  const handleResetAll = () => {
    setParams(DEFAULT_PARAMS);
    setWindowType('RECTANGULAR');
    setSpectrumScale('AMPLITUDE');
    setRxWaveformStage('RAW');
    setSweepStartDb(-5);
    setSweepEndDb(30);
    setSweepStepDb(1.5);
  };

  // Pre-scaled axes arrays for plots
  const timeMs = useMemo(() => toMsArray(output.timeSec), [output.timeSec]);
  const msgFreqsKhz = useMemo(
    () => toKhzArray(output.messageSpectrumAmp.freqsHz),
    [output.messageSpectrumAmp.freqsHz]
  );
  const amFreqsKhz = useMemo(
    () => toKhzArray(output.am.txSpectrumAmp.freqsHz),
    [output.am.txSpectrumAmp.freqsHz]
  );
  const fmFreqsKhz = useMemo(
    () => toKhzArray(output.fm.txSpectrumAmp.freqsHz),
    [output.fm.txSpectrumAmp.freqsHz]
  );

  const highestToneHz = params.tones.reduce((m, t) => Math.max(m, t.frequencyHz), 0);
  const fcKhz = params.fcHz / 1000;
  const fmKhz = highestToneHz / 1000;
  const devKhz = params.fmDeviationHz / 1000;
  const nyqKhz = output.nyquist.nyquistHz / 1000;
  const ySpecUnit = spectrumScale === 'AMPLITUDE' ? 'V' : 'dBW';
  const ySpecLabel = spectrumScale === 'AMPLITUDE' ? 'Amplitude (V)' : 'Power (dB)';

  // Active metrics for top KPI strip
  const primaryMetrics = params.mode === 'AM' ? output.am.metrics : output.fm.metrics;
  const fmBelowThreshold =
    !params.noiseFree &&
    sweepResult?.estimatedThresholdInputSnrDb !== null &&
    sweepResult?.estimatedThresholdInputSnrDb !== undefined &&
    output.fm.metrics.inputSnrChannelDb <= sweepResult.estimatedThresholdInputSnrDb;

  // Waveform traces
  const recoveredTraces: PlotTrace[] = useMemo(() => {
    const list: PlotTrace[] = [
      { label: 'Original m(t)', color: '#0f172a', x: timeMs, y: output.message, lineWidth: 1.8 },
    ];
    if (params.mode === 'AM' || params.mode === 'COMPARE') {
      list.push({
        label: 'AM Recovered',
        color: '#d97706',
        x: timeMs,
        y: output.am.recoveredAligned,
        lineWidth: 1.5,
      });
    }
    if (params.mode === 'FM' || params.mode === 'COMPARE') {
      list.push({
        label: 'FM Recovered',
        color: '#0284c7',
        x: timeMs,
        y: output.fm.recoveredAligned,
        lineWidth: 1.5,
      });
    }
    return list;
  }, [timeMs, output, params.mode]);

  const txTraces: PlotTrace[] = useMemo(() => {
    const list: PlotTrace[] = [];
    if (params.mode === 'AM' || params.mode === 'COMPARE') {
      list.push({
        label: 'AM Carrier s_AM(t)',
        color: '#d97706',
        x: timeMs,
        y: output.am.transmitted,
        lineWidth: 1.4,
      });
    }
    if (params.mode === 'FM' || params.mode === 'COMPARE') {
      list.push({
        label: 'FM Carrier s_FM(t)',
        color: '#0284c7',
        x: timeMs,
        y: output.fm.transmitted,
        lineWidth: 1.4,
      });
    }
    return list;
  }, [timeMs, output, params.mode]);

  const rxTraces: PlotTrace[] = useMemo(() => {
    const list: PlotTrace[] = [];
    if (params.mode === 'AM' || params.mode === 'COMPARE') {
      list.push({
        label: rxWaveformStage === 'RAW' ? 'AM Channel Rx' : 'AM Post-BPF',
        color: '#d97706',
        x: timeMs,
        y: rxWaveformStage === 'RAW' ? output.am.receivedRaw : output.am.receivedFiltered,
        lineWidth: 1.3,
      });
    }
    if (params.mode === 'FM' || params.mode === 'COMPARE') {
      list.push({
        label: rxWaveformStage === 'RAW' ? 'FM Channel Rx' : 'FM Post-BPF',
        color: '#0284c7',
        x: timeMs,
        y: rxWaveformStage === 'RAW' ? output.fm.receivedRaw : output.fm.receivedFiltered,
        lineWidth: 1.3,
      });
    }
    return list;
  }, [timeMs, output, params.mode, rxWaveformStage]);

  const recoveredSpecTraces: PlotTrace[] = useMemo(() => {
    const list: PlotTrace[] = [
      {
        label: 'Original M(f)',
        color: '#0f172a',
        x: msgFreqsKhz,
        y: getSpectrumY(output.messageSpectrumAmp, spectrumScale),
        lineWidth: 1.6,
      },
    ];
    if (params.mode === 'AM' || params.mode === 'COMPARE') {
      list.push({
        label: 'AM Recovered',
        color: '#d97706',
        x: msgFreqsKhz,
        y: getSpectrumY(output.am.recoveredSpectrumAmp, spectrumScale),
        lineWidth: 1.4,
      });
    }
    if (params.mode === 'FM' || params.mode === 'COMPARE') {
      list.push({
        label: 'FM Recovered',
        color: '#0284c7',
        x: msgFreqsKhz,
        y: getSpectrumY(output.fm.recoveredSpectrumAmp, spectrumScale),
        lineWidth: 1.4,
      });
    }
    return list;
  }, [msgFreqsKhz, output, params.mode, spectrumScale]);

  const rxSpecTraces: PlotTrace[] = useMemo(() => {
    const list: PlotTrace[] = [];
    if (params.mode === 'AM' || params.mode === 'COMPARE') {
      list.push({
        label: 'AM Received R(f)',
        color: '#d97706',
        x: amFreqsKhz,
        y: getSpectrumY(output.am.rxSpectrumAmp, spectrumScale),
        lineWidth: 1.3,
      });
    }
    if (params.mode === 'FM' || params.mode === 'COMPARE') {
      list.push({
        label: 'FM Received R(f)',
        color: '#0284c7',
        x: fmFreqsKhz,
        y: getSpectrumY(output.fm.rxSpectrumAmp, spectrumScale),
        lineWidth: 1.3,
      });
    }
    return list;
  }, [amFreqsKhz, fmFreqsKhz, output, params.mode, spectrumScale]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 no-print">
        <a
          href="#top"
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          AM/FM Radio Communication Simulator
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#waveforms"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Waveforms
          </a>
          <a
            href="#spectra"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Spectra
          </a>
          <a
            href="#comparison"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Comparison
          </a>
          <a
            href="#threshold"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            FM Threshold
          </a>
          <a
            href="#reference"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Reference
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleRunSimulation}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-sky-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Simulation</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* A. Dashboard Header & Telemetry KPI Strip */}
        <section className="bg-white border border-slate-200 rounded-md p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight text-balance">
                Regional Public-Information Broadcasting: AM vs. FM Simulation Bench
              </h1>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Real-time numerical simulation of conventional DSB-FC Amplitude Modulation and
                phase-integrated Frequency Modulation over an AWGN propagation channel with
                IIR Butterworth filtering, envelope detection, and unwrapped-phase discrimination.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-2.5">
                <span>
                  Mode:{' '}
                  <strong className="text-slate-800 font-medium">
                    {params.mode === 'COMPARE' ? 'AM vs. FM Comparison' : params.mode}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Scenario:{' '}
                  <strong className="text-slate-800 font-medium">
                    {params.scenario === 'CUSTOM'
                      ? 'Custom Parameters'
                      : SCENARIO_PRESETS[params.scenario].label}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  f_s={(params.fsHz / 1000).toFixed(0)} kHz
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  f_c={(params.fcHz / 1000).toFixed(0)} kHz
                </span>
                <span aria-hidden="true">·</span>
                {output.amValidation.isOvermodulated ? (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />▲ AM Overmodulation (μ &gt; 1.0)
                  </span>
                ) : fmBelowThreshold ? (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />✖ FM Below Threshold
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />● Nominal Operation
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleGenerateNewMessage}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Generate Message</span>
              </button>
              <button
                type="button"
                onClick={() => exportSimulationCsv(params, output, sweepResult)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Report</span>
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* 4-column KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Channel / BPF Input SNR
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {params.noiseFree ? '∞' : primaryMetrics.inputSnrChannelDb.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500">dB ch</span>
                <span className="text-xs text-slate-400">
                  / {params.noiseFree ? '∞' : primaryMetrics.inputSnrInBandDb.toFixed(1)} dB IF
                </span>
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Output SNR (AM vs. FM)
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-amber-700">
                  {output.am.metrics.outputSnrDb.toFixed(1)}
                </span>
                <span className="text-xs text-slate-400">vs</span>
                <span className="text-2xl font-semibold text-sky-700">
                  {output.fm.metrics.outputSnrDb.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500">dB</span>
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Distortion NRMSE (AM / FM)
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-amber-700">
                  {output.am.metrics.nrmsePercent.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-400">/</span>
                <span className="text-2xl font-semibold text-sky-700">
                  {output.fm.metrics.nrmsePercent.toFixed(1)}%
                </span>
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                Theoretical BW (AM / Carson)
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {(output.am.metrics.theoreticalBwHz / 1000).toFixed(0)}
                </span>
                <span className="text-xs text-slate-400">/</span>
                <span className="text-2xl font-semibold text-slate-900">
                  {(output.fm.metrics.theoreticalBwHz / 1000).toFixed(0)}
                </span>
                <span className="text-xs text-slate-500">kHz</span>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Split Console: Parameter Sidebar + Visualization Stage */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <ControlSidebar
            params={params}
            nyquist={output.nyquist}
            onChange={setParams}
            onSelectScenario={handleSelectScenario}
            onGenerateMessage={handleGenerateNewMessage}
            onResetAll={handleResetAll}
            onRunSimulation={handleRunSimulation}
          />

          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* E. Waveform Analysis */}
            <section id="waveforms" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Time-Domain Waveform Analysis
                  </h2>
                  <p className="text-xs text-slate-500">
                    Interactive oscilloscope traces. Zoom to 2 ms to inspect individual{' '}
                    {fcKhz.toFixed(0)} kHz carrier cycles.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md no-print">
                  <button
                    type="button"
                    onClick={() => setRxWaveformStage('RAW')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      rxWaveformStage === 'RAW'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rx Channel Input
                  </button>
                  <button
                    type="button"
                    onClick={() => setRxWaveformStage('FILTERED')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      rxWaveformStage === 'FILTERED'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rx Post-BPF IF
                  </button>
                </div>
              </div>

              <EngineeringPlot
                title="1. Original vs. Recovered Message Signal"
                subtitle="Aligned recovered output overlaid against normalized baseband message m(t)"
                traces={recoveredTraces}
                xUnit="ms"
                yUnit="V"
                xLabel="Time (ms)"
                yLabel="Amplitude (V)"
                defaultXRange={[0, Math.min(10, params.durationMs)]}
                zoomPresets={[
                  { label: '2 ms', range: [0, Math.min(2, params.durationMs)] },
                  { label: '10 ms', range: [0, Math.min(10, params.durationMs)] },
                  { label: '50 ms', range: [0, params.durationMs] },
                ]}
                height={230}
              />

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <EngineeringPlot
                  title="2. Transmitted Modulated Carrier"
                  subtitle={`s_AM(t) (μ=${params.amModIndex.toFixed(2)}) and s_FM(t) (Δf=${devKhz.toFixed(1)} kHz)`}
                  traces={txTraces}
                  xUnit="ms"
                  yUnit="V"
                  xLabel="Time (ms)"
                  yLabel="Amplitude (V)"
                  defaultXRange={[0, Math.min(2, params.durationMs)]}
                  zoomPresets={[
                    { label: '1 ms', range: [0, Math.min(1, params.durationMs)] },
                    { label: '2 ms', range: [0, Math.min(2, params.durationMs)] },
                    { label: '10 ms', range: [0, Math.min(10, params.durationMs)] },
                  ]}
                  height={210}
                />

                <EngineeringPlot
                  title={
                    rxWaveformStage === 'RAW'
                      ? '3. Received Noisy Channel Waveform'
                      : '3. Receiver IF Bandpass-Filtered Waveform'
                  }
                  subtitle={
                    params.noiseFree
                      ? `Noise-free channel (${params.attenuationDb.toFixed(1)} dB loss)`
                      : `Attenuation ${params.attenuationDb.toFixed(1)} dB · Noise ${params.noiseLevelDb.toFixed(1)} dB`
                  }
                  traces={rxTraces}
                  xUnit="ms"
                  yUnit="V"
                  xLabel="Time (ms)"
                  yLabel="Amplitude (V)"
                  defaultXRange={[0, Math.min(2, params.durationMs)]}
                  zoomPresets={[
                    { label: '1 ms', range: [0, Math.min(1, params.durationMs)] },
                    { label: '2 ms', range: [0, Math.min(2, params.durationMs)] },
                    { label: '10 ms', range: [0, Math.min(10, params.durationMs)] },
                  ]}
                  height={210}
                />
              </div>
            </section>

            {/* F. Frequency Spectrum Analysis */}
            <section id="spectra" className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    FFT Frequency Spectrum Analysis
                  </h2>
                  <p className="text-xs text-slate-500">
                    Exact {output.timeSec.length}-point DFT ({(params.fsHz / output.timeSec.length).toFixed(1)} Hz bin spacing). Compare theoretical sideband spread with simulated spectra.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
                    <button
                      type="button"
                      onClick={() => setSpectrumScale('AMPLITUDE')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        spectrumScale === 'AMPLITUDE'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Amplitude (V)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpectrumScale('POWER_DB')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        spectrumScale === 'POWER_DB'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Power (dB)
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
                    <button
                      type="button"
                      onClick={() => setWindowType('RECTANGULAR')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        windowType === 'RECTANGULAR'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Rectangular
                    </button>
                    <button
                      type="button"
                      onClick={() => setWindowType('HANN')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        windowType === 'HANN'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hann Window
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <EngineeringPlot
                  title="1. Original & Recovered Message Spectra"
                  subtitle="Baseband tones in 3–5 kHz band and post-demodulation spectral fidelity"
                  traces={recoveredSpecTraces}
                  xUnit="kHz"
                  yUnit={ySpecUnit}
                  xLabel="Frequency (kHz)"
                  yLabel={ySpecLabel}
                  defaultXRange={[0, Math.min(12, nyqKhz)]}
                  zoomPresets={[
                    { label: '0–10 kHz', range: [0, Math.min(10, nyqKhz)] },
                    { label: '0–20 kHz', range: [0, Math.min(20, nyqKhz)] },
                    { label: 'Full', range: [0, nyqKhz] },
                  ]}
                  height={215}
                />

                <EngineeringPlot
                  title="2. Received Noisy Channel Spectrum R(f)"
                  subtitle="Passband signal components rising above the broadband AWGN floor"
                  traces={rxSpecTraces}
                  xUnit="kHz"
                  yUnit={ySpecUnit}
                  xLabel="Frequency (kHz)"
                  yLabel={ySpecLabel}
                  defaultXRange={[0, nyqKhz]}
                  markers={[{ x: fcKhz, label: `fc=${fcKhz}k`, color: '#475569' }]}
                  zoomPresets={[
                    {
                      label: 'Around fc',
                      range: [Math.max(0, fcKhz - 18), Math.min(nyqKhz, fcKhz + 18)],
                    },
                    { label: 'Full', range: [0, nyqKhz] },
                  ]}
                  height={215}
                />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <EngineeringPlot
                  title="3. Modulated AM Spectrum S_AM(f)"
                  subtitle={`Carrier at ${fcKhz} kHz with upper/lower sidebands spanning ±${fmKhz.toFixed(1)} kHz (BW = ${(2 * fmKhz).toFixed(1)} kHz)`}
                  traces={[
                    {
                      label: 'AM Spectrum',
                      color: '#d97706',
                      x: amFreqsKhz,
                      y: getSpectrumY(output.am.txSpectrumAmp, spectrumScale),
                      lineWidth: 1.5,
                    },
                  ]}
                  xUnit="kHz"
                  yUnit={ySpecUnit}
                  xLabel="Frequency (kHz)"
                  yLabel={ySpecLabel}
                  defaultXRange={[
                    Math.max(0, fcKhz - fmKhz * 2.2),
                    Math.min(nyqKhz, fcKhz + fmKhz * 2.2),
                  ]}
                  highlightBands={[
                    {
                      xStart: Math.max(0, fcKhz - fmKhz),
                      xEnd: Math.min(nyqKhz, fcKhz + fmKhz),
                      color: 'rgba(217, 119, 6, 0.08)',
                    },
                  ]}
                  markers={[
                    { x: fcKhz - fmKhz, label: 'LSB', color: '#b45309' },
                    { x: fcKhz, label: 'fc', color: '#0f172a' },
                    { x: fcKhz + fmKhz, label: 'USB', color: '#b45309' },
                  ]}
                  zoomPresets={[
                    {
                      label: 'Sidebands',
                      range: [
                        Math.max(0, fcKhz - fmKhz * 2.2),
                        Math.min(nyqKhz, fcKhz + fmKhz * 2.2),
                      ],
                    },
                    { label: 'Full', range: [0, nyqKhz] },
                  ]}
                  height={220}
                />

                <EngineeringPlot
                  title="4. Modulated FM Spectrum S_FM(f)"
                  subtitle={`Carson's rule bandwidth ≈ ${(2 * (devKhz + fmKhz)).toFixed(1)} kHz (β=${output.fmValidation.modulationIndexBeta.toFixed(2)}, shaded band)`}
                  traces={[
                    {
                      label: 'FM Spectrum',
                      color: '#0284c7',
                      x: fmFreqsKhz,
                      y: getSpectrumY(output.fm.txSpectrumAmp, spectrumScale),
                      lineWidth: 1.5,
                    },
                  ]}
                  xUnit="kHz"
                  yUnit={ySpecUnit}
                  xLabel="Frequency (kHz)"
                  yLabel={ySpecLabel}
                  defaultXRange={[
                    Math.max(0, fcKhz - (devKhz + fmKhz) * 1.5),
                    Math.min(nyqKhz, fcKhz + (devKhz + fmKhz) * 1.5),
                  ]}
                  highlightBands={[
                    {
                      xStart: Math.max(0, fcKhz - (devKhz + fmKhz)),
                      xEnd: Math.min(nyqKhz, fcKhz + (devKhz + fmKhz)),
                      color: 'rgba(2, 132, 199, 0.08)',
                    },
                  ]}
                  markers={[
                    {
                      x: fcKhz - (devKhz + fmKhz),
                      label: 'Carson -',
                      color: '#0369a1',
                    },
                    { x: fcKhz, label: 'fc', color: '#0f172a' },
                    {
                      x: fcKhz + (devKhz + fmKhz),
                      label: 'Carson +',
                      color: '#0369a1',
                    },
                  ]}
                  zoomPresets={[
                    {
                      label: "Carson's Zone",
                      range: [
                        Math.max(0, fcKhz - (devKhz + fmKhz) * 1.5),
                        Math.min(nyqKhz, fcKhz + (devKhz + fmKhz) * 1.5),
                      ],
                    },
                    { label: 'Full', range: [0, nyqKhz] },
                  ]}
                  height={220}
                />
              </div>
            </section>

            {/* G. Performance Comparison & Theoretical Validation */}
            <section id="comparison" className="pt-2">
              <ComparisonAndValidation output={output} />
            </section>

            {/* H. FM Threshold Investigation */}
            <section id="threshold" className="space-y-4 pt-2">
              <div className="bg-white border border-slate-200 rounded-md p-4">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      FM Threshold Investigation (SNR Sweep)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
                      Sweeps channel Input SNR across the configured range by running full FM
                      modulation, AWGN injection, and unwrapped-phase demodulation at every point.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 no-print">
                    <label className="text-xs text-slate-700 flex items-center gap-1.5">
                      <span>Min (dB)</span>
                      <input
                        type="number"
                        value={sweepStartDb}
                        min={-15}
                        max={10}
                        onChange={(e) => setSweepStartDb(Number(e.target.value))}
                        className="w-16 px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                      />
                    </label>
                    <label className="text-xs text-slate-700 flex items-center gap-1.5">
                      <span>Max (dB)</span>
                      <input
                        type="number"
                        value={sweepEndDb}
                        min={15}
                        max={40}
                        onChange={(e) => setSweepEndDb(Number(e.target.value))}
                        className="w-16 px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                      />
                    </label>
                    <label className="text-xs text-slate-700 flex items-center gap-1.5">
                      <span>Step</span>
                      <select
                        value={sweepStepDb}
                        onChange={(e) => setSweepStepDb(Number(e.target.value))}
                        className="px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                      >
                        <option value={1}>1.0 dB</option>
                        <option value={1.5}>1.5 dB</option>
                        <option value={2}>2.0 dB</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showAmInSweep}
                        onChange={(e) => setShowAmInSweep(e.target.checked)}
                        className="rounded border-slate-300 text-sky-700"
                      />
                      <span>Overlay AM</span>
                    </label>
                    <button
                      type="button"
                      onClick={executeSweep}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Run Sweep</span>
                    </button>
                  </div>
                </div>

                {sweepResult && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                      <div className="bg-slate-50 border border-slate-200 rounded p-3">
                        <div className="text-[11px] uppercase tracking-wider text-slate-500">
                          Detected FM Threshold (Channel In)
                        </div>
                        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-rose-700">
                          {sweepResult.estimatedThresholdInputSnrDb !== null
                            ? `${sweepResult.estimatedThresholdInputSnrDb.toFixed(1)} dB`
                            : 'Below Sweep Range'}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded p-3">
                        <div className="text-[11px] uppercase tracking-wider text-slate-500">
                          Detected FM Threshold (In-Band BPF)
                        </div>
                        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                          {sweepResult.estimatedThresholdInBandSnrDb !== null
                            ? `${sweepResult.estimatedThresholdInBandSnrDb.toFixed(1)} dB`
                            : '—'}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded p-3">
                        <div className="text-[11px] uppercase tracking-wider text-slate-500">
                          Above-Threshold Asymptote Slope
                        </div>
                        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-sky-700">
                          {sweepResult.asymptoteSlope.toFixed(2)} dB/dB
                        </div>
                      </div>
                    </div>

                    <ThresholdChart sweep={sweepResult} showAmReference={showAmInSweep} />

                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                      Threshold Interpretation: The threshold knee is derived empirically from the
                      simulated sweep by locating where Output SNR falls more than 3 dB below the
                      high-SNR linear asymptote. Because phase-unwrapping noise clicks depend on
                      instantaneous carrier-to-noise ratio inside the IF bandpass filter, this
                      threshold shifts with FM modulation index β ({sweepResult.beta.toFixed(2)}),
                      receiver BPF bandwidth ({(sweepResult.rxBandwidthHz / 1000).toFixed(1)} kHz),
                      and post-detection low-pass cutoff.
                    </p>
                  </>
                )}
              </div>
            </section>

            {/* Engineering Explanations */}
            <section id="reference" className="pt-2">
              <EngineeringReference />
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8 py-4 px-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4 no-print">
        <span>AM/FM Radio Communication Simulator · Undergraduate ECE Signal Processing Bench</span>
        <span className="font-mono tabular-nums">
          All waveforms, spectra, and SNR metrics computed numerically in-browser
        </span>
      </footer>
    </div>
  );
}
