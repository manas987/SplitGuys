// Offline banner + "Waiting to sync" list: writes saved on this device that the server hasn't confirmed yet.
import { type PendingWrite, useOnline, usePendingWrites } from "@repo/api-client/react";
import { View } from "react-native";
import { amountText } from "./amountFormat";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

export function OfflineBanner() {
  const c = useColors();
  if (useOnline()) return null;
  return (
    <View testID="offline-banner" accessibilityRole="alert" style={{ backgroundColor: c.warningBg, borderRadius: radius.md, padding: 12 }}>
      <Text>You're offline. Showing saved data; new expenses sync when you're back.</Text>
    </View>
  );
}

export function PendingWritesView({ writes }: { writes: PendingWrite[] }) {
  const c = useColors();
  if (!writes.length) return null;
  return (
    <View testID="pending-writes" style={{ gap: 6 }}>
      <Text variant="caption" color="textMuted">Waiting to sync</Text>
      <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: c.border, borderRadius: radius.md }}>
        {writes.map((w) => (
          <View key={w.key} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
            <Text numberOfLines={1} style={{ flex: 1 }}>{w.description}</Text>
            {w.amountMinor && w.currencyCode ? <Text color="textMuted">{amountText(w.amountMinor, w.currencyCode)}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

export const PendingWrites = ({ only }: { only?: { groupId?: string; friendId?: string } }) => (
  <PendingWritesView writes={usePendingWrites(only)} />
);
