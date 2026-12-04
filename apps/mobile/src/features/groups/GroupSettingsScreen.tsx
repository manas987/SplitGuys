import { useAddMember, useDeleteGroup, useFriends, useGroup, useMe, useRemoveMember, useRestoreGroup } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Avatar, Button, Card, Chip, Header, Input, ListRow, Loading, Screen, Text } from "@/ui";

export function GroupSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe().data?.id;
  const g = useGroup(id);
  const friends = useFriends();
  const add = useAddMember();
  const remove = useRemoveMember();
  const del = useDeleteGroup();
  const restore = useRestoreGroup();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  if (!g.data) return <Loading />;
  const group = g.data;
  const memberIds = new Set(group.members.map((m) => m.id));
  const candidates = (friends.data ?? []).filter((f) => !memberIds.has(f.user.id));
  const err = add.error ?? remove.error ?? del.error ?? restore.error;
  const addEmail = () =>
    add.mutate({ groupId: id, input: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) } }, {
      onSuccess: () => { setEmail(""); setName(""); },
    });

  return (
    <Screen testID="group-settings-screen">
      <Header title={`${group.name} settings`} />
      <Text variant="micro" color="textMuted">Members</Text>
      <Card>
        {group.members.map((m) => (
          <ListRow key={m.id} testID={`group-settings-member-${m.name}`} title={m.id === me ? `${m.name} (you)` : m.name}
            meta={m.status === "invited" ? `${m.email} · invited` : m.email} leading={<Avatar id={m.id} name={m.name} size={36} />} />
        ))}
      </Card>
      {candidates.length ? (
        <>
          <Text variant="micro" color="textMuted">Add a friend</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {candidates.map((f) => (
              <Chip key={f.user.id} testID={`group-add-friend-${f.user.name}`} label={`+ ${f.user.name}`}
                onPress={() => add.mutate({ groupId: id, input: { userId: f.user.id } })} />
            ))}
          </View>
        </>
      ) : null}
      <Text variant="micro" color="textMuted">Add by email</Text>
      <Input testID="group-add-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input testID="group-add-name" label="Name (if they're new)" value={name} onChangeText={setName} />
      <Button testID="group-add-submit" label="Add member" variant="secondary" onPress={addEmail} disabled={!email.trim()} loading={add.isPending} />
      {err ? <Text testID="group-settings-error" color="danger">{errorMessage(err)}</Text> : null}
      <Button testID="group-leave" label="Leave group" variant="ghost"
        onPress={() => me && remove.mutate({ groupId: id, userId: me }, { onSuccess: () => router.replace("/groups") })} />
      {group.deletedAt ? (
        <Button testID="group-restore" label="Restore group" variant="secondary" onPress={() => restore.mutate(id)} />
      ) : (
        <Button testID="group-delete" label="Delete group" variant="danger" onPress={() => del.mutate(id, { onSuccess: () => router.replace("/groups") })} />
      )}
    </Screen>
  );
}
