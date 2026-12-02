import { SimulationOutput, SimulationParams, ThresholdSweepResult } from '../dsp/types';

export function exportSimulationCsv(
  params: SimulationParams,
  output: SimulationOutput,
  sweep: ThresholdSweepResult | null
): void {
  const lines: string[] = [];

  lines.push('AM/FM Radio Communication Simulator - Experimental Report');
  lines.push(`Generated At,${new Date().toISOString()}`);
  lines.push('');

  lines.push('Configuration Parameters');
  lines.push('Parameter,Value,Unit');
  lines.push(`Mode,${params.mode},-`);
  lines.push(`Scenario,${params.scenario},-`);
  lines.push(`Sampling Frequency,${params.fsHz},Hz`);
  lines.push(`Duration,${params.durationMs},ms`);
  lines.push(`Carrier Frequency,${params.fcHz},Hz`);
  lines.push(`AM Modulation Index (mu),${params.amModIndex},-`);
  lines.push(`FM Frequency Deviation (delta_f),${params.fmDeviationHz},Hz`);
  lines.push(`Channel Noise Level,${params.noiseFree ? 'Noise-Free' : params.noiseLevelDb},dB`);
  lines.push(`Signal Attenuation,${params.attenuationDb},dB`);
  lines.push(`LPF Cutoff Frequency,${params.lpfCutoffHz},Hz`);
  lines.push(`Filter Order,${params.filterOrder},-`);
  lines.push(`Receiver Gain,${params.rxGainDb},dB`);
  lines.push('');

  lines.push('AM vs FM Performance Comparison');
  lines.push(
    'Modulation,Rx BPF BW (Hz),Input SNR Channel (dB),Input SNR In-Band (dB),Output SNR (dB),MSE,RMSE,NRMSE (%),Alignment Lag (samples),Theoretical BW (Hz),Simulated OBW 99% (Hz),Simulated OBW -20dB (Hz)'
  );
  for (const m of [output.am.metrics, output.fm.metrics]) {
    lines.push(
      [
        m.method,
        m.rxBandwidthUsedHz,
        m.inputSnrChannelDb.toFixed(4),
        m.inputSnrInBandDb.toFixed(4),
        m.outputSnrDb.toFixed(4),
        m.mse.toExponential(6),
        m.rmse.toFixed(6),
        m.nrmsePercent.toFixed(4),
        m.alignmentLagSamples,
        m.theoreticalBwHz.toFixed(2),
        m.simulatedObw99Hz.toFixed(2),
        m.simulatedObw20dBHz.toFixed(2),
      ].join(',')
    );
  }
  lines.push('');

  lines.push('Theoretical Validation');
  lines.push(
    `AM Modulation Index (Configured vs Measured),${output.amValidation.configuredMu.toFixed(4)},${output.amValidation.measuredMuFromEnvelope.toFixed(4)}`
  );
  lines.push(
    `FM Carson Bandwidth vs Simulated 99% OBW (Hz),${output.fmValidation.carsonBwHz.toFixed(2)},${output.fmValidation.simulatedObw99Hz.toFixed(2)}`
  );
  lines.push('');

  if (sweep && sweep.points.length > 0) {
    lines.push('FM Threshold Sweep');
    lines.push(
      `Estimated Threshold Input SNR (dB),${sweep.estimatedThresholdInputSnrDb ?? 'Not detected'}`
    );
    lines.push(
      'Channel Input SNR (dB),FM In-Band SNR (dB),FM Output SNR (dB),FM NRMSE (%),AM Output SNR (dB),AM NRMSE (%)'
    );
    for (const pt of sweep.points) {
      lines.push(
        [
          pt.channelInputSnrDb,
          pt.fmInBandSnrDb,
          pt.fmOutputSnrDb,
          pt.fmNrmsePercent,
          pt.amOutputSnrDb,
          pt.amNrmsePercent,
        ].join(',')
      );
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `am_fm_simulation_${params.scenario.toLowerCase()}_${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
