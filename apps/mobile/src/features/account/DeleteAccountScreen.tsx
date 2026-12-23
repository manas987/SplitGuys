import { isApiError, NetworkError } from "@repo/api-client";
import { useAuthStart, useDeleteAccount, useMe } from "@repo/api-client/react";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useAuth } from "@/state/AuthProvider";
import { Button, Card, Header, Input, Screen, Text, useConfirm } from "@/ui";
import { DELETED_NOTICE, deleteAccountError } from "./deleteAccount";

const CONSEQUENCES = [
  "You leave all your groups and friend lists.",
  "In shared history your name shows as \"Deleted user\". Expenses stay so others' balances stay correct.",
  "Your name and email are removed. This can't be undone.",
  "You must be settled up with everyone first.",
];

export function DeleteAccountScreen() {
  const { signOut } = useAuth();
  const del = useDeleteAccount();
  const [confirm, ask] = useConfirm();
  const send = useAuthStart();
  const [email] = useState(useMe().data?.email); // read once: the cache is cleared on success
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false); // stays true while a resend is in flight
  const err = deleteAccountError(del.error ?? send.error);

  // Sessions are revoked server-side; signOut clears the local token and cache and routes to login with the notice.
  // mutateAsync: mutate's callbacks are dropped if the user goes back meanwhile, which skipped the sign-out (hunt #93).
  const lost = useRef(false);
  const run = () => void del.mutateAsync({ code }).then(() => signOut(DELETED_NOTICE), (e) => {
    if (isApiError(e, "INVALID_CODE")) setCode("");
    // A lost response, then 401: the deletion went through and revoked this session. Full sign-out, cache gone.
    if (isApiError(e, "UNAUTHENTICATED") && lost.current) void signOut(DELETED_NOTICE);
    lost.current = e instanceof NetworkError;
  });
  const submit = () => code.length === 6 && !del.isPending && ask({
    title: "Delete your account?", message: "This is permanent. You can't undo it.", confirmLabel: "Delete", onConfirm: run,
  });

  return (
    <Screen testID="delete-screen"
      footer={<Button testID="delete-submit" label="Delete my account" variant="danger" onPress={submit} disabled={code.length !== 6} loading={del.isPending} />}>
      <Header title="Delete account" testID="delete-back" />
      <Card>
        <View style={{ padding: 16, gap: 10 }}>
          {CONSEQUENCES.map((t) => <View key={t} style={{ flexDirection: "row", gap: 8 }}><Text>•</Text><Text style={{ flex: 1 }}>{t}</Text></View>)}
        </View>
      </Card>
      {err.unsettled ? (
        <View testID="delete-unsettled" style={{ gap: 8 }}>
          <Text color="danger">{err.unsettled}</Text>
          <Button testID="delete-see-balances" label="See balances" variant="secondary" onPress={() => router.dismissTo("/")} /* back to the tabs, not a second copy (hunt #99) */ />
        </View>
      ) : null}
      {!sent ? (
        <Button testID="delete-send-code" label="Email me a confirmation code" variant="secondary" loading={send.isPending}
          disabled={!email} onPress={() => email && send.mutate({ email }, { onSuccess: () => setSent(true) })} />
      ) : (
        <Input testID="delete-code" label="Code" hint={`Sent to ${email}. It expires in 10 minutes.`} value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code"
          error={err.code} onSubmitEditing={submit} />
      )}
      {sent ? (
        <Button testID="delete-resend" label="Send a new code" variant="ghost" size="sm" loading={send.isPending}
          onPress={() => email && send.mutate({ email }, { onSuccess: () => setCode("") })} />
      ) : null}
      {err.form ? <Text testID="delete-error" color="danger">{err.form}</Text> : null}
      {confirm}
    </Screen>
  );
}
