// Halftone "landscape" as one SVG path of dots: two rolling hills, dot size grows with depth.
// Deterministic (no randomness) so it renders the same every time.
export function halftonePath(w: number, h: number, step = 9): string {
  const parts: string[] = [];
  for (let x = step / 2; x < w; x += step) {
    const far = h * (0.42 + 0.1 * Math.sin(x / 47) + 0.05 * Math.sin(x / 13));
    const near = h * (0.68 + 0.08 * Math.sin(x / 31 + 2));
    for (let y = step / 2; y < h; y += step) {
      const depth = y > near ? 0.5 + (y - near) / (h - near + 1) / 2 : y > far ? 0.22 + (y - far) / (near - far + 1) / 5 : 0;
      const r = (step / 2) * Math.min(depth, 0.95);
      if (r > 0.6) parts.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0`);
    }
  }
  return parts.join("");
}
