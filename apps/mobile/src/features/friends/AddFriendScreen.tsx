import { useAddFriend } from "@repo/api-client/react";
import { router } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@/features/format";
import { Button, Header, Input, Screen, toast } from "@/ui";

export function AddFriendScreen() {
  const add = useAddFriend();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const save = () =>
    add.mutate({ email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) }, {
      onSuccess: (f) => { toast(`${f.user.name} added`); router.replace(`/friends/${f.user.id}`); },
    });
  return (
    <Screen testID="friend-add-screen"
      footer={<Button testID="friend-add-submit" label="Add friend" onPress={save} disabled={!email.trim()} loading={add.isPending} />}>
      <Header title="Add friend" />
      <Input testID="friend-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoFocus
        error={add.error ? errorMessage(add.error)! : undefined} />
      <Input testID="friend-name" label="Name" hint="Needed if they aren't on Splitwise yet; we'll send an invite." value={name} onChangeText={setName} />
    </Screen>
  );
}
