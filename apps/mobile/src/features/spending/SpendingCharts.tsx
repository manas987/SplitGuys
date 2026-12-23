// Single-hue charts for Spending (plain Views, no chart lib): ranked bars and monthly columns.
// One series each, so no legend; names and values are text, the bar only shows size.
import { chartMonths, formatMoney, monthLabel, MONTHS, todayIso } from "@repo/core";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text, radius, useColors } from "@/ui";

const pct = (v: bigint, max: bigint) => (max > 0n ? Math.max(2, Number((v * 1000n) / max) / 10) : 0);
const share = (v: bigint, total: bigint) => (total > 0n ? Math.round(Number((v * 1000n) / total) / 10) : 0);

export function RankedBars({ items, currency, total, testID }: {
  items: { key: string; label: string; leading?: ReactNode; minor: bigint }[]; currency: string; total: bigint; testID: string;
}) {
  const c = useColors();
  const max = items[0]?.minor ?? 0n;
  return (
    <View testID={testID} style={{ gap: 14 }}>
      {items.map((i) => (
        <View key={i.key} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {i.leading}
            <Text numberOfLines={1} style={{ flex: 1 }}>{i.label}</Text>
            <Text variant="bodyStrong">{formatMoney(i.minor, currency)}</Text>
            <Text variant="caption" color="textMuted" style={{ width: 36, textAlign: "right" }}>{share(i.minor, total)}%</Text>
          </View>
          <View style={{ height: 8, borderRadius: radius.full, backgroundColor: c.bgSubtle }}>
            <View style={{ height: 8, borderRadius: radius.full, backgroundColor: c.accent, width: `${pct(i.minor, max)}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const monthName = (ym: string, long = false) => (long ? monthLabel(ym) : MONTHS[Number(ym.slice(5, 7)) - 1]!);

/** Last 6 months as columns; tap one for its value (the busiest is picked to start). */
export function MonthBars({ months, currency }: { months: { month: string; minor: bigint }[]; currency: string }) {
  const c = useColors();
  const shown = chartMonths(months, todayIso(), 6);
  const max = shown.reduce((m, x) => (x.minor > m ? x.minor : m), 0n);
  const [picked, setPicked] = useState<number | null>(null);
  // New data (another filter): drop the old pick, its index may point past the new bars.
  const [seen, setSeen] = useState(months);
  if (seen !== months) { setSeen(months); setPicked(null); }
  const at = picked !== null && picked < shown.length ? picked : shown.findIndex((x) => x.minor === max);
  const sel = shown[at];
  return (
    <View testID="spending-months" style={{ gap: 12 }}>
      <Text color="textMuted">
        {sel ? <><Text variant="bodyStrong">{formatMoney(sel.minor, currency)}</Text> in {monthName(sel.month, true)}</> : null}
      </Text>
      <View style={{ height: 140, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {shown.map((m, i) => (
          <Pressable key={m.month} accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={`${monthName(m.month, true)}: ${formatMoney(m.minor, currency)}`}
            onPress={() => setPicked(i)} style={{ flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" }}>
            <View style={{
              width: "100%", maxWidth: 36, borderTopLeftRadius: 4, borderTopRightRadius: 4,
              height: m.minor > 0n ? `${pct(m.minor, max)}%` : 2, backgroundColor: m.minor > 0n ? c.accent : c.border, opacity: i === at ? 1 : 0.45,
            }} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderColor: c.border, paddingTop: 6 }}>
        {shown.map((m, i) => (
          <Text key={m.month} variant="caption" color={i === at ? "text" : "textMuted"} style={{ flex: 1, textAlign: "center" }}>{monthName(m.month)}</Text>
        ))}
      </View>
    </View>
  );
}
