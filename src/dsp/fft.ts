import { SpectrumData, WindowType } from './types';

function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * In-place iterative Radix-2 Cooley-Tukey FFT.
 * `re` and `im` must have identical power-of-2 length.
 */
export function radix2Fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(ang);
    const wLenIm = Math.sin(ang);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const idx1 = i + j;
        const idx2 = idx1 + half;
        const uRe = re[idx1];
        const uIm = im[idx1];
        const vRe = re[idx2] * wRe - im[idx2] * wIm;
        const vIm = re[idx2] * wIm + im[idx2] * wRe;

        re[idx1] = uRe + vRe;
        im[idx1] = uIm + vIm;
        re[idx2] = uRe - vRe;
        im[idx2] = uIm - vIm;

        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

/**
 * Exact N-point DFT via Bluestein's chirp-z algorithm (O(N log N) for arbitrary N).
 * Preserves exact frequency grid f_k = k * fs / N without artificial zero-padding sidelobes.
 */
export function dftExact(
  inputRe: Float64Array,
  inputIm?: Float64Array,
  inverse = false
): { re: Float64Array; im: Float64Array } {
  const n = inputRe.length;
  if ((n & (n - 1)) === 0) {
    const re = new Float64Array(inputRe);
    const im = inputIm ? new Float64Array(inputIm) : new Float64Array(n);
    radix2Fft(re, im, inverse);
    return { re, im };
  }

  const m = nextPowerOf2(2 * n - 1);
  const sign = inverse ? 1 : -1;

  const cosTable = new Float64Array(n);
  const sinTable = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const angle = (sign * Math.PI * ((k * k) % (2 * n))) / n;
    cosTable[k] = Math.cos(angle);
    sinTable[k] = Math.sin(angle);
  }

  const aRe = new Float64Array(m);
  const aIm = new Float64Array(m);
  const bRe = new Float64Array(m);
  const bIm = new Float64Array(m);

  for (let k = 0; k < n; k++) {
    const xRe = inputRe[k];
    const xIm = inputIm ? inputIm[k] : 0;
    aRe[k] = xRe * cosTable[k] - xIm * sinTable[k];
    aIm[k] = xRe * sinTable[k] + xIm * cosTable[k];
  }

  bRe[0] = cosTable[0];
  bIm[0] = -sinTable[0];
  for (let k = 1; k < n; k++) {
    bRe[k] = cosTable[k];
    bIm[k] = -sinTable[k];
    bRe[m - k] = cosTable[k];
    bIm[m - k] = -sinTable[k];
  }

  radix2Fft(aRe, aIm, false);
  radix2Fft(bRe, bIm, false);

  const cRe = new Float64Array(m);
  const cIm = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    cRe[i] = aRe[i] * bRe[i] - aIm[i] * bIm[i];
    cIm[i] = aRe[i] * bIm[i] + aIm[i] * bRe[i];
  }

  radix2Fft(cRe, cIm, true);

  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  const scale = inverse ? 1 / n : 1;

  for (let k = 0; k < n; k++) {
    const r = cRe[k] * cosTable[k] - cIm[k] * sinTable[k];
    const im = cRe[k] * sinTable[k] + cIm[k] * cosTable[k];
    outRe[k] = r * scale;
    outIm[k] = im * scale;
  }

  return { re: outRe, im: outIm };
}

/**
 * Compute single-sided amplitude and power spectrum using exact N-point DFT.
 */
