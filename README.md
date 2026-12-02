# AM/FM Radio Communication Simulator

An interactive undergraduate Electrical and Computer Engineering (ECE) simulation bench comparing **Amplitude Modulation (AM)** and **Frequency Modulation (FM)** for a regional public-information radio broadcasting system.

All waveforms, FFT spectra, channel noise realizations, filter responses, demodulation outputs, and numerical error metrics are computed directly in-browser from mathematical signal-processing algorithms.

---

## Screenshots

### Dashboard, Controls & Time-Domain Waveforms
![Dashboard and Time-Domain Waveforms](docs/screenshots/01-dashboard-waveforms.png)

### FFT Frequency Spectrum Analysis
![FFT Frequency Spectrum Analysis](docs/screenshots/02-frequency-spectra.png)

### Performance Comparison & Theoretical Validation
![Performance Comparison and Validation](docs/screenshots/03-comparison-validation.png)

### FM Threshold Investigation (SNR Sweep)
![FM Threshold Investigation](docs/screenshots/04-fm-threshold.png)

---

## Key Features

- **Composite Baseband Signal Generation**: Synthesizes normalized multi-tone message signals in the `3–5 kHz` band (default `3 kHz`, `4 kHz`, `5 kHz`, `f_s = 100 kHz`, `50 ms` duration, `f_c = 20 kHz`) with real-time Nyquist criterion validation and randomized message generation.
- **Conventional DSB-FC AM**: Implements $s_{\text{AM}}(t) = A_c[1 + \mu m(t)]\cos(2\pi f_c t)$ with adjustable modulation index $\mu$ (`0.1–1.3`, default `0.7`), overmodulation warning/limit enforcement ($\mu > 1.0$), and Hilbert analytic envelope detection with DC removal and post-detection filtering.
- **Phase-Integrated FM**: Implements $s_{\text{FM}}(t) = A_c\cos(2\pi f_c t + 2\pi k_f \int m(\tau)\,d\tau)$ with adjustable peak frequency deviation $\Delta f$ (default `5 kHz`, $\beta = \Delta f / f_m$), unwrapped instantaneous phase differentiation, carrier offset removal, and scaling.
- **AWGN Propagation Channel & Presets**: Box-Muller Gaussian noise generator with configurable path attenuation (dB), noise power (dB), noise-free mode, and three experimental scenarios (**Clean Channel**, **Moderate Noise**, **Weak Signal**).
- **Configurable Receiver Filtering**: Complex-baseband IIR Butterworth IF bandpass filter (auto-matched to signal bandwidth or manually tuned) and zero-phase Butterworth post-detection low-pass filter (`Order 2–8`), plus adjustable receiver front-end gain.
- **Interactive Oscilloscope & FFT Spectrum Analyzer**: High-DPI canvas plots with scroll-to-zoom, drag-to-pan, crosshair coordinate readouts, linear Amplitude / Power (dB) spectrum toggle, Rectangular / Hann windowing, and AM sideband / FM Carson's bandwidth markers.
- **FM Threshold Investigation**: Sweeps channel Input SNR (default `-5 dB` to `30 dB`), overlays AM envelope performance, and detects the FM threshold knee algorithmically from the simulated curve.
- **Reporting & Validation**: Side-by-side AM vs. FM metrics table (Channel & In-Band Input SNR, Output SNR, MSE, RMSE, NRMSE %, 99% Occupied Bandwidth), analytical verification checks, CSV export, and print-ready report styling.

---

## Tech Stack & Project Structure

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **DSP Engine (`src/dsp/`)**:
  - `fft.ts` — Radix-2 Cooley-Tukey & Bluestein exact $N$-point DFT, Hilbert analytic signal, and 99% / $-20\text{ dB}$ occupied bandwidth estimation
  - `signalGenerator.ts` — Multi-tone message synthesis, peak normalization, and Nyquist checks
  - `filters.ts` — Cascaded biquad IIR Butterworth low-pass (`filtfilt`) and complex-baseband bandpass filters
  - `modulator.ts` — DSB-FC AM and trapezoidal phase-integrated FM modulators
  - `channel.ts` — Seeded Box-Muller AWGN generator and path attenuation model
  - `demodulator.ts` — AM envelope detector and FM unwrapped-phase discriminator
  - `metrics.ts` — Cross-correlation alignment, SNR, MSE, RMSE, NRMSE, and AM/FM theoretical validation
  - `thresholdSweep.ts` — SNR sweep runner and asymptote-deviation threshold detector

---

## Installation & Local Setup

### Prerequisites

- **Node.js** `v18+` (recommended `v20+` or `v22+`)
- **npm** `v9+`

### 1. Clone the Repository

```bash
git clone <your-repository-url>
cd <repository-folder>
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Start the Development Server

```bash
npm run dev
```

The application runs on **`http://localhost:3000`** by default.

### 4. Production Build & Preview

```bash
# Type-check with TypeScript
npm run lint

# Build production bundle into dist/
npm run build

# Preview the production build locally
npm run preview
```

---

## Notes on Simulation Methodology

- **Metrics Alignment**: Output SNR, MSE, RMSE, and NRMSE(%) are computed over the steady-state interior of the `50 ms` window after cross-correlation alignment and gain scaling ($1 / (\mu \cdot \bar{e})$ for AM, $1 / \Delta f$ for FM).
- **Bandwidth Comparison**: Finite observation windows and discrete FFT spectral leakage cause slight differences between analytical bandwidths ($\text{BW}_{\text{AM}} = 2 f_m$, Carson's $\text{BW}_{\text{FM}} \approx 2(\Delta f + f_m)$) and simulated 99% occupied bandwidth estimates.
- **FM Threshold**: The detected threshold SNR is derived from the simulated sweep curve and depends on the FM modulation index $\beta$, receiver IF bandpass bandwidth, and post-detection LPF cutoff.
