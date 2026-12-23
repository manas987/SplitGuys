import type { PublicUser } from "@repo/api-client";
import { held, queries, useApi, useFriends, useMe } from "@repo/api-client/react";
import { useQuery } from "@tanstack/react-query";

export type With = { groupId: string | null; friendIds: string[] };

/**
 * Who can be on the expense: the group's members, or me + the chosen friends. `onExpense` (editing) names
 * people on it who aren't friends, and in its group keeps members who have left, so editing never silently
 * drops them. Pass [] for onExpense once the group changes.
 */
export function peopleFor(me: PublicUser, w: With, friends: PublicUser[], members: PublicUser[] | undefined, onExpense: PublicUser[]): PublicUser[] {
  if (!w.groupId) return [me, ...w.friendIds.flatMap((id) => [...friends, ...onExpense].find((u) => u.id === id) ?? [])];
  const base = members ?? [];
  return [...base, ...onExpense.filter((u) => !base.some((p) => p.id === u.id))];
}

// `failed`: what the form needs couldn't load (offline and uncached, or the group is gone): show it, not a spinner (hunt #24).
type People = { me: PublicUser | undefined; people: PublicUser[]; ready: boolean; failed?: { error: Error; retry: () => void }; defaultCurrency: string; groupName?: string; left?: Set<string> };

export function usePeople(w: With, onExpense: PublicUser[] = []): People {
  const api = useApi();
  const me = useMe().data;
  const friends = useFriends();
  const group = held(useQuery({ ...queries.group(api, w.groupId ?? ""), enabled: !!w.groupId }));
  if (!me) return { me, people: [], ready: false, defaultCurrency: "USD" };
  const people = peopleFor(me, w, (friends.data ?? []).map((f) => f.user), group.data?.members, onExpense);
  if (w.groupId) {
    // People kept from the expense who are no longer members: the server refuses a save that still includes them.
    const left = new Set(people.filter((p) => group.data && !group.data.members.some((m) => m.id === p.id)).map((p) => p.id));
    const failed = !group.data && group.error ? { error: group.error, retry: () => void group.refetch() } : undefined;
    return { me, people, ready: !!group.data, failed, defaultCurrency: group.data?.defaultCurrency ?? me.defaultCurrency, groupName: group.data?.name, left };
  }
  const ready = !w.friendIds.length || !!friends.data || onExpense.length > 0;
  const failed = !ready && friends.error ? { error: friends.error, retry: () => void friends.refetch() } : undefined;
  return { me, people, ready, failed, defaultCurrency: me.defaultCurrency };
}