export function computeSpectrum(
  signal: Float64Array,
  fsHz: number,
  windowType: WindowType = 'RECTANGULAR'
): SpectrumData {
  const n = signal.length;
  const windowed = new Float64Array(n);

  let coherentGain = 1.0;
  if (windowType === 'HANN') {
    let winSum = 0;
    for (let i = 0; i < n; i++) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
      windowed[i] = signal[i] * w;
      winSum += w;
    }
    coherentGain = winSum / n;
  } else {
    windowed.set(signal);
  }

  const { re, im } = dftExact(windowed);
  const numBins = Math.floor(n / 2) + 1;
  const freqsHz = new Float64Array(numBins);
  const amplitude = new Float64Array(numBins);
  const powerDb = new Float64Array(numBins);

  let totalPower = 0;
  let peakFreqHz = 0;
  let peakAmp = -1;

  for (let k = 0; k < numBins; k++) {
    const freq = (k * fsHz) / n;
    freqsHz[k] = freq;

    const mag = Math.hypot(re[k], im[k]);
    const scaleFactor = k === 0 || (n % 2 === 0 && k === n / 2) ? 1 : 2;
    const amp = (scaleFactor * mag) / (n * coherentGain);
    amplitude[k] = amp;

    // Single-sided bin power (RMS^2): for sinusoid of peak A, power = A^2 / 2; for DC/Nyquist, A^2
    const binPower =
      k === 0 || (n % 2 === 0 && k === n / 2) ? amp * amp : 0.5 * amp * amp;
    totalPower += binPower;
    powerDb[k] = 10 * Math.log10(Math.max(binPower, 1e-18));

    if (k > 0 && amp > peakAmp) {
      peakAmp = amp;
      peakFreqHz = freq;
    }
  }

  return {
    freqsHz,
    amplitude,
    powerDb,
    totalPower,
    peakFreqHz,
    peakAmp: Math.max(peakAmp, 0),
  };
}

/**
 * Compute analytic signal z(t) = x(t) + j * H{x(t)} via exact DFT Hilbert transform.
 */
export function analyticSignal(signal: Float64Array): {
  re: Float64Array;
  im: Float64Array;
} {
  const n = signal.length;
  const { re: specRe, im: specIm } = dftExact(signal);

  const half = Math.floor(n / 2);
  // Multiply positive frequencies (1 .. half-1) by 2, zero out negative frequencies
  for (let k = 1; k < half; k++) {
    specRe[k] *= 2;
    specIm[k] *= 2;
  }
  if (n % 2 === 1) {
    specRe[half] *= 2;
    specIm[half] *= 2;
  }
  for (let k = half + 1; k < n; k++) {
    specRe[k] = 0;
    specIm[k] = 0;
  }

  return dftExact(specRe, specIm, true);
}

/**
 * Estimate 99% Occupied Bandwidth (OBW) and -20 dB bandwidth from a single-sided spectrum.
 * Uses symmetric cumulative power bounds (0.5% to 99.5% of total spectral power).
 */
export function estimateOccupiedBandwidth(
  spectrum: SpectrumData,
  excludeDcHz = 200
): { obw99Hz: number; obw20dBHz: number } {
  const { freqsHz, amplitude, totalPower, peakAmp } = spectrum;
  const n = freqsHz.length;

  let passbandPower = 0;
  const binPowers = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    if (freqsHz[k] < excludeDcHz) continue;
    const p = 0.5 * amplitude[k] * amplitude[k];
    binPowers[k] = p;
    passbandPower += p;
  }

  if (passbandPower <= 1e-18) {
    return { obw99Hz: 0, obw20dBHz: 0 };
  }

  const lowTarget = 0.005 * passbandPower;
  const highTarget = 0.995 * passbandPower;

  let cum = 0;
  let fLow = freqsHz[0];
  let fHigh = freqsHz[n - 1];
  let foundLow = false;

  for (let k = 0; k < n; k++) {
    cum += binPowers[k];
    if (!foundLow && cum >= lowTarget) {
      fLow = freqsHz[k];
      foundLow = true;
    }
    if (cum >= highTarget) {
      fHigh = freqsHz[k];
      break;
    }
  }

  // -20 dB bandwidth relative to peak spectral component
  const threshAmp = peakAmp * 0.1; // -20 dB in voltage = 0.1 * peak
  let f20Low = fHigh;
  let f20High = fLow;
  for (let k = 0; k < n; k++) {
    if (freqsHz[k] < excludeDcHz) continue;
    if (amplitude[k] >= threshAmp) {
      if (freqsHz[k] < f20Low) f20Low = freqsHz[k];
      if (freqsHz[k] > f20High) f20High = freqsHz[k];
    }
  }

  return {
    obw99Hz: Math.max(0, fHigh - fLow),
    obw20dBHz: Math.max(0, f20High - f20Low),
  };
}
