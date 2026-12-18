import type { PublicUser } from "@repo/api-client";
import { queries, useApi, useFriends, useMe } from "@repo/api-client/react";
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

export function usePeople(w: With, onExpense: PublicUser[] = []): { me: PublicUser | undefined; people: PublicUser[]; ready: boolean; defaultCurrency: string; groupName?: string } {
  const api = useApi();
  const me = useMe().data;
  const friends = useFriends();
  const group = useQuery({ ...queries.group(api, w.groupId ?? ""), enabled: !!w.groupId });
  if (!me) return { me, people: [], ready: false, defaultCurrency: "USD" };
  const people = peopleFor(me, w, (friends.data ?? []).map((f) => f.user), group.data?.members, onExpense);
  if (w.groupId) {
    return { me, people, ready: !!group.data, defaultCurrency: group.data?.defaultCurrency ?? me.defaultCurrency, groupName: group.data?.name };
  }
  return { me, people, ready: !w.friendIds.length || !!friends.data || onExpense.length > 0, defaultCurrency: me.defaultCurrency };
}
