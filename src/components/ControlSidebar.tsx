import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Shuffle } from 'lucide-react';
import {
  DEFAULT_RECEIVER_SETTINGS,
  DEFAULT_TONES,
  ModulationMode,
  NyquistCheck,
  SCENARIO_PRESETS,
  ScenarioId,
  SimulationParams,
} from '../dsp/types';
import { InfoTooltip } from './InfoTooltip';

interface ControlSidebarProps {
  params: SimulationParams;
  nyquist: NyquistCheck;
  onChange: (updater: (prev: SimulationParams) => SimulationParams) => void;
  onSelectScenario: (scenario: Exclude<ScenarioId, 'CUSTOM'>) => void;
  onGenerateMessage: () => void;
  onResetAll: () => void;
  onRunSimulation: () => void;
}

export function ControlSidebar({
  params,
  nyquist,
  onChange,
  onSelectScenario,
  onGenerateMessage,
  onResetAll,
  onRunSimulation,
}: ControlSidebarProps) {
  const highestToneHz = params.tones.reduce((m, t) => Math.max(m, t.frequencyHz), 0);
  const fmBeta = highestToneHz > 0 ? params.fmDeviationHz / highestToneHz : 0;
  const carsonBwKhz = (2 * (params.fmDeviationHz + highestToneHz)) / 1000;
  const isOvermodulated = !params.enforceAmLimit && params.amModIndex > 1.0;

  return (
    <aside className="w-full lg:w-[360px] shrink-0 nb-card p-4 space-y-5 no-print">
      {/* Mode & Experimental Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wide uppercase text-zinc-950">
            Modulation & Scenarios
          </h2>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 text-xs font-bold text-zinc-900 hover:underline whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset All</span>
          </button>
        </div>

        <div className="grid grid-cols-3 border-2 border-zinc-950 bg-[#F4F1EA]">
          {(['AM', 'FM', 'COMPARE'] as ModulationMode[]).map((m, idx) => (
            <button
              key={m}
              type="button"
              onClick={() => onChange((p) => ({ ...p, mode: m }))}
              className={`py-2 px-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                idx > 0 ? 'border-l-2 border-zinc-950' : ''
              } ${
                params.mode === m
                  ? m === 'AM'
                    ? 'bg-[#FDBA74] text-zinc-950'
                    : m === 'FM'
                    ? 'bg-[#38BDF8] text-zinc-950'
                    : 'bg-[#FACC15] text-zinc-950'
                  : 'text-zinc-700 hover:bg-white'
              }`}
            >
              {m === 'COMPARE' ? 'AM vs FM' : m}
            </button>
          ))}
        </div>

        <div>
          <div className="text-xs font-bold text-zinc-900 mb-1.5">
            Experimental Channel Scenario
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['CLEAN', 'MODERATE', 'WEAK'] as const).map((sc) => {
              const active = params.scenario === sc;
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onSelectScenario(sc)}
                  className={`nb-btn px-2 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#38BDF8] text-zinc-950'
                      : 'bg-white text-zinc-900 hover:bg-[#FEF08A]'
                  }`}
                >
                  {SCENARIO_PRESETS[sc].label.split(' ')[0]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-700 mt-2 leading-snug font-medium">
            {params.scenario === 'CUSTOM'
              ? 'Custom channel attenuation and noise configuration.'
              : SCENARIO_PRESETS[params.scenario].shortDesc}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onGenerateMessage}
            className="nb-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-zinc-950 bg-white hover:bg-[#FEF08A] whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>New Message</span>
          </button>
          <button
            type="button"
            onClick={onRunSimulation}
            className="nb-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-zinc-950 bg-[#FACC15] hover:bg-[#38BDF8] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Run Simulation</span>
          </button>
        </div>
      </section>

      <hr className="border-t-2 border-zinc-950" />

      {/* B. Signal Configuration */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wide uppercase text-zinc-950">
            Signal & Modulation
          </h2>
          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, tones: DEFAULT_TONES }))}
            className="text-[11px] font-bold text-zinc-950 underline underline-offset-2 hover:text-[#0284C7] whitespace-nowrap shrink-0"
          >
            Default 3/4/5 kHz
          </button>
        </div>

        <div className="bg-[#F4F1EA] border-2 border-zinc-950 px-2.5 py-2 text-xs">
          <div className="flex items-center justify-between font-bold text-zinc-800 mb-1">
            <span>Composite Message Tones</span>
            <span className="font-mono tabular-nums">
              f_m = {(highestToneHz / 1000).toFixed(1)} kHz
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-zinc-900 space-y-0.5">
            {params.tones.map((t, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span>Tone {idx + 1}</span>
                <span>
                  {(t.frequencyHz / 1000).toFixed(1)} kHz · A={t.amplitude.toFixed(2)} · φ=
                  {t.phaseRad.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Sampling Frequency */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="fs-slider" className="font-bold text-zinc-900">
              Sampling Frequency (f_s)
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {(params.fsHz / 1000).toFixed(0)} kHz
            </span>
          </div>
          <input
            id="fs-slider"
            type="range"
            min={60000}
            max={200000}
            step={10000}
            value={params.fsHz}
            onChange={(e) => onChange((p) => ({ ...p, fsHz: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
        </div>

        {/* Carrier Frequency */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="fc-slider" className="font-bold text-zinc-900">
              Carrier Frequency (f_c)
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {(params.fcHz / 1000).toFixed(0)} kHz
            </span>
          </div>
          <input
            id="fc-slider"
            type="range"
            min={10000}
            max={45000}
            step={1000}
            value={params.fcHz}
            onChange={(e) => onChange((p) => ({ ...p, fcHz: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
        </div>

        {/* AM Modulation Index */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="mu-slider" className="font-bold text-zinc-900">
              AM Modulation Index (μ)
              <InfoTooltip
                title="AM Modulation Index (μ)"
                body="Ratio of peak message variation to unmodulated carrier amplitude: s(t) = Ac[1 + μ m(t)]cos(2πfct). For distortion-free envelope detection, 0 < μ ≤ 1.0."
              />
            </label>
            <span
              className={`font-mono tabular-nums font-bold border border-zinc-950 px-1.5 py-0.5 ${
                isOvermodulated ? 'bg-[#FDA4AF] text-zinc-950' : 'bg-[#FDBA74] text-zinc-950'
              }`}
            >
              {params.amModIndex.toFixed(2)}
            </span>
          </div>
          <input
            id="mu-slider"
            type="range"
            min={0.1}
            max={1.3}
            step={0.05}
            value={params.amModIndex}
            onChange={(e) => {
              const nextVal = Number(e.target.value);
              onChange((p) => ({
                ...p,
                amModIndex: p.enforceAmLimit ? Math.min(1.0, nextVal) : nextVal,
              }));
            }}
            className="w-full lab-slider"
          />
          <div className="flex items-center justify-between mt-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={params.enforceAmLimit}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    enforceAmLimit: e.target.checked,
                    amModIndex: e.target.checked ? Math.min(1.0, p.amModIndex) : p.amModIndex,
                  }))
                }
                className="w-4 h-4 accent-zinc-950 border-2 border-zinc-950"
              />
              <span>Enforce μ ≤ 1.0 limit</span>
            </label>
            {isOvermodulated && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#FDA4AF] border border-zinc-950 px-1.5 py-0.5 text-zinc-950">
                <AlertTriangle className="w-3 h-3" />
                Overmodulated
              </span>
            )}
          </div>
        </div>

        {/* FM Peak Deviation */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="df-slider" className="font-bold text-zinc-900">
              FM Peak Deviation (Δf)
              <InfoTooltip
                title="FM Peak Frequency Deviation (Δf)"
                body="Maximum instantaneous shift of carrier frequency away from f_c. Conventional modulation index β = Δf / f_m determines spectral spread via Carson's rule."
              />
            </label>
            <span className="font-mono tabular-nums font-bold bg-[#38BDF8] border border-zinc-950 px-1.5 py-0.5 text-zinc-950">
              {(params.fmDeviationHz / 1000).toFixed(1)} kHz
            </span>
          </div>
          <input
            id="df-slider"
            type="range"
            min={1000}
            max={15000}
            step={500}
            value={params.fmDeviationHz}
            onChange={(e) => onChange((p) => ({ ...p, fmDeviationHz: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums font-semibold text-zinc-700 mt-1">
            <span>β = {fmBeta.toFixed(2)}</span>
            <span>Carson BW ≈ {carsonBwKhz.toFixed(1)} kHz</span>
          </div>
        </div>

        {/* Nyquist Check */}
        <div
          className={`px-3 py-2.5 border-2 border-zinc-950 text-xs ${
            nyquist.valid ? 'bg-[#BBF7D0] text-zinc-950' : 'bg-[#FDA4AF] text-zinc-950'
          }`}
        >
          <div className="flex items-center gap-1.5 font-bold">
            {nyquist.valid ? (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Nyquist Criterion Satisfied</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Nyquist Limit Violated</span>
              </>
            )}
          </div>
          <div className="font-mono tabular-nums text-[11px] mt-1 font-semibold">
            f_Nyq = {(nyquist.nyquistHz / 1000).toFixed(1)} kHz · FM edge ≈{' '}
            {(nyquist.maxFmCarsonFreqHz / 1000).toFixed(1)} kHz
          </div>
          {nyquist.errors.map((err, i) => (
            <p key={i} className="text-[11px] mt-1 leading-snug font-semibold">
              {err}
            </p>
          ))}
          {nyquist.warnings.map((w, i) => (
            <p key={i} className="text-[11px] mt-1 leading-snug font-semibold">
              ▲ {w}
            </p>
          ))}
        </div>
      </section>

      <hr className="border-t-2 border-zinc-950" />

      {/* C. Channel Configuration */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wide uppercase text-zinc-950">
            AWGN Channel
            <InfoTooltip
              title="Additive White Gaussian Noise Channel"
              body="Models path attenuation plus zero-mean Gaussian noise across the full Nyquist band. Both AM and FM transmitters experience identical path loss and noise spectral density."
            />
          </h2>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-900 cursor-pointer">
            <input
              type="checkbox"
              checked={params.noiseFree}
              onChange={(e) =>
                onChange((p) => ({ ...p, noiseFree: e.target.checked, scenario: 'CUSTOM' }))
              }
              className="w-4 h-4 accent-zinc-950"
            />
            <span>Noise-Free</span>
          </label>
        </div>

        <div className={params.noiseFree ? 'opacity-45 pointer-events-none' : ''}>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="noise-slider" className="font-bold text-zinc-900">
              Noise Power Level
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {params.noiseLevelDb.toFixed(1)} dB
            </span>
          </div>
          <input
            id="noise-slider"
            type="range"
            min={-40}
            max={5}
            step={0.5}
            value={params.noiseLevelDb}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                noiseLevelDb: Number(e.target.value),
                scenario: 'CUSTOM',
              }))
            }
            className="w-full lab-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="atten-slider" className="font-bold text-zinc-900">
              Signal Attenuation (Path Loss)
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {params.attenuationDb.toFixed(1)} dB
            </span>
          </div>
          <input
            id="atten-slider"
            type="range"
            min={0}
            max={25}
            step={0.5}
            value={params.attenuationDb}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                attenuationDb: Number(e.target.value),
                scenario: 'CUSTOM',
              }))
            }
            className="w-full lab-slider"
          />
        </div>
      </section>

      <hr className="border-t-2 border-zinc-950" />

      {/* D. Receiver Configuration */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wide uppercase text-zinc-950">
            Receiver Settings
          </h2>
          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, ...DEFAULT_RECEIVER_SETTINGS }))}
            className="text-[11px] font-bold text-zinc-950 underline underline-offset-2 hover:text-[#0284C7] whitespace-nowrap shrink-0"
          >
            Restore Defaults
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
          <input
            type="checkbox"
            checked={params.autoReceiverBw}
            onChange={(e) => onChange((p) => ({ ...p, autoReceiverBw: e.target.checked }))}
            className="w-4 h-4 accent-zinc-950"
          />
          <span>Auto-match BPF bandwidth per modulation</span>
        </label>

        {!params.autoReceiverBw && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="rxbw-slider" className="font-bold text-zinc-900">
                Receiver BPF Bandwidth
              </label>
              <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
                {(params.rxBandwidthHz / 1000).toFixed(1)} kHz
              </span>
            </div>
            <input
              id="rxbw-slider"
              type="range"
              min={6000}
              max={38000}
              step={1000}
              value={params.rxBandwidthHz}
              onChange={(e) =>
                onChange((p) => ({ ...p, rxBandwidthHz: Number(e.target.value) }))
              }
              className="w-full lab-slider"
            />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="lpf-slider" className="font-bold text-zinc-900">
              LPF Cutoff Frequency
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {(params.lpfCutoffHz / 1000).toFixed(1)} kHz
            </span>
          </div>
          <input
            id="lpf-slider"
            type="range"
            min={3500}
            max={15000}
            step={500}
            value={params.lpfCutoffHz}
            onChange={(e) => onChange((p) => ({ ...p, lpfCutoffHz: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="order-slider" className="font-bold text-zinc-900">
              Butterworth Filter Order
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              Order {params.filterOrder}
            </span>
          </div>
          <input
            id="order-slider"
            type="range"
            min={2}
            max={8}
            step={2}
            value={params.filterOrder}
            onChange={(e) => onChange((p) => ({ ...p, filterOrder: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="gain-slider" className="font-bold text-zinc-900">
              Receiver Front-End Gain
            </label>
            <span className="font-mono tabular-nums text-zinc-950 font-bold bg-[#F4F1EA] border border-zinc-950 px-1.5 py-0.5">
              {params.rxGainDb >= 0 ? `+${params.rxGainDb}` : params.rxGainDb} dB
            </span>
          </div>
          <input
            id="gain-slider"
            type="range"
            min={-6}
            max={20}
            step={1}
            value={params.rxGainDb}
            onChange={(e) => onChange((p) => ({ ...p, rxGainDb: Number(e.target.value) }))}
            className="w-full lab-slider"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
          <input
            type="checkbox"
            checked={params.normalizeRecovered}
            onChange={(e) => onChange((p) => ({ ...p, normalizeRecovered: e.target.checked }))}
            className="w-4 h-4 accent-zinc-950"
          />
          <span>Peak-normalize recovered waveform to 1.0</span>
        </label>
      </section>
    </aside>
  );
}
