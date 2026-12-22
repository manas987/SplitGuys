import type { ReactNode } from "react";
import { FlatList, RefreshControl, View, type ViewStyle } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { radius, space, useColors } from "./theme";

export type CardItem = { key: string; render: () => ReactNode };

// A virtualized list that looks like rows inside one <Card>: each row is a card slice (top/bottom
// slices get the border and rounded corners). The screen's header scrolls with it. Use inside
// <Screen scroll={false}>. Rows render lazily (FlatList), so long lists stay fast.
export function CardList({ items, header, refresh, testID }: {
  items: CardItem[];
  header: ReactNode;
  refresh?: { refreshing: boolean; onRefresh: () => void };
  testID?: string;
}) {
  const c = useColors();
  const slice = (first: boolean, last: boolean): ViewStyle => ({
    backgroundColor: c.surface, borderColor: c.border, borderLeftWidth: 1, borderRightWidth: 1, overflow: "hidden",
    borderTopWidth: first ? 1 : 0, borderBottomWidth: last ? 1 : 0,
    borderTopLeftRadius: first ? radius.lg : 0, borderTopRightRadius: first ? radius.lg : 0,
    borderBottomLeftRadius: last ? radius.lg : 0, borderBottomRightRadius: last ? radius.lg : 0,
  });
  return (
    <FlatList
      testID={testID}
      data={items}
      keyExtractor={(i) => i.key}
      // First rows slide in one after another; later ones (scrolled to) just appear.
      renderItem={({ item, index }) => <Animated.View entering={index < 10 ? FadeInDown.delay(index * 45).springify().damping(16) : undefined} style={slice(index === 0, index === items.length - 1)}>{item.render()}</Animated.View>}
      ListHeaderComponent={<View style={{ gap: space.lg, paddingBottom: items.length ? space.lg : 0 }}>{header}</View>}
      contentContainerStyle={{ paddingBottom: 120 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refresh ? <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} /> : undefined}
    />
  );
}
