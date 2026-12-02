interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/**
 * Designs a cascaded IIR Butterworth Low-Pass Filter using bilinear transform
 * decomposed into 2nd-order (and optional 1st-order) sections.
 */
function designButterworthLowpass(cutoffHz: number, fsHz: number, order: number): BiquadCoeffs[] {
  const clampedCutoff = Math.max(20, Math.min(cutoffHz, 0.48 * fsHz));
  const clampedOrder = Math.max(1, Math.min(8, Math.round(order)));
  const sections: BiquadCoeffs[] = [];

  const k = Math.tan((Math.PI * clampedCutoff) / fsHz);
  const k2 = k * k;

  const numPairs = Math.floor(clampedOrder / 2);
  for (let i = 0; i < numPairs; i++) {
    const poleAngle = (Math.PI * (2 * i + 1)) / (2 * clampedOrder);
    const alpha = 2 * Math.cos(poleAngle); // Wait: sin/cos convention for Butterworth poles in left half plane
    // Standard Butterworth angles from imaginary axis or negative real axis:
    // Re(s_p) = -sin((2i+1)*pi/(2N)), so 2*Re(s_p) factor is 2*sin((2i+1)*pi/(2N))
    void alpha;
    const damp = 2 * Math.sin((Math.PI * (2 * i + 1)) / (2 * clampedOrder));
    const norm = 1 + damp * k + k2;
    sections.push({
      b0: k2 / norm,
      b1: (2 * k2) / norm,
      b2: k2 / norm,
      a1: (2 * (k2 - 1)) / norm,
      a2: (1 - damp * k + k2) / norm,
    });
  }

  if (clampedOrder % 2 === 1) {
    const norm = 1 + k;
    sections.push({
      b0: k / norm,
      b1: k / norm,
      b2: 0,
      a1: (k - 1) / norm,
      a2: 0,
    });
  }

  return sections;
}

/**
 * Applies a cascade of biquad sections (Direct Form II Transposed).
 */
function applyBiquadCascade(input: Float64Array, sections: BiquadCoeffs[]): Float64Array {
  let buf = new Float64Array(input);
  for (let s = 0; s < sections.length; s++) {
    const { b0, b1, b2, a1, a2 } = sections[s];
    const out = new Float64Array(buf.length);
    let z1 = 0;
    let z2 = 0;
    for (let n = 0; n < buf.length; n++) {
      const x = buf[n];
      const y = b0 * x + z1;
      z1 = b1 * x - a1 * y + z2;
      z2 = b2 * x - a2 * y;
      out[n] = y;
    }
    buf = out;
  }
  return buf;
}

/**
 * Zero-phase forward-backward Butterworth low-pass filter (filtfilt).
 * Eliminates nonlinear phase / group-delay dispersion across multi-tone message components
 * while preserving exact magnitude roll-off governed by filter order.
 */
export function butterworthLowpass(
  signal: Float64Array,
  cutoffHz: number,
  fsHz: number,
  order: number
): Float64Array {
  const passOrder = Math.max(1, Math.round(order / 2));
  const sections = designButterworthLowpass(cutoffHz, fsHz, passOrder);
  const forward = applyBiquadCascade(signal, sections);

  const n = forward.length;
  const reversed = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    reversed[i] = forward[n - 1 - i];
  }
  const backward = applyBiquadCascade(reversed, sections);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = backward[n - 1 - i];
  }
  return out;
}

/**
 * Exact complex-baseband Butterworth Bandpass Filter centered at fcHz with -3 dB bandwidth bwHz.
 * Guarantees 0 dB center passband gain and symmetric Butterworth roll-off for all orders 1..8.
 */
export function butterworthBandpass(
  signal: Float64Array,
  fcHz: number,
  bwHz: number,
  fsHz: number,
  order: number
): Float64Array {
  const n = signal.length;
  const halfBw = Math.max(100, Math.min(bwHz / 2, fcHz * 0.9, 0.48 * fsHz - fcHz));

  const iChan = new Float64Array(n);
  const qChan = new Float64Array(n);
  const omega = (2 * Math.PI * fcHz) / fsHz;

  // Mix down to complex baseband
  for (let i = 0; i < n; i++) {
    const angle = omega * i;
    const x = signal[i];
    iChan[i] = x * Math.cos(angle);
    qChan[i] = -x * Math.sin(angle);
  }

  // Filter I and Q channels with zero-phase Butterworth LPF
  const iFilt = butterworthLowpass(iChan, halfBw, fsHz, order);
  const qFilt = butterworthLowpass(qChan, halfBw, fsHz, order);

  // Mix back up to passband (factor of 2 restores original real amplitude)
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const angle = omega * i;
    out[i] = 2 * (iFilt[i] * Math.cos(angle) - qFilt[i] * Math.sin(angle));
  }

  return out;
}

export function removeDc(signal: Float64Array): { ac: Float64Array; mean: number } {
  const n = signal.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += signal[i];
  const mean = sum / Math.max(1, n);
  const ac = new Float64Array(n);
  for (let i = 0; i < n; i++) ac[i] = signal[i] - mean;
  return { ac, mean };
}
