import type { PublicUser } from "@repo/api-client";
import { queries, useApi, useFriends, useMe } from "@repo/api-client/react";
import { useQuery } from "@tanstack/react-query";

export type With = { groupId: string | null; friendIds: string[] };

// Who can be on the expense: the group's members, or me + the chosen friends.
export function usePeople(w: With): { me: PublicUser | undefined; people: PublicUser[]; ready: boolean; defaultCurrency: string; groupName?: string } {
  const api = useApi();
  const me = useMe().data;
  const friends = useFriends();
  const group = useQuery({ ...queries.group(api, w.groupId ?? ""), enabled: !!w.groupId });
  if (!me) return { me, people: [], ready: false, defaultCurrency: "USD" };
  if (w.groupId) {
    return { me, people: group.data?.members ?? [], ready: !!group.data, defaultCurrency: group.data?.defaultCurrency ?? me.defaultCurrency, groupName: group.data?.name };
  }
  const chosen = (friends.data ?? []).filter((f) => w.friendIds.includes(f.user.id)).map((f) => f.user);
  return { me, people: [me, ...chosen], ready: !w.friendIds.length || !!friends.data, defaultCurrency: me.defaultCurrency };
}
