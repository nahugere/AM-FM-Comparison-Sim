import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';

interface Topic {
  id: string;
  title: string;
  equation: string;
  explanation: string;
}

const TOPICS: Topic[] = [
  {
    id: 'am',
    title: 'Amplitude Modulation (DSB-FC)',
    equation: 's_AM(t) = A_c [1 + μ m(t)] cos(2π f_c t)',
    explanation:
      'Amplitude modulation encodes the baseband message m(t) onto the instantaneous amplitude envelope of a high-frequency sinusoidal carrier. Conventional DSB-FC transmits a strong carrier component alongside upper and lower sidebands so a simple non-coherent envelope detector can recover the message.',
  },
  {
    id: 'fm',
    title: 'Frequency Modulation (FM)',
    equation: 's_FM(t) = A_c cos(2π f_c t + 2π k_f ∫ m(τ) dτ)',
    explanation:
      'Frequency modulation varies the instantaneous carrier frequency linearly with m(t) while maintaining a constant envelope A_c. Because the message resides in the phase derivative rather than the amplitude, FM trades wider RF bandwidth for stronger resistance to amplitude noise.',
  },
  {
    id: 'mod-index',
    title: 'Modulation Index (μ and β)',
    equation: 'μ = ΔA / A_c (AM)   |   β = Δf / f_m (FM)',
    explanation:
      'In AM, μ measures fractional carrier amplitude swing; exceeding μ = 1.0 causes envelope zero-crossings and phase reversals (overmodulation distortion). In FM, β is the ratio of peak frequency deviation Δf to the highest message frequency f_m; β < 0.5 yields narrowband FM, while β ≥ 1 produces wideband FM with multiple Bessel sidebands.',
  },
  {
    id: 'deviation',
    title: 'Peak Frequency Deviation (Δf)',
    equation: 'Δf = k_f · max|m(t)|',
    explanation:
      'Peak frequency deviation is the maximum excursion of instantaneous carrier frequency above or below f_c. Larger Δf increases the recovered signal power relative to demodulated phase noise (improving output SNR proportional to β² above threshold) at the cost of wider occupied RF bandwidth.',
  },
  {
    id: 'snr',
    title: 'Signal-to-Noise Ratio (SNR)',
    equation: 'SNR_dB = 10 log₁₀(P_signal / P_noise)',
    explanation:
      'SNR quantifies signal power relative to noise power in decibels. Input SNR can be measured across the full channel bandwidth or inside the receiver IF bandpass filter (which rejects out-of-band AWGN). Output SNR compares the original message power against the aligned reconstruction error power.',
  },
  {
    id: 'am-noise',
    title: 'Why AM Is Sensitive to Amplitude Noise',
    equation: 'r_AM(t) = A_c[1 + μ m(t)]cos(ω_c t) + n_I(t)cos(ω_c t) − n_Q(t)sin(ω_c t)',
    explanation:
      'Additive channel noise directly perturbs the in-phase envelope of the AM carrier. Because an envelope detector responds linearly to amplitude fluctuations above threshold, any in-band amplitude noise passes straight into the recovered audio without bandwidth-expansion processing gain, and a large fraction of transmitted power sits in the unmodulated carrier.',
  },
  {
    id: 'fm-immunity',
    title: 'Why FM Improves Noise Immunity',
    equation: 'S_n,out(f) ∝ (f / Δf)² N₀   (parabolic FM noise PSD)',
    explanation:
      'In an FM receiver, phase differentiation converts flat passband noise into a parabolic baseband noise spectrum that rises as f². Passing the discriminator output through the audio low-pass filter rejects high-frequency noise energy while larger Δf scales down the noise relative to the message.',
  },
  {
    id: 'threshold',
    title: 'The FM Threshold Effect',
    equation: 'SNR_IF < ~10–12 dB  ⇒  ±2π phase clicks',
    explanation:
      'FM noise advantage holds only when the carrier dominates noise inside the IF bandpass filter. When instantaneous noise peaks occasionally exceed the carrier phasor and encircle the origin, the unwrapped phase jumps by ±2π, producing sharp impulse spikes ("clicks") after differentiation and causing output SNR to collapse rapidly below the threshold knee.',
  },
  {
    id: 'carson',
    title: "Carson's Bandwidth Rule",
    equation: 'BW_FM ≈ 2(Δf + f_m) = 2 f_m (β + 1)',
    explanation:
      "Although FM theoretically generates infinitely many sidebands separated by harmonics of the message frequencies, higher-order Bessel sidebands decay rapidly outside ±(Δf + f_m). Carson's rule estimates the practical transmission bandwidth containing ~98% of total FM signal power.",
  },
];

export function EngineeringReference() {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    am: true,
    fm: true,
    threshold: true,
  });

  const toggle = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h3 className="text-base font-extrabold text-zinc-950">
          Communications Engineering Reference
        </h3>
        <p className="text-xs text-zinc-600 mt-0.5">
          Core modulation theory, noise mechanisms, and bandwidth relationships underlying this
          simulation.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {TOPICS.map((topic) => {
          const isOpen = !!openIds[topic.id];
          return (
            <div
              key={topic.id}
              className="border-2 border-zinc-950 bg-[#F4F1EA] p-3 flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => toggle(topic.id)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs font-extrabold text-zinc-950 hover:text-[#0284C7] transition-colors"
                >
                  <span>{topic.title}</span>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-zinc-950" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-zinc-950" />
                  )}
                </button>
                <div className="mt-2 font-mono text-[11px] font-semibold text-zinc-950 bg-white border-2 border-zinc-950 px-2 py-1 overflow-x-auto">
                  {topic.equation}
                </div>
                {isOpen && (
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-800">
                    {topic.explanation}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
