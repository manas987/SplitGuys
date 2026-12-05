import { useCreateGroup, useFriends, useMe } from "@repo/api-client/react";
import { router } from "expo-router";
import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Avatar, Button, Chip, Header, Input, Screen, Text, toast, useColors } from "@/ui";

const TYPES = ["home", "trip", "couple", "other"] as const;

export function NewGroupScreen() {
  const c = useColors();
  const me = useMe().data;
  const friends = useFriends();
  const create = useCreateGroup();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("trip");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const toggle = (id: string) => setMemberIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const save = () =>
    create.mutate({ name: name.trim(), type, memberIds }, { onSuccess: (g) => { toast(`${g.name} created`); router.replace(`/groups/${g.id}`); } });

  return (
    <Screen testID="group-new-screen"
      footer={<Button testID="group-create" label="Create group" onPress={save} disabled={!name.trim()} loading={create.isPending} />}>
      <Header title="New group" />
      <Input testID="group-name" label="Group name" value={name} onChangeText={setName} placeholder="e.g. Goa trip" autoFocus />
      <Text variant="caption" color="textMuted">Type</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {TYPES.map((t) => <Chip key={t} testID={`group-type-${t}`} label={t[0]!.toUpperCase() + t.slice(1)} selected={type === t} onPress={() => setType(t)} />)}
      </View>
      <Text variant="caption" color="textMuted">Members (you can add more by email later)</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {me ? <Chip testID="group-member-you" label="You" selected icon={<Avatar id={me.id} name={me.name} size={20} />} /> : null}
        {(friends.data ?? []).map((f) => {
          const on = memberIds.includes(f.user.id);
          return (
            <Chip key={f.user.id} testID={`group-member-${f.user.name}`} label={f.user.name} selected={on} onPress={() => toggle(f.user.id)}
              icon={on ? <Check color={c.onInk} size={16} /> : <Avatar id={f.user.id} name={f.user.name} size={20} />} />
          );
        })}
        {friends.data && !friends.data.length ? <Text color="textMuted">No friends yet.</Text> : null}
      </View>
      {create.error ? <Text testID="group-new-error" color="danger">{errorMessage(create.error)}</Text> : null}
    </Screen>
  );
}
