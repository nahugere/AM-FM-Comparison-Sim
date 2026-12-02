import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SimulationOutput } from '../dsp/types';
import { InfoTooltip } from './InfoTooltip';

interface ComparisonAndValidationProps {
  output: SimulationOutput;
}

export function ComparisonAndValidation({ output }: ComparisonAndValidationProps) {
  const { am, fm, amValidation, fmValidation } = output;
  const rows = [am.metrics, fm.metrics];

  const maxSnr = Math.max(10, am.metrics.outputSnrDb, fm.metrics.outputSnrDb, 1);
  const minSnr = Math.min(0, am.metrics.outputSnrDb, fm.metrics.outputSnrDb);
  const snrSpan = Math.max(1, maxSnr - minSnr);

  const maxNrmse = Math.max(20, Math.min(250, am.metrics.nrmsePercent), Math.min(250, fm.metrics.nrmsePercent));

  return (
    <div className="space-y-6">
      {/* Performance Comparison Table */}
      <div className="nb-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-zinc-950">
              AM vs. FM Numerical Performance Comparison
            </h3>
            <p className="text-xs text-zinc-600 mt-0.5">
              Measured over steady-state aligned message window after zero-phase receiver filtering.
            </p>
          </div>
          <InfoTooltip
            title="Measurement Alignment & Normalization"
            body="Output SNR, MSE, RMSE, and NRMSE depend on causal/zero-phase filter alignment, receiver passband and post-detection LPF settings, and demodulator gain scaling (1/(μ·DC) for AM, 1/Δf for FM). Input SNR is reported at both the full Nyquist channel input and the post-BPF receiver stage."
          />
        </div>

        <div className="overflow-x-auto border-2 border-zinc-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#FACC15] border-b-2 border-zinc-950 text-zinc-950 font-bold">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Modulation</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Rx BPF BW</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Input SNR (Ch)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Input SNR (BPF)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Output SNR</th>
                <th className="py-2.5 px-3 whitespace-nowrap">MSE</th>
                <th className="py-2.5 px-3 whitespace-nowrap">RMSE</th>
                <th className="py-2.5 px-3 whitespace-nowrap">NRMSE (%)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Est. OBW (99%)</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-zinc-950 font-mono tabular-nums text-zinc-950 bg-white">
              {rows.map((m) => (
                <tr key={m.method} className="hover:bg-[#FFFDF7]">
                  <td className="py-2.5 px-3 font-sans font-bold text-zinc-950">
                    {m.method === 'AM' ? 'AM (DSB-FC)' : 'FM (Phase Disc.)'}
                  </td>
                  <td className="py-2.5 px-3">{(m.rxBandwidthUsedHz / 1000).toFixed(1)} kHz</td>
                  <td className="py-2.5 px-3">{m.inputSnrChannelDb.toFixed(2)} dB</td>
                  <td className="py-2.5 px-3">{m.inputSnrInBandDb.toFixed(2)} dB</td>
                  <td
                    className={`py-2.5 px-3 font-bold ${
                      m.outputSnrDb >= 15
                        ? 'bg-[#BBF7D0]'
                        : m.outputSnrDb >= 5
                        ? 'bg-[#FEF08A]'
                        : 'bg-[#FDA4AF]'
                    }`}
                  >
                    {m.outputSnrDb.toFixed(2)} dB
                  </td>
                  <td className="py-2.5 px-3">{m.mse.toExponential(3)}</td>
                  <td className="py-2.5 px-3">{m.rmse.toFixed(4)}</td>
                  <td className="py-2.5 px-3">{m.nrmsePercent.toFixed(2)}%</td>
                  <td className="py-2.5 px-3">{(m.simulatedObw99Hz / 1000).toFixed(2)} kHz</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Comparative Bar Charts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 pt-4 border-t-2 border-zinc-950">
          <div>
            <div className="text-xs font-bold text-zinc-950 mb-2">
              Recovered Output SNR (Higher is Better)
            </div>
            <div className="space-y-3">
              {rows.map((m) => {
                const pct = Math.max(4, ((m.outputSnrDb - minSnr) / snrSpan) * 100);
                return (
                  <div key={m.method} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="font-sans font-bold text-zinc-900">{m.method}</span>
                      <span className="text-zinc-950 font-bold">
                        {m.outputSnrDb.toFixed(2)} dB
                      </span>
                    </div>
                    <div className="h-4 bg-[#F4F1EA] border-2 border-zinc-950 overflow-hidden">
                      <div
                        className={`h-full transition-all border-r-2 border-zinc-950 ${
                          m.method === 'FM' ? 'bg-[#38BDF8]' : 'bg-[#FDBA74]'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-zinc-950 mb-2">
              Normalized Distortion NRMSE (Lower is Better)
            </div>
            <div className="space-y-3">
              {rows.map((m) => {
                const pct = Math.max(4, (Math.min(250, m.nrmsePercent) / maxNrmse) * 100);
                return (
                  <div key={m.method} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="font-sans font-bold text-zinc-900">{m.method}</span>
                      <span className="text-zinc-950 font-bold">
                        {m.nrmsePercent.toFixed(2)}%
                      </span>
                    </div>
                    <div className="h-4 bg-[#F4F1EA] border-2 border-zinc-950 overflow-hidden">
                      <div
                        className={`h-full transition-all border-r-2 border-zinc-950 ${
                          m.method === 'FM' ? 'bg-[#38BDF8]' : 'bg-[#FDBA74]'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-zinc-700 mt-4 leading-relaxed font-medium">
          Note on Measurement Methodology: Output SNR, MSE, RMSE, and NRMSE depend directly on signal
          time alignment (lag ={' '}
          <span className="font-mono tabular-nums font-bold">
            {am.metrics.alignmentLagSamples} / {fm.metrics.alignmentLagSamples} samples
          </span>
          ), receiver BPF/LPF filter settings, and demodulator gain normalization. Channel Input SNR
          measures signal-to-noise power across the full Nyquist band (0–
          {(output.nyquist.nyquistHz / 1000).toFixed(0)} kHz), whereas In-Band SNR measures power
          inside each receiver&apos;s IF bandpass filter.
        </p>
      </div>

      {/* Verification & Validation Panel */}
      <div className="nb-card p-5">
        <div className="mb-4">
          <h3 className="text-base font-extrabold text-zinc-950">
            Theoretical Verification & Validation Values
          </h3>
          <p className="text-xs text-zinc-600 mt-0.5">
            Analytical expectations paired with simulated estimates for independent engineering
            verification. Finite observation windows and discrete FFT spectral leakage cause minor
            differences between theoretical bounds and numerical OBW estimates.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* AM Verification */}
          <div className="bg-[#FFFBEB] border-2 border-zinc-950 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-zinc-950">
                1. AM Modulation Index & Bandwidth Check
              </span>
              {amValidation.isOvermodulated ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#FDA4AF] border border-zinc-950 px-1.5 py-0.5 text-zinc-950">
                  <AlertTriangle className="w-3 h-3" />
                  Overmodulated
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#BBF7D0] border border-zinc-950 px-1.5 py-0.5 text-zinc-950">
                  <CheckCircle2 className="w-3 h-3" />
                  Linear Envelope
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-900 font-mono font-semibold bg-white border border-zinc-950 px-2 py-1">
              μ_est = (A_max − A_min) / (A_max + A_min) · BW_AM = 2 f_m
            </p>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums pt-1">
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Configured μ</div>
                <div className="text-zinc-950 font-bold">
                  {amValidation.configuredMu.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Measured μ (Envelope)</div>
                <div className="text-zinc-950 font-bold">
                  {amValidation.measuredMuFromEnvelope.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Envelope Extrema</div>
                <div className="text-zinc-900 font-semibold">
                  [{amValidation.envelopeMin.toFixed(3)}, {amValidation.envelopeMax.toFixed(3)}]
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Theory vs. 99% OBW</div>
                <div className="text-zinc-900 font-semibold">
                  {(amValidation.theoreticalBwHz / 1000).toFixed(1)} vs.{' '}
                  {(amValidation.simulatedObw99Hz / 1000).toFixed(2)} kHz
                </div>
              </div>
            </div>
          </div>

          {/* FM Carson's Rule Verification */}
          <div className="bg-[#F0F9FF] border-2 border-zinc-950 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-zinc-950">
                2. FM Carson&apos;s Rule Bandwidth Check
              </span>
              <span className="text-[11px] font-mono tabular-nums font-bold bg-[#38BDF8] border border-zinc-950 px-1.5 py-0.5 text-zinc-950">
                β = {fmValidation.modulationIndexBeta.toFixed(2)}
              </span>
            </div>
            <p className="text-[11px] text-zinc-900 font-mono font-semibold bg-white border border-zinc-950 px-2 py-1">
              BW_FM ≈ 2(Δf + f_m) · β = Δf / f_m
            </p>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums pt-1">
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Carson&apos;s Rule BW</div>
                <div className="text-zinc-950 font-bold">
                  {(fmValidation.carsonBwHz / 1000).toFixed(2)} kHz
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Simulated 99% OBW</div>
                <div className="text-zinc-950 font-bold">
                  {(fmValidation.simulatedObw99Hz / 1000).toFixed(2)} kHz
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Simulated -20 dB BW</div>
                <div className="text-zinc-900 font-semibold">
                  {(fmValidation.simulatedObw20dBHz / 1000).toFixed(2)} kHz
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-600 font-sans font-semibold">Δf / f_m Inputs</div>
                <div className="text-zinc-900 font-semibold">
                  {(fmValidation.fmDeviationHz / 1000).toFixed(1)} /{' '}
                  {(fmValidation.highestMessageFreqHz / 1000).toFixed(1)} kHz
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
