import { Info } from 'lucide-react';
import { useState } from 'react';

interface InfoTooltipProps {
  title: string;
  body: string;
}

export function InfoTooltip({ title, body }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center align-middle ml-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        aria-label={`Explain ${title}`}
        className="inline-flex items-center justify-center w-4 h-4 border border-zinc-950 bg-[#FACC15] text-zinc-950 hover:bg-[#38BDF8] focus-visible:outline-2 focus-visible:outline-zinc-950 transition-colors"
      >
        <Info className="w-3 h-3" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute z-40 left-0 top-6 w-72 p-3 bg-[#FFFDF7] border-2 border-zinc-950 shadow-[4px_4px_0px_0px_#09090b] text-left"
        >
          <div className="text-xs font-bold text-zinc-950 mb-1">{title}</div>
          <p className="text-xs leading-relaxed text-zinc-700 font-normal">{body}</p>
        </div>
      )}
    </span>
  );
}
