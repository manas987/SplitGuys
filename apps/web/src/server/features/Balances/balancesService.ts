import { totals } from "@repo/core";
import type { Balances } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { balancesWith, listFriends } from "../Friends/friendsService";
import { listGroups } from "../Groups/groupsService";
import { money } from "../shared/ledger";
import { publicUsers } from "../shared/users";

/** Per currency, never converted. `friends` = my friends ∪ anyone I have a non-zero balance with. */
export async function getBalances(db: Db, me: string): Promise<Balances> {
  const bal = await balancesWith(db, me); // once: totals and friend rows come from the same ledger read
  const [friends, groups] = await Promise.all([listFriends(db, me, bal), listGroups(db, me)]);
  const known = new Set(friends.map((f) => f.user.id));
  const others = await publicUsers(db, [...bal.keys()].filter((id) => !known.has(id)));
  const all = [...friends, ...others.map((user) => ({ user, balances: (bal.get(user.id) ?? []).map(money) }))].sort(
    // Collation-style order like the friends list's ORDER BY name ("bob" next to "Bob"), not code points (hunt #10).
    (a, b) => a.user.name.localeCompare(b.user.name) || (a.user.id < b.user.id ? -1 : 1),
  );
  return {
    totals: totals(bal).map((t) => ({
      currencyCode: t.currencyCode,
      owedToMeMinor: String(t.owedToMeMinor),
      iOweMinor: String(t.iOweMinor),
      netMinor: String(t.netMinor),
    })),
    friends: all,
    groups: groups.map((g) => ({ groupId: g.id, name: g.name, balances: g.myBalances })),
  };
}
