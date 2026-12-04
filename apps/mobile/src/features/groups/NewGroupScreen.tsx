import { useCreateGroup, useFriends } from "@repo/api-client/react";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Button, Chip, Header, Input, Screen, Text } from "@/ui";

const TYPES = ["home", "trip", "couple", "other"] as const;

export function NewGroupScreen() {
  const friends = useFriends();
  const create = useCreateGroup();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("trip");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const toggle = (id: string) => setMemberIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const save = () =>
    create.mutate({ name: name.trim(), type, memberIds }, { onSuccess: (g) => router.replace(`/groups/${g.id}`) });

  return (
    <Screen testID="group-new-screen">
      <Header title="New group" />
      <Input testID="group-name" label="Group name" value={name} onChangeText={setName} placeholder="Goa trip" autoFocus />
      <Text variant="caption" color="textMuted">Type</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {TYPES.map((t) => <Chip key={t} testID={`group-type-${t}`} label={t[0]!.toUpperCase() + t.slice(1)} selected={type === t} onPress={() => setType(t)} />)}
      </View>
      <Text variant="caption" color="textMuted">Members (you can add more by email later)</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(friends.data ?? []).map((f) => (
          <Chip key={f.user.id} testID={`group-member-${f.user.name}`} label={f.user.name} selected={memberIds.includes(f.user.id)} onPress={() => toggle(f.user.id)} />
        ))}
        {friends.data && !friends.data.length ? <Text color="textMuted">No friends yet.</Text> : null}
      </View>
      {create.error ? <Text testID="group-new-error" color="danger">{errorMessage(create.error)}</Text> : null}
      <Button testID="group-create" label="Create group" onPress={save} disabled={!name.trim()} loading={create.isPending} />
    </Screen>
  );
}
