import { useState } from 'react';
import { ThresholdSweepResult } from '../dsp/types';

interface ThresholdChartProps {
  sweep: ThresholdSweepResult;
  showAmReference: boolean;
}

export function ThresholdChart({ sweep, showAmReference }: ThresholdChartProps) {
  const [metricView, setMetricView] = useState<'SNR' | 'NRMSE'>('SNR');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = sweep.points;
  if (points.length === 0) return null;

  const width = 760;
  const height = 310;
  const padLeft = 60;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 44;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xMin = points[0].channelInputSnrDb;
  const xMax = points[points.length - 1].channelInputSnrDb;

  const yValues: number[] = [];
  for (const p of points) {
    if (metricView === 'SNR') {
      yValues.push(p.fmOutputSnrDb);
      if (showAmReference) yValues.push(p.amOutputSnrDb);
    } else {
      yValues.push(Math.min(200, p.fmNrmsePercent));
      if (showAmReference) yValues.push(Math.min(200, p.amNrmsePercent));
    }
  }
  const rawMin = Math.min(...yValues);
  const rawMax = Math.max(...yValues);
  const yMin = metricView === 'SNR' ? Math.floor((rawMin - 2) / 5) * 5 : 0;
  const yMax =
    metricView === 'SNR'
      ? Math.ceil((rawMax + 3) / 5) * 5
      : Math.min(220, Math.ceil((rawMax + 10) / 20) * 20);

  const xToPx = (x: number) => padLeft + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  const yToPx = (y: number) => padTop + plotH - ((y - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const fmPath = points
    .map((p, i) => {
      const yVal = metricView === 'SNR' ? p.fmOutputSnrDb : Math.min(200, p.fmNrmsePercent);
      return `${i === 0 ? 'M' : 'L'} ${xToPx(p.channelInputSnrDb).toFixed(1)} ${yToPx(yVal).toFixed(1)}`;
    })
    .join(' ');

  const amPath = points
    .map((p, i) => {
      const yVal = metricView === 'SNR' ? p.amOutputSnrDb : Math.min(200, p.amNrmsePercent);
      return `${i === 0 ? 'M' : 'L'} ${xToPx(p.channelInputSnrDb).toFixed(1)} ${yToPx(yVal).toFixed(1)}`;
    })
    .join(' ');

  const threshX = sweep.estimatedThresholdInputSnrDb;
  const threshPx = threshX !== null ? xToPx(threshX) : null;
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="bg-white border-2 border-zinc-950 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h4 className="text-sm font-bold text-zinc-950">
            {metricView === 'SNR'
              ? 'Output SNR vs. Channel Input SNR (FM Threshold Characteristic)'
              : 'Normalized Distortion (NRMSE %) vs. Channel Input SNR'}
          </h4>
          <p className="text-xs text-zinc-600 mt-0.5 font-mono">
            β = {sweep.beta.toFixed(2)} · FM Rx BPF = {(sweep.rxBandwidthHz / 1000).toFixed(1)} kHz
          </p>
        </div>

        <div className="flex items-center border-2 border-zinc-950 bg-[#F4F1EA] no-print">
          <button
            type="button"
            onClick={() => setMetricView('SNR')}
            className={`px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              metricView === 'SNR'
                ? 'bg-[#FACC15] text-zinc-950'
                : 'text-zinc-700 hover:bg-white'
            }`}
          >
            Output SNR (dB)
          </button>
          <button
            type="button"
            onClick={() => setMetricView('NRMSE')}
            className={`px-3 py-1.5 text-xs font-bold border-l-2 border-zinc-950 transition-colors whitespace-nowrap shrink-0 ${
              metricView === 'NRMSE'
                ? 'bg-[#FACC15] text-zinc-950'
                : 'text-zinc-700 hover:bg-white'
            }`}
          >
            Distortion NRMSE (%)
          </button>
        </div>
      </div>

      {/* Hover HUD */}
      <div className="min-h-[28px] mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4 font-medium text-zinc-900">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-1 bg-[#0284C7]" />
            <span>FM Demodulator</span>
          </span>
          {showAmReference && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3.5 h-0.5 border-t-2 border-dashed border-[#EA580C]" />
              <span>AM Envelope Reference</span>
            </span>
          )}
          {threshX !== null && (
            <span className="inline-flex items-center gap-1.5 text-rose-800">
              <span className="inline-block w-3 h-3 bg-rose-200 border border-zinc-950" />
              <span>Below-Threshold Zone (Input SNR ≤ {threshX.toFixed(1)} dB)</span>
            </span>
          )}
        </div>

        {hovered && (
          <div className="font-mono tabular-nums text-xs font-semibold bg-[#FEF08A] border-2 border-zinc-950 px-2.5 py-0.5 text-zinc-950 flex flex-wrap gap-3">
            <span>In: {hovered.channelInputSnrDb.toFixed(1)} dB</span>
            <span>BPF: {hovered.fmInBandSnrDb.toFixed(1)} dB</span>
            <span className="text-[#0369A1]">FM Out: {hovered.fmOutputSnrDb.toFixed(2)} dB</span>
            {showAmReference && (
              <span className="text-[#C2410C]">AM Out: {hovered.amOutputSnrDb.toFixed(2)} dB</span>
            )}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none cursor-crosshair bg-white"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const svgX = ((e.clientX - rect.left) / rect.width) * width;
          const xVal = xMin + ((svgX - padLeft) / plotW) * (xMax - xMin);
          let best = 0;
          let bestDist = Infinity;
          for (let i = 0; i < points.length; i++) {
            const d = Math.abs(points[i].channelInputSnrDb - xVal);
            if (d < bestDist) {
              bestDist = d;
              best = i;
            }
          }
          setHoverIdx(best);
        }}
      >
        {threshPx !== null && threshPx > padLeft && (
          <rect
            x={padLeft}
            y={padTop}
            width={Math.min(plotW, threshPx - padLeft)}
            height={plotH}
            fill="rgba(251, 113, 133, 0.16)"
          />
        )}

        {Array.from({ length: 6 }).map((_, i) => {
          const yVal = yMin + (i / 5) * (yMax - yMin);
          const py = yToPx(yVal);
          return (
            <g key={`y-${i}`}>
              <line x1={padLeft} y1={py} x2={padLeft + plotW} y2={py} stroke="#e4e4e7" strokeWidth={1} />
              <text
                x={padLeft - 8}
                y={py + 4}
                textAnchor="end"
                className="fill-zinc-900 text-[11px] font-mono font-semibold"
              >
                {yVal.toFixed(0)}
              </text>
            </g>
          );
        })}

        {Array.from({ length: 8 }).map((_, i) => {
          const xVal = xMin + (i / 7) * (xMax - xMin);
          const px = xToPx(xVal);
          return (
            <g key={`x-${i}`}>
              <line x1={px} y1={padTop} x2={px} y2={padTop + plotH} stroke="#e4e4e7" strokeWidth={1} />
              <text
                x={px}
                y={padTop + plotH + 16}
                textAnchor="middle"
                className="fill-zinc-900 text-[11px] font-mono font-semibold"
              >
                {xVal.toFixed(0)}
              </text>
            </g>
          );
        })}

        {threshPx !== null && (
          <g>
            <line
              x1={threshPx}
              y1={padTop}
              x2={threshPx}
              y2={padTop + plotH}
              stroke="#be123c"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
            <text
              x={Math.min(threshPx + 6, padLeft + plotW - 148)}
              y={padTop + 15}
              className="fill-rose-800 text-[11px] font-mono font-bold"
            >
              Est. Threshold ≈ {threshX?.toFixed(1)} dB
            </text>
          </g>
        )}

        {showAmReference && (
          <path
            d={amPath}
            fill="none"
            stroke="#EA580C"
            strokeWidth={2.2}
            strokeDasharray="6 4"
          />
        )}
        <path d={fmPath} fill="none" stroke="#0284C7" strokeWidth={2.8} />

        {points.map((p, i) => {
          const cx = xToPx(p.channelInputSnrDb);
          const cy = yToPx(
            metricView === 'SNR' ? p.fmOutputSnrDb : Math.min(200, p.fmNrmsePercent)
          );
          const isHovered = hoverIdx === i;
          return (
            <rect
              key={p.channelInputSnrDb}
              x={cx - (isHovered ? 4 : 2.5)}
              y={cy - (isHovered ? 4 : 2.5)}
              width={isHovered ? 8 : 5}
              height={isHovered ? 8 : 5}
              fill={isHovered ? '#FACC15' : '#0284C7'}
              stroke="#09090b"
              strokeWidth={isHovered ? 1.5 : 1}
            />
          );
        })}

        {hovered && (
          <line
            x1={xToPx(hovered.channelInputSnrDb)}
            y1={padTop}
            x2={xToPx(hovered.channelInputSnrDb)}
            y2={padTop + plotH}
            stroke="#09090b"
            strokeWidth={1.25}
          />
        )}

        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#09090b"
          strokeWidth={2}
        />

        <text
          x={padLeft + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          className="fill-zinc-950 text-[11px] font-sans font-bold"
        >
          Channel Input SNR (dB)
        </text>
        <text
          x={14}
          y={padTop + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padTop + plotH / 2})`}
          className="fill-zinc-950 text-[11px] font-sans font-bold"
        >
          {metricView === 'SNR' ? 'Recovered Output SNR (dB)' : 'Recovered NRMSE (%)'}
        </text>
      </svg>
    </div>
  );
}
