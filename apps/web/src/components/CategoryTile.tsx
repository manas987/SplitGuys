import { CATEGORIES } from "@repo/core";
import { ArrowRightLeft, Car, Film, HeartPulse, House, Receipt, Utensils, Zap, type LucideIcon } from "lucide-react";
import { cn } from "../lib/cn";
import { tint as tintStyle } from "./Avatar";

const BY_GROUP: Record<string, [LucideIcon, string]> = {
  Entertainment: [Film, "#F1E1EC"],
  "Food and drink": [Utensils, "#F6E3D3"],
  Home: [House, "#E8EEDB"],
  Life: [HeartPulse, "#DDEFEA"],
  Transportation: [Car, "#E1E7F5"],
  Utilities: [Zap, "#EFE8D2"],
  Uncategorized: [Receipt, "#EFE8D2"],
};
const groupOf = new Map(CATEGORIES.map((c) => [c.id, c.group]));
/** Outside a grouped picker a bare "Other" says nothing, so it names its group: "Transportation · other". */
export const categoryLabel = (id: string) => {
  const c = CATEGORIES.find((x) => x.id === id);
  return !c ? "General" : c.label === "Other" ? `${c.group} · other` : c.label;
};

export function CategoryTile({ category, payment, size = 40, className }: { category: string; payment?: boolean; size?: 40 | 56; className?: string }) {
  const [Icon, tint] = payment ? [ArrowRightLeft, "#DDEFEA"] : (BY_GROUP[groupOf.get(category) ?? ""] ?? BY_GROUP.Uncategorized!);
  return (
    <span
      className={cn("tinted inline-flex shrink-0 items-center justify-center rounded-md", size === 56 ? "size-14" : "size-10", className)}
      style={tintStyle(tint)}
    >
      <Icon className={size === 56 ? "size-6" : "size-[18px]"} strokeWidth={1.75} />
    </span>
  );
}
