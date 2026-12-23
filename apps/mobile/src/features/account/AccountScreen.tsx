import { useLogout, useMe, usePendingWrites, useUpdateMe } from "@repo/api-client/react";
import { CURRENCIES } from "@repo/core";
import Constants from "expo-constants";
import { router } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Linking, View } from "react-native";
import { CurrencySheet } from "@/features/expenses/PickerSheets";
import { errorMessage } from "@/features/format";
import { useAuth } from "@/state/AuthProvider";
import { getScheme, type Scheme, setScheme as saveScheme } from "@/state/theme";
import { env } from "@/env";
import { haptic, Avatar, Button, Card, Input, ListRow, Screen, Segmented, Text, toast, useColors, useConfirm } from "@/ui";

export function AccountScreen() {
  const c = useColors();
  const { signOut } = useAuth();
  const me = useMe();
  const update = useUpdateMe();
  const logout = useLogout();
  const waiting = usePendingWrites().length;
  const [confirm, ask] = useConfirm();
  const [name, setName] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [scheme, setScheme] = useState<Scheme>(getScheme);
  const u = me.data;
  const cur = CURRENCIES.find((x) => x.code === u?.defaultCurrency);
  // Server logout is best effort and never waited on: offline it would queue and the user stay signed in.
  const out = () => ask({ title: "Sign out?", confirmLabel: "Sign out",
    message: waiting ? `${waiting} change${waiting > 1 ? "s haven't" : " hasn't"} synced yet and will be lost.` : "You'll get a new code by email to sign back in.",
    // Give the server a moment to end the session (the request needs the token), then sign out regardless.
    onConfirm: () => void Promise.race([logout.mutateAsync().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]).then(() => signOut()) });
  const saveName = () => {
    const n = name?.trim();
    if (u && n && n !== u.name && !update.isPending) update.mutate({ name: n }, { onSuccess: () => { setName(null); haptic.success(); toast("Name updated"); } });
  };
  const pickScheme = (s: Scheme) => { setScheme(s); saveScheme(s); };

  return (
    <Screen testID="account-screen">
      <Text variant="title1">Your <Text variant="title1" color="textFaint">account</Text></Text>
      {u ? (
        <>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Avatar id={u.id} name={u.name} size={88} />
            <Text variant="title2" testID="account-name">{u.name}</Text>
            <Text color="textMuted" testID="account-email">{u.email}</Text>
          </View>
          <Input testID="account-name-input" label="Name" value={name ?? u.name} onChangeText={setName} onSubmitEditing={saveName} returnKeyType="done"
            trailing={name !== null && name.trim() && name.trim() !== u.name
              ? <Button testID="account-name-save" label="Save" size="sm" onPress={saveName} loading={update.isPending} /> : null} />
          <Card>
            <ListRow testID="account-currency" title="Default currency" meta={cur ? `${cur.symbol.trim()} ${cur.code}` : u.defaultCurrency}
              trailing={<ChevronRight color={c.textMuted} size={18} />} onPress={() => setCurrencyOpen(true)} />
            <ListRow testID="account-all-expenses" title="All expenses" meta="Every expense across groups and friends"
              trailing={<ChevronRight color={c.textMuted} size={18} />} onPress={() => router.push("/expenses")} />
            <ListRow testID="account-spending" title="My spending" meta="Where your money goes, by month, category and group"
              trailing={<ChevronRight color={c.textMuted} size={18} />} onPress={() => router.push("/spending")} />
            <ListRow testID="account-import" title="Import from Splitwise" trailing={<ChevronRight color={c.textMuted} size={18} />}
              onPress={() => router.push("/import")} />
            {/* Play requires the policy reachable in the app (hunt #80). */}
            <ListRow testID="account-privacy" title="Privacy policy" trailing={<ChevronRight color={c.textMuted} size={18} />}
              onPress={() => void Linking.openURL(`${env.EXPO_PUBLIC_API_URL}/privacy`)} />
          </Card>
          <Text variant="micro" color="textMuted">Appearance</Text>
          <Segmented testID="account-theme" value={scheme} onChange={pickScheme}
            options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          {update.error ? <Text color="danger">{errorMessage(update.error)}</Text> : null}
          <CurrencySheet visible={currencyOpen} onClose={() => setCurrencyOpen(false)} value={u.defaultCurrency}
            onChange={(defaultCurrency) => update.mutate({ defaultCurrency }, { onSuccess: () => toast(`Default currency: ${defaultCurrency}`) })} />
        </>
      ) : null}
      <Button testID="account-signout" label="Sign out" variant="secondary" onPress={out} loading={logout.isPending} />
      {u ? <Button testID="account-delete" label="Delete account" variant="danger" onPress={() => router.push("/account/delete")} /> : null}
      <Text variant="caption" color="textMuted" style={{ textAlign: "center" }}>SplitGuys {Constants.expoConfig?.version ?? ""}</Text>
      {confirm}
    </Screen>
  );
}
