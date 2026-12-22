// Dashed drop zone around a native file input. Client-side checks only mirror the server (≤4 MB, jpeg/png/webp).
import { MAX_RECEIPT_BYTES } from "@repo/validator";
import { ImageUp } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/cn";

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const RECEIPT_MAX = MAX_RECEIPT_BYTES;

export function receiptProblem(file: File): string | null {
  if (!RECEIPT_TYPES.includes(file.type)) return "Use a JPEG, PNG or WebP image.";
  if (file.size > RECEIPT_MAX) return "Images must be 4 MB or smaller.";
  return null;
}

type Props = { onFile: (f: File) => void; busy?: boolean; label?: string; fileName?: string | null; compact?: boolean };

export function ReceiptUploader({ onFile, busy, label = "Add a receipt", fileName, compact }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const take = (f: File | undefined) => {
    if (!f) return;
    const p = receiptProblem(f);
    setError(p);
    if (!p) onFile(f);
  };
  return (
    <div>
      <label
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), setOver(false), take(e.dataTransfer.files[0]))}
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-border-strong px-4 text-[14px] text-muted transition hover:bg-bg-subtle focus-within:ring-2 focus-within:ring-ink",
          compact ? "h-12" : "h-20 justify-center",
          over && "border-accent bg-bg-subtle",
          busy && "pointer-events-none opacity-60",
        )}
      >
        <ImageUp className="size-5 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{busy ? "Uploading…" : (fileName ?? label)}</span>
        <input
          data-testid="receipt-input"
          type="file"
          accept={RECEIPT_TYPES.join(",")}
          className="sr-only"
          onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ""))}
        />
      </label>
      {error && <p className="mt-1 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
