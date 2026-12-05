// Halftone landscape (design-system: auth + empty states only). Pure SVG: dot patterns over layered hills.
import { useId } from "react";
import { cn } from "../lib/cn";

type Props = { variant?: "dunes" | "meadow"; className?: string };

const PALETTES = {
  dunes: ["var(--art-far)", "var(--art-mid)", "var(--art-near)"],
  meadow: ["#b9c79a", "#7f9b5a", "#4f6b35"],
};

export function Landscape({ variant = "dunes", className }: Props) {
  const id = useId().replace(/:/g, "");
  const [far, mid, near] = PALETTES[variant];
  const dots = (key: string, color: string, r: number, gap: number) => (
    <pattern id={`${id}${key}`} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <circle cx={gap / 2} cy={gap / 2} r={r} fill={color} />
    </pattern>
  );
  // The sun is a halftone disc positioned in CSS, so the svg's `slice` crop can never cut it flat (audit #13).
  const sun = { backgroundImage: `radial-gradient(circle at center, ${mid} 1.6px, transparent 2px)`, backgroundSize: "6px 6px" };
  return (
    <div className={cn("relative overflow-hidden", className)} aria-hidden>
      <div className="absolute bottom-[56%] left-[70%] aspect-square h-[28%] rounded-full opacity-60" style={sun} />
      <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 block size-full">
        <defs>
          {dots("far", far!, 1.6, 5)}
          {dots("mid", mid!, 2, 4.5)}
          {dots("near", near!, 2.3, 4)}
        </defs>
        <path d="M0 250 C120 210 220 235 330 215 S560 190 660 222 S760 230 800 215 V400 H0Z" fill={`url(#${id}far)`} />
        <path d="M0 300 C90 262 210 286 320 268 S520 238 620 276 S740 292 800 270 V400 H0Z" fill={`url(#${id}mid)`} />
        <path d="M0 345 C140 318 260 340 400 322 S640 305 800 330 V400 H0Z" fill={`url(#${id}near)`} />
      </svg>
    </div>
  );
}
