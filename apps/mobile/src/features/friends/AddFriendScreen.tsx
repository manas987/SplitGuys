import { useAddFriend } from "@repo/api-client/react";
import { router } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@/features/format";
import { Button, Header, Input, Screen, Text } from "@/ui";

export function AddFriendScreen() {
  const add = useAddFriend();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const save = () =>
    add.mutate({ email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) }, { onSuccess: (f) => router.replace(`/friends/${f.user.id}`) });
  return (
    <Screen testID="friend-add-screen">
      <Header title="Invite friend" />
      <Input testID="friend-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoFocus />
      <Input testID="friend-name" label="Name (needed if they aren't on Splitwise yet)" value={name} onChangeText={setName} />
      {add.error ? <Text testID="friend-add-error" color="danger">{errorMessage(add.error)}</Text> : null}
      <Button testID="friend-add-submit" label="Add friend" onPress={save} disabled={!email.trim()} loading={add.isPending} />
    </Screen>
  );
}
