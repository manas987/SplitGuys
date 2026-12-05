import { useFriends } from "@repo/api-client/react";
import { router } from "expo-router";
import Search from "lucide-react-native/icons/search";
import UserPlus from "lucide-react-native/icons/user-plus";
import { useState } from "react";
import { errorMessage } from "@/features/format";
import { BalanceTrail } from "@/features/shared/BalanceTrail";
import { Avatar, Card, Empty, ErrorState, Header, IconButton, Input, ListRow, Loading, Screen, useColors } from "@/ui";

export function FriendsScreen() {
  const c = useColors();
  const q = useFriends();
  const [search, setSearch] = useState("");
  const list = (q.data ?? []).filter((f) => `${f.user.name} ${f.user.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const add = () => router.push("/friends/add");
  return (
    <Screen testID="friends-screen" refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }}>
      <Header title="Friends" right={<IconButton testID="friends-add" label="Add friend" onPress={add}><UserPlus color={c.text} size={20} /></IconButton>} />
      <Input testID="friends-search" label="Search friends" hideLabel value={search} onChangeText={setSearch} placeholder="Search by name or email"
        autoCapitalize="none" style={{ borderRadius: 999 }} leading={<Search color={c.textMuted} size={18} />} />
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <Card>
          {list.map((f) => (
            <ListRow key={f.user.id} testID={`friend-row-${f.user.name}`} title={f.user.name}
              meta={f.user.status === "invited" ? `${f.user.email} · invited` : f.user.email}
              leading={<Avatar id={f.user.id} name={f.user.name} />} onPress={() => router.push(`/friends/${f.user.id}`)}
              trailing={<BalanceTrail balances={f.balances} />} />
          ))}
          {!list.length ? (search.trim()
            ? <Empty text={`No friends match "${search.trim()}".`} />
            : <Empty art title="No friends yet" text="Add someone by email; they don't need an account yet." action={{ testID: "friends-empty-add", label: "Add a friend", onPress: add }} />) : null}
        </Card>
      )}
    </Screen>
  );
}
