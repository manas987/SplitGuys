import type { Money } from "@repo/api-client";
import { nonZero } from "@repo/core";
import { router } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { BalanceTrail } from "@/features/shared/BalanceTrail";
import { Avatar, ListRow, Text, useColors, usePullRefresh } from "@/ui";
import { radius } from "@/ui/theme";

export type HomeRow = { id: string; name: string; balances: Money[]; square?: boolean; testID: string; href: string };

/** One titled card on Home. Shrinks to its rows; when space runs out, the list scrolls inside the card. */
const ROW = 65; // ListRow minHeight + separator

export function HomeSection({ id, title, rows, empty, refetch }: {
  id: "groups" | "friends";
  title: string;
  rows: HomeRow[];
  empty: { text: string; href: string };
  refetch: () => Promise<unknown>;
}) {
  const pull = usePullRefresh(refetch); // per section: only the pulled card spins
  const c = useColors();
  const [showSettled, setShowSettled] = useState(false);
  const open = rows.filter((r) => nonZero(r.balances).length);
  const settled = rows.filter((r) => !nonZero(r.balances).length);
  const shown = showSettled ? [...open, ...settled] : open;
  const Chevron = showSettled ? ChevronUp : ChevronDown;
  const line = { borderTopWidth: 1, borderColor: c.border };

  const footer = !rows.length ? (
    <Pressable testID={`home-empty-${id}`} accessibilityRole="button" onPress={() => router.push(empty.href as never)} style={{ padding: 16 }}>
      <Text color="textMuted">{empty.text}</Text>
    </Pressable>
  ) : (
    <>
      {!open.length ? <Text color="textMuted" style={{ padding: 16 }}>You're all settled up.</Text> : null}
      {settled.length ? (
        <Pressable testID={`home-settled-toggle-${id}`} accessibilityRole="button" onPress={() => setShowSettled(!showSettled)}
          style={[{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, minHeight: 48 }, shown.length || !open.length ? line : null]}>
          <Text variant="caption" color="textMuted" style={{ fontWeight: "600" }}>{showSettled ? "Hide" : "Show"} {settled.length} settled</Text>
          <Chevron color={c.textMuted} size={16} />
        </Pressable>
      ) : null}
    </>
  );

  return (
    <Animated.View entering={FadeInDown.delay(id === "groups" ? 80 : 160).springify().damping(16)} style={{ flexShrink: 1, gap: 8 }}>
      <Text variant="micro" color="textMuted">{title}</Text>
      {/* Yoga shrinks both sections by content height, so a long list crushed a short one (hunt #91): each keeps up
          to 3 rows (plus its footer) and scrolls inside its card beyond that. */}
      <View style={{ flexShrink: 1, minHeight: Math.min(shown.length, 3) * ROW + (open.length && !settled.length ? 0 : 48), backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" }}>
        <FlatList testID={`home-${id}-list`} style={{ flexGrow: 0 }} data={shown} keyExtractor={(r) => r.id}
          ItemSeparatorComponent={() => <View style={line} />} ListFooterComponent={footer} nestedScrollEnabled
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} />}
          renderItem={({ item: r }) => (
            <ListRow testID={r.testID} title={r.name} leading={<Avatar id={r.id} name={r.name} square={r.square} />}
              trailing={<BalanceTrail balances={r.balances} />} onPress={() => router.push(r.href as never)} />
          )} />
      </View>
    </Animated.View>
  );
}
