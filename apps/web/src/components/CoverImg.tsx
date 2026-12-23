"use client";
import { type ReactNode, useState } from "react";

/** A group cover that falls back (to the emoji tile) when the image fails: deleted file, offline (hunt #98). */
export function CoverImg({ src, className, fallback }: { src: string; className: string; fallback: ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (broken === src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable
  return <img src={src} alt="" data-testid="group-cover-thumb" onError={() => setBroken(src)} className={className} />;
}
