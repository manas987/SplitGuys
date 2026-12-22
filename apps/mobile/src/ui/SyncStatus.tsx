// Offline banner + "Waiting to sync" list: writes saved on this device that the server hasn't confirmed yet.
import { dismissWrite, type PendingWrite, useOnline, usePendingWrites } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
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

type Props = { writes: PendingWrite[]; online?: boolean; onDismiss?: (key: number) => void };

export function PendingWritesView({ writes, online = false, onDismiss }: Props) {
  const c = useColors();
  if (!writes.length) return null;
  return (
    <View testID="pending-writes" style={{ gap: 6 }}>
      <Text variant="caption" color="textMuted">{writes.every((w) => w.failed) ? "Couldn't save" : online ? "Saving…" : "Waiting to sync"}</Text>
      <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: c.border, borderRadius: radius.md }}>
        {writes.map((w) => (
          <View key={w.key} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1}>{w.description}</Text>
              {w.failed ? <Text variant="caption" color="owe">Couldn't save: {w.failed}</Text> : null}
            </View>
            {w.amountMinor && w.currencyCode ? <Text color="textMuted">{amountText(w.amountMinor, w.currencyCode)}</Text> : null}
            {w.failed && onDismiss ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} onPress={() => onDismiss(w.key)}>
                <Text color="textMuted">✕</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

export function PendingWrites({ only }: { only?: { groupId?: string; friendId?: string } }) {
  const qc = useQueryClient();
  // Adds, edits and deletes show in place in the lists; this lists queued comments and anything the server
  // refused for good (with the reason and Dismiss), which no longer shows in the lists.
  const writes = usePendingWrites(only).filter((w) => w.kind === "comment" || w.final);
  return <PendingWritesView writes={writes} online={useOnline()} onDismiss={(k) => dismissWrite(qc, k)} />;
}
