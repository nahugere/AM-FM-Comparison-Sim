import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface PlotTrace {
  label: string;
  color: string;
  x: Float64Array;
  y: Float64Array;
  lineWidth?: number;
  dashed?: boolean;
}

export interface PlotMarker {
  x: number;
  label: string;
  color: string;
}

export interface PlotHighlightBand {
  xStart: number;
  xEnd: number;
  color: string;
  label?: string;
}

interface EngineeringPlotProps {
  title: string;
  subtitle?: string;
  traces: PlotTrace[];
  xUnit: string;
  yUnit: string;
  xLabel: string;
  yLabel: string;
  defaultXRange?: [number, number];
  yBounds?: [number, number];
  markers?: PlotMarker[];
  highlightBands?: PlotHighlightBand[];
  zoomPresets?: { label: string; range: [number, number] }[];
  height?: number;
}

export function EngineeringPlot({
  title,
  subtitle,
  traces,
  xUnit,
  yUnit,
  xLabel,
  yLabel,
  defaultXRange,
  yBounds,
  markers,
  highlightBands,
  zoomPresets,
  height = 240,
}: EngineeringPlotProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fullXRange = useMemo<[number, number]>(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const tr of traces) {
      if (tr.x.length > 0) {
        if (tr.x[0] < minX) minX = tr.x[0];
        if (tr.x[tr.x.length - 1] > maxX) maxX = tr.x[tr.x.length - 1];
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || minX === maxX) {
      return [0, 1];
    }
    return [minX, maxX];
  }, [traces]);

  const initialRange = useMemo<[number, number]>(
    () => defaultXRange ?? fullXRange,
    [defaultXRange, fullXRange]
  );

  const [xRange, setXRange] = useState<[number, number]>(initialRange);
  const [hoverInfo, setHoverInfo] = useState<{
    xVal: number;
    values: { label: string; color: string; yVal: number }[];
    px: number;
    py: number;
  } | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; origRange: [number, number] }>({
    active: false,
    startX: 0,
    origRange: initialRange,
  });

  useEffect(() => {
    setXRange(defaultXRange ?? fullXRange);
  }, [defaultXRange?.[0], defaultXRange?.[1], fullXRange[0], fullXRange[1]]);

  const computeYRange = useCallback(
    (range: [number, number]): [number, number] => {
      if (yBounds) return yBounds;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const tr of traces) {
        for (let i = 0; i < tr.x.length; i++) {
          const xv = tr.x[i];
          if (xv < range[0] || xv > range[1]) continue;
          const yv = tr.y[i];
          if (Number.isFinite(yv)) {
            if (yv < minY) minY = yv;
            if (yv > maxY) maxY = yv;
          }
        }
      }
      if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return [-1, 1];
      if (Math.abs(maxY - minY) < 1e-9) {
        return [minY - 1, maxY + 1];
      }
      const pad = 0.12 * (maxY - minY);
      return [minY - pad, maxY + pad];
    },
    [traces, yBounds]
  );

  const padLeft = 58;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 34;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth;
    if (width <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Crisp pure white plot stage
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const plotW = Math.max(10, width - padLeft - padRight);
    const plotH = Math.max(10, height - padTop - padBottom);
    const [xMin, xMax] = xRange;
    const [yMin, yMax] = computeYRange(xRange);

    const xToPx = (x: number) => padLeft + ((x - xMin) / (xMax - xMin)) * plotW;
    const yToPx = (y: number) => padTop + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

    if (highlightBands) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(padLeft, padTop, plotW, plotH);
      ctx.clip();
      for (const band of highlightBands) {
        const px1 = xToPx(band.xStart);
        const px2 = xToPx(band.xEnd);
        ctx.fillStyle = band.color;
        ctx.fillRect(Math.min(px1, px2), padTop, Math.abs(px2 - px1), plotH);
      }
      ctx.restore();
    }

    // Crisp engineering grid lines
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 1;
    const xTicks = 6;
    const yTicks = 5;

    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#18181b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (let i = 0; i <= xTicks; i++) {
      const xv = xMin + (i / xTicks) * (xMax - xMin);
      const px = xToPx(xv);
      ctx.beginPath();
      ctx.moveTo(px, padTop);
      ctx.lineTo(px, padTop + plotH);
      ctx.stroke();
      const span = xMax - xMin;
      const decimals = span < 1 ? 2 : span < 10 ? 1 : 0;
      ctx.fillText(xv.toFixed(decimals), px, padTop + plotH + 6);
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yTicks; i++) {
      const yv = yMin + (i / yTicks) * (yMax - yMin);
      const py = yToPx(yv);
      ctx.beginPath();
      ctx.moveTo(padLeft, py);
      ctx.lineTo(padLeft + plotW, py);
      ctx.stroke();
      const span = yMax - yMin;
      const decimals = span < 0.5 ? 3 : span < 5 ? 2 : 1;
      ctx.fillText(yv.toFixed(decimals), padLeft - 6, py);
    }

    if (yMin < 0 && yMax > 0) {
      const zeroY = yToPx(0);
      ctx.strokeStyle = '#a1a1aa';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(padLeft, zeroY);
      ctx.lineTo(padLeft + plotW, zeroY);
      ctx.stroke();
    }

    if (markers) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(padLeft, padTop, plotW, plotH);
      ctx.clip();
      for (const m of markers) {
        if (m.x < xMin || m.x > xMax) continue;
        const px = xToPx(m.x);
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(px, padTop);
        ctx.lineTo(px, padTop + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = m.color;
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(m.label, Math.min(px + 4, padLeft + plotW - 60), padTop + 4);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, plotW, plotH);
    ctx.clip();

    for (const tr of traces) {
      if (tr.x.length === 0) continue;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.lineWidth ?? 1.8;
      ctx.setLineDash(tr.dashed ? [5, 4] : []);

      let lo = 0;
      let hi = tr.x.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tr.x[mid] < xMin) lo = mid + 1;
        else hi = mid;
      }
      const startIdx = Math.max(0, lo - 1);

      lo = startIdx;
      hi = tr.x.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (tr.x[mid] > xMax) hi = mid - 1;
        else lo = mid;
      }
      const endIdx = Math.min(tr.x.length - 1, lo + 1);
      const visibleCount = endIdx - startIdx + 1;

      ctx.beginPath();
      if (visibleCount <= plotW * 2) {
        for (let i = startIdx; i <= endIdx; i++) {
          const px = xToPx(tr.x[i]);
          const py = yToPx(tr.y[i]);
          if (i === startIdx) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else {
        const numBuckets = Math.max(1, Math.floor(plotW));
        let first = true;
        for (let b = 0; b < numBuckets; b++) {
          const bStart = startIdx + Math.floor((b * visibleCount) / numBuckets);
          const bEnd = Math.min(
            endIdx,
            startIdx + Math.floor(((b + 1) * visibleCount) / numBuckets)
          );
          let bMin = Infinity;
          let bMax = -Infinity;
          for (let i = bStart; i <= bEnd; i++) {
            const v = tr.y[i];
            if (v < bMin) bMin = v;
            if (v > bMax) bMax = v;
          }
          const px = padLeft + b;
          const pyMax = yToPx(bMax);
          const pyMin = yToPx(bMin);
          if (first) {
            ctx.moveTo(px, pyMax);
            first = false;
          } else {
            ctx.lineTo(px, pyMax);
          }
          ctx.lineTo(px, pyMin);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Heavy Neubrutalist plot border
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2;
    ctx.strokeRect(padLeft, padTop, plotW, plotH);

    // Axis labels
    ctx.fillStyle = '#09090b';
    ctx.font = '600 11px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, padLeft + plotW, height - 3);

    ctx.save();
    ctx.translate(13, padTop + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();

    if (hoverInfo) {
      const { px } = hoverInfo;
      if (px >= padLeft && px <= padLeft + plotW) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(px, padTop);
        ctx.lineTo(px, padTop + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }, [xRange, traces, computeYRange, height, markers, highlightBands, xLabel, yLabel, hoverInfo]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(container);
    return () => ro.disconnect();
  }, [draw]);

  const zoomBy = (factor: number, centerFrac = 0.5) => {
    const [x0, x1] = xRange;
    const span = x1 - x0;
    const fullSpan = fullXRange[1] - fullXRange[0];
    const nextSpan = Math.min(fullSpan, Math.max(fullSpan * 0.004, span * factor));
    const center = x0 + centerFrac * span;
    let next0 = center - centerFrac * nextSpan;
    let next1 = next0 + nextSpan;
    if (next0 < fullXRange[0]) {
      next0 = fullXRange[0];
      next1 = next0 + nextSpan;
    }
    if (next1 > fullXRange[1]) {
      next1 = fullXRange[1];
      next0 = Math.max(fullXRange[0], next1 - nextSpan);
    }
    setXRange([next0, next1]);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const plotW = Math.max(10, rect.width - padLeft - padRight);
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left - padLeft) / plotW));
    const factor = e.deltaY < 0 ? 0.78 : 1.28;
    zoomBy(factor, frac);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      origRange: xRange,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const plotW = Math.max(10, rect.width - padLeft - padRight);
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const [o0, o1] = dragRef.current.origRange;
      const span = o1 - o0;
      const shift = (-dx / plotW) * span;
      let n0 = o0 + shift;
      let n1 = o1 + shift;
      if (n0 < fullXRange[0]) {
        n0 = fullXRange[0];
        n1 = n0 + span;
      }
      if (n1 > fullXRange[1]) {
        n1 = fullXRange[1];
        n0 = n1 - span;
      }
      setXRange([n0, n1]);
      return;
    }

    if (px < padLeft || px > padLeft + plotW) {
      setHoverInfo(null);
      return;
    }

    const xVal = xRange[0] + ((px - padLeft) / plotW) * (xRange[1] - xRange[0]);
    const values: { label: string; color: string; yVal: number }[] = [];
    for (const tr of traces) {
      if (tr.x.length === 0) continue;
      let lo = 0;
      let hi = tr.x.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tr.x[mid] < xVal) lo = mid + 1;
        else hi = mid;
      }
      values.push({ label: tr.label, color: tr.color, yVal: tr.y[lo] });
    }
    setHoverInfo({ xVal, values, px, py });
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div className="nb-card p-4 print-break-inside-avoid">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
        <div>
          <h4 className="text-sm font-bold text-zinc-950">{title}</h4>
          {subtitle && <p className="text-xs text-zinc-600 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 no-print">
          {zoomPresets &&
            zoomPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setXRange(preset.range)}
                className="nb-btn px-2 py-1 text-xs font-mono font-semibold bg-[#F4F1EA] hover:bg-[#FACC15] text-zinc-950 whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          <button
            type="button"
            onClick={() => zoomBy(0.65)}
            title="Zoom in"
            className="nb-btn p-1.5 bg-white hover:bg-[#38BDF8] text-zinc-950"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.5)}
            title="Zoom out"
            className="nb-btn p-1.5 bg-white hover:bg-[#38BDF8] text-zinc-950"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setXRange(fullXRange)}
            title="Reset zoom"
            className="nb-btn inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold bg-white hover:bg-[#FACC15] text-zinc-950 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Full</span>
          </button>
        </div>
      </div>

      {/* Legend & Live Cursor Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {traces.map((tr) => (
            <span key={tr.label} className="inline-flex items-center gap-1.5 font-medium text-zinc-900">
              <span
                className="inline-block w-3.5 h-1"
                style={{
                  backgroundColor: tr.dashed ? 'transparent' : tr.color,
                  borderTop: tr.dashed ? `2px dashed ${tr.color}` : undefined,
                }}
              />
              <span>{tr.label}</span>
            </span>
          ))}
        </div>
        {hoverInfo && (
          <div className="font-mono tabular-nums text-xs font-semibold text-zinc-950 flex flex-wrap items-center gap-3 bg-[#FEF08A] px-2.5 py-0.5 border-2 border-zinc-950">
            <span>
              {hoverInfo.xVal.toFixed(2)} {xUnit}
            </span>
            {hoverInfo.values.map((v) => (
              <span key={v.label} style={{ color: v.color }}>
                {v.label}: {v.yVal.toFixed(3)} {yUnit}
              </span>
            ))}
          </div>
        )}
      </div>

      <div ref={containerRef} className="relative w-full select-none">
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            handleMouseUp();
            setHoverInfo(null);
          }}
          onDoubleClick={() => setXRange(fullXRange)}
          className="block w-full cursor-crosshair"
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-zinc-600 no-print">
        <span>Scroll to zoom · Drag to pan · Double-click to reset</span>
        <span className="font-mono tabular-nums text-zinc-900">
          View: {xRange[0].toFixed(2)} – {xRange[1].toFixed(2)} {xUnit}
        </span>
      </div>
    </div>
  );
}
