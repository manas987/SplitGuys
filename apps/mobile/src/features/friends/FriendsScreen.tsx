import { useFriends } from "@repo/api-client/react";
import { router } from "expo-router";
import { useState } from "react";
import { balanceWords, errorMessage, nonZero } from "@/features/format";
import { Avatar, Button, Card, Empty, ErrorState, Header, Input, ListRow, Loading, Screen, Text } from "@/ui";

export function FriendsScreen() {
  const q = useFriends();
  const [search, setSearch] = useState("");
  const list = (q.data ?? []).filter((f) => `${f.user.name} ${f.user.email}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <Screen testID="friends-screen">
      <Header title="Friends" />
      <Input testID="friends-search" label="Search" value={search} onChangeText={setSearch} placeholder="Name or email" autoCapitalize="none" />
      <Button testID="friends-add" label="Invite friend" variant="secondary" onPress={() => router.push("/friends/add")} />
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <Card>
          {list.map((f) => {
            const nz = nonZero(f.balances);
            return (
              <ListRow key={f.user.id} testID={`friend-row-${f.user.name}`} title={f.user.name} meta={f.user.email}
                leading={<Avatar id={f.user.id} name={f.user.name} />} onPress={() => router.push(`/friends/${f.user.id}`)}
                trailing={nz[0] ? <Text variant="caption" color={BigInt(nz[0].amountMinor) > 0n ? "owed" : "owe"}>{balanceWords(nz[0])}</Text> : <Text variant="caption" color="settled">settled up</Text>} />
            );
          })}
          {!list.length ? <Empty text="No friends yet." /> : null}
        </Card>
      )}
    </Screen>
  );
}
