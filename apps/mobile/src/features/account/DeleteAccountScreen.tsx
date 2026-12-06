import { isApiError } from "@repo/api-client";
import { useDeleteAccount } from "@repo/api-client/react";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAuth } from "@/state/AuthProvider";
import { Button, Card, Header, Input, Screen, Text, useConfirm } from "@/ui";
import { DELETED_NOTICE, deleteAccountError } from "./deleteAccount";

const CONSEQUENCES = [
  "You leave all your groups and friend lists.",
  "In shared history your name shows as \"Deleted user\". Expenses stay so others' balances stay correct.",
  "Your email, name and receipts are removed. This can't be undone.",
  "You must be settled up with everyone first.",
];

export function DeleteAccountScreen() {
  const { signOut } = useAuth();
  const del = useDeleteAccount();
  const [confirm, ask] = useConfirm();
  const [password, setPassword] = useState("");
  const err = deleteAccountError(del.error);

  // Sessions are revoked server-side; signOut clears the local token and routes to login with the notice.
  const run = () => del.mutate({ password }, {
    onSuccess: () => void signOut(DELETED_NOTICE),
    onError: (e) => { if (isApiError(e, "INVALID_CREDENTIALS")) setPassword(""); },
  });
  const submit = () => password && ask({
    title: "Delete your account?", message: "This is permanent. You can't undo it.", confirmLabel: "Delete", onConfirm: run,
  });

  return (
    <Screen testID="delete-screen"
      footer={<Button testID="delete-submit" label="Delete my account" variant="danger" onPress={submit} disabled={!password} loading={del.isPending} />}>
      <Header title="Delete account" testID="delete-back" />
      <Card>
        <View style={{ padding: 16, gap: 10 }}>
          {CONSEQUENCES.map((t) => <Text key={t}>• {t}</Text>)}
        </View>
      </Card>
      {err.unsettled ? (
        <View testID="delete-unsettled" style={{ gap: 8 }}>
          <Text color="danger">{err.unsettled}</Text>
          <Button testID="delete-see-balances" label="See balances" variant="secondary" onPress={() => router.replace("/")} />
        </View>
      ) : null}
      <Input testID="delete-password" label="Password" hint="Enter your password to confirm." value={password} onChangeText={setPassword}
        secureTextEntry autoComplete="current-password" error={err.password} onSubmitEditing={submit} />
      {err.form ? <Text testID="delete-error" color="danger">{err.form}</Text> : null}
      {confirm}
    </Screen>
  );
}
