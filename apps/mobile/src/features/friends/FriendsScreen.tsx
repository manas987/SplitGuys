import { userMeta } from "@repo/core";
import { useFriends } from "@repo/api-client/react";
import { router } from "expo-router";
import Search from "lucide-react-native/icons/search";
import UserPlus from "lucide-react-native/icons/user-plus";
import { useState } from "react";
import { errorMessage } from "@/features/format";
import { BalanceTrail } from "@/features/shared/BalanceTrail";
import { Avatar, type CardItem, CardList, Empty, ErrorState, Header, IconButton, Input, ListRow, Loading, Screen, useColors } from "@/ui";

export function FriendsScreen() {
  const c = useColors();
  const q = useFriends();
  const [search, setSearch] = useState("");
  const list = (q.data ?? []).filter((f) => f.user.name.toLowerCase().includes(search.trim().toLowerCase()));
  const add = () => router.push("/friends/add");
  const rows: CardItem[] = q.data
    ? list.map((f) => ({ key: f.user.id, render: () => (
        <ListRow testID={`friend-row-${f.user.name}`} title={f.user.name} meta={userMeta(f.user)}
          leading={<Avatar id={f.user.id} name={f.user.name} />} onPress={() => router.push(`/friends/${f.user.id}`)}
          trailing={<BalanceTrail balances={f.balances} />} />
      ) }))
    : [];
  if (q.data && !list.length) rows.push({ key: "empty", render: () => (search.trim()
    ? <Empty text={`No friends match "${search.trim()}".`} />
    : <Empty title="No friends yet" text="Add someone by email; they don't need an account yet." action={{ testID: "friends-empty-add", label: "Add a friend", onPress: add }} />) });
  return (
    <Screen testID="friends-screen" scroll={false}>
      <CardList items={rows} refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }} header={<>
        <Header title="Friends" right={<IconButton testID="friends-add" label="Add friend" onPress={add}><UserPlus color={c.text} size={20} /></IconButton>} />
        <Input testID="friends-search" label="Search friends" hideLabel value={search} onChangeText={setSearch} placeholder="Search by name or email"
          autoCapitalize="none" style={{ borderRadius: 999 }} leading={<Search color={c.textMuted} size={18} />} />
        {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : null}
      </>} />
    </Screen>
  );
}
