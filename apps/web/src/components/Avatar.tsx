import { initials } from "@repo/core";
import type { CSSProperties } from "react";
import { Users } from "lucide-react";
import { avatarTint } from "../lib/format";
import { cn } from "../lib/cn";

type U = { id: string; name: string };
/** Pastel fill via the `tinted` utility (dims to 18% in dark mode). */
export const tint = (color: string) => ({ "--tint": color }) as CSSProperties;
const SIZES = { 24: "size-6 text-[10px]", 32: "size-8 text-[12px]", 40: "size-10 text-[14px]", 56: "size-14 text-[18px]", 88: "size-[88px] text-[28px]" };
type Size = keyof typeof SIZES;

export function Avatar({ user, size = 40, className }: { user: U; size?: Size; className?: string }) {
  return (
    <span
      data-avatar
      title={user.name}
      className={cn("tinted inline-flex shrink-0 items-center justify-center rounded-full font-semibold", SIZES[size], className)}
      style={tint(avatarTint(user.id))}
    >
      {initials(user.name)}
    </span>
  );
}

export function AvatarStack({ users, size = 24 }: { users: U[]; size?: Size }) {
  const shown = users.slice(0, 4);
  const extra = users.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((u, i) => (
        <Avatar key={u.id} user={u} size={size} className={cn("ring-2 ring-surface", i > 0 && "-ml-2")} />
      ))}
      {extra > 0 && (
        <span className={cn("-ml-2 inline-flex shrink-0 items-center justify-center rounded-full bg-bg-subtle px-1.5 font-semibold text-muted ring-2 ring-surface", SIZES[size], "w-auto min-w-0")}
          style={{ minWidth: size }}>
          +{extra}
        </span>
      )}
    </span>
  );
}

const GROUP_TINTS: Record<string, string> = { home: "#E8EEDB", trip: "#F6E3D3", couple: "#F1E1EC", other: "#E1E7F5" };
const GROUP_EMOJI: Record<string, string> = { home: "🏠", trip: "✈️", couple: "♥" };

/** Groups are rounded squares so they read differently from people. */
/** `cover`: the group's photo URL (auth-checked same-origin API image); falls back to the type emoji. */
export function GroupTile({ type = "other", size = 40, cover }: { type?: string; size?: 32 | 40 | 56; cover?: string | null }) {
  const s = size === 56 ? "size-14 text-2xl rounded-[14px]" : size === 40 ? "size-10 text-lg rounded-md" : "size-8 text-sm rounded-[10px]";
  // eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable
  if (cover) return <img src={cover} alt="" data-testid="group-cover-thumb" className={cn("shrink-0 object-cover", s)} />;
  return (
    <span className={cn("tinted inline-flex shrink-0 items-center justify-center", s)} style={tint(GROUP_TINTS[type] ?? GROUP_TINTS.other!)}>
      {GROUP_EMOJI[type] ?? <Users className={size === 56 ? "size-6" : "size-[18px]"} strokeWidth={1.75} />}
    </span>
  );
}
