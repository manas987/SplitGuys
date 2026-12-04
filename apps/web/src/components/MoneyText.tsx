import { formatMoney } from "@repo/core";
import { cn } from "../lib/cn";

type Props = { minor: string | bigint; currency: string; abs?: boolean; signed?: boolean; className?: string };

export function MoneyText({ minor, currency, abs, signed, className }: Props) {
  let v = BigInt(minor);
  if (abs && v < 0n) v = -v;
  return <span className={cn("tabular-nums", className)}>{formatMoney(v, currency, { signed })}</span>;
}
