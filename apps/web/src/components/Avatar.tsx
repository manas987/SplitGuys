import { avatarTint, initials } from "../lib/format";
import { cn } from "../lib/cn";

type U = { id: string; name: string };
const SIZES = { 24: "size-6 text-[10px]", 32: "size-8 text-[12px]", 40: "size-10 text-[14px]", 56: "size-14 text-[18px]", 88: "size-[88px] text-[28px]" };
type Size = keyof typeof SIZES;

export function Avatar({ user, size = 40, className }: { user: U; size?: Size; className?: string }) {
  return (
    <span
      data-avatar
      title={user.name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#141413]", SIZES[size], className)}
      style={{ background: avatarTint(user.id) }}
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
        <span className="-ml-2 inline-flex h-6 items-center rounded-full bg-bg-subtle px-2 text-[11px] font-semibold text-muted ring-2 ring-surface">
          +{extra}
        </span>
      )}
    </span>
  );
}

const GROUP_TINTS: Record<string, string> = { home: "#E8EEDB", trip: "#F6E3D3", couple: "#F1E1EC", other: "#E1E7F5" };
const GROUP_EMOJI: Record<string, string> = { home: "🏠", trip: "✈️", couple: "♥", other: "◆" };

/** Groups are rounded squares so they read differently from people. */
export function GroupTile({ type, size = 40 }: { type: string; size?: 32 | 40 | 56 }) {
  const s = size === 56 ? "size-14 text-2xl rounded-[14px]" : size === 40 ? "size-10 text-lg rounded-md" : "size-8 text-sm rounded-[10px]";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center text-[#141413]", s)} style={{ background: GROUP_TINTS[type] ?? GROUP_TINTS.other }}>
      {GROUP_EMOJI[type] ?? GROUP_EMOJI.other}
    </span>
  );
}
