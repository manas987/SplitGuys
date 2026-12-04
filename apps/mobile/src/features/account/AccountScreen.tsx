import { useLogout, useMe, useUpdateMe } from "@repo/api-client/react";
import { CURRENCIES } from "@repo/core";
import { useState } from "react";
import { View } from "react-native";
import { CurrencySheet } from "@/features/expenses/PickerSheets";
import { errorMessage } from "@/features/format";
import { useAuth } from "@/state/AuthProvider";
import { Avatar, Button, Card, Input, ListRow, Screen, Text } from "@/ui";

export function AccountScreen() {
  const { signOut } = useAuth();
  const me = useMe();
  const update = useUpdateMe();
  const logout = useLogout();
  const [name, setName] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const u = me.data;
  const cur = CURRENCIES.find((c) => c.code === u?.defaultCurrency);
  // Server logout is best effort; the local token is cleared either way.
  const out = () => logout.mutate(undefined, { onSettled: () => void signOut() });

  return (
    <Screen testID="account-screen">
      <Text variant="title1">Account</Text>
      {u ? (
        <>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Avatar id={u.id} name={u.name} size={88} />
            <Text variant="title2" testID="account-name">{u.name}</Text>
            <Text color="textMuted" testID="account-email">{u.email}</Text>
          </View>
          <Input testID="account-name-input" label="Name" value={name ?? u.name} onChangeText={setName} />
          {name !== null && name.trim() && name.trim() !== u.name ? (
            <Button testID="account-name-save" label="Save name" variant="secondary" loading={update.isPending}
              onPress={() => update.mutate({ name: name.trim() }, { onSuccess: () => setName(null) })} />
          ) : null}
          <Card>
            <ListRow testID="account-currency" title="Default currency" meta={cur ? `${cur.symbol} ${cur.code}` : u.defaultCurrency} onPress={() => setCurrencyOpen(true)} />
          </Card>
          {update.error ? <Text color="danger">{errorMessage(update.error)}</Text> : null}
          <CurrencySheet visible={currencyOpen} onClose={() => setCurrencyOpen(false)} value={u.defaultCurrency}
            onChange={(defaultCurrency) => update.mutate({ defaultCurrency })} />
        </>
      ) : null}
      <Button testID="account-signout" label="Sign out" variant="danger" onPress={out} loading={logout.isPending} />
    </Screen>
  );
}
