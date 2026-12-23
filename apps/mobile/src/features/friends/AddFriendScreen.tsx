import { useAddFriend } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@/features/format";
import { Button, Header, Input, Screen, toast } from "@/ui";

export function AddFriendScreen() {
  const back = useLocalSearchParams<{ back?: string }>().back === "1";
  const add = useAddFriend();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const save = () =>
    add.mutate({ email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) }, {
      onSuccess: (f) => { toast(`${f.user.name} added`); if (back) router.back(); else router.replace(`/friends/${f.user.id}`); }, // ?back=1: from the expense form (hunt #25)
    });
  return (
    <Screen testID="friend-add-screen"
      footer={<Button testID="friend-add-submit" label="Add friend" onPress={save} disabled={!email.trim()} loading={add.isPending} />}>
      <Header title="Add friend" />
      <Input testID="friend-email" label="Email" value={email} onChangeText={(v) => { setEmail(v); if (add.error) add.reset(); }} maxLength={254} autoCapitalize="none" keyboardType="email-address" autoFocus
        error={add.error ? errorMessage(add.error)! : undefined} />
      <Input testID="friend-name" label="Name" hint="If they're new, we'll email them an invite." value={name} onChangeText={setName} maxLength={100} />
    </Screen>
  );
}
