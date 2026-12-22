import type { Balances } from "@repo/api-client";
import { combineTotals, ratesLabel, type Rates } from "@repo/core";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { Amount, Halftone, Text, radius, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";

/** Balance hero: a tinted card (owe/owed/settled) with a soft glow, a halftone landscape, the net in display type
 *  and two stat tiles. Several currencies fold into one ≈ total when rates are known; otherwise one block each. */
export function HomeHero({ totals, to, rates, ratesAt }: { totals: Balances["totals"]; to?: string; rates?: Rates; ratesAt?: string }) {
  const c = useColors();
  const all = totals.filter((t) => t.netMinor !== "0" || t.iOweMinor !== "0" || t.owedToMeMinor !== "0");
  const combined = to && rates ? combineTotals(all, to, rates) : null;
  const open = combined ? [combined] : all;
  const net = open.length === 1 ? BigInt(open[0]!.netMinor) : 0n;
  const tone = open.length !== 1 || net === 0n ? "settled" : net > 0n ? "owed" : "owe";
  const bg = tone === "owed" ? c.owedBg : tone === "owe" ? c.oweBg : c.bgSubtle;

  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.card, { backgroundColor: bg }]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="glow" cx="85%" cy="0%" r="75%">
            <Stop offset="0" stopColor={c.surface} stopOpacity={0.9} />
            <Stop offset="1" stopColor={c.surface} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#glow)" />
      </Svg>
      <View style={styles.halftone} pointerEvents="none"><Halftone height={70} opacity={0.12} color={c[tone]} /></View>

      <Text variant="micro" color="textMuted">Total balance</Text>
      {open.length ? open.map((t, i) => {
        const v = BigInt(t.netMinor);
        const words = v > 0n ? ["you are", "owed"] : v < 0n ? ["you", "owe"] : t.iOweMinor !== "0" ? ["even", "overall"] : ["all", "settled"];
        // Several currencies with no combined total: one line each, so the lists below stay on screen (hunt #88).
        if (open.length > 1)
          return (
            <View key={t.currencyCode} testID={`home-total-${t.currencyCode}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text variant="title3" color="textMuted" style={{ flex: 1 }}>{t.currencyCode} · {words[0]} <Text variant="title3" color={v > 0n ? "owed" : v < 0n ? "owe" : "settled"}>{words[1]}</Text></Text>
              <Text testID={i === 0 ? "home-balance" : undefined} variant="title2" style={{ fontVariant: ["tabular-nums"] }}>{amountText(t.netMinor, t.currencyCode)}</Text>
            </View>
          );
        return (
          <View key={t.currencyCode} testID={`home-total-${t.currencyCode}`} style={{ gap: 2 }}>
            <Text variant="title3" color="textMuted">
              {open.length > 1 ? `${t.currencyCode} · ` : ""}{words[0]} <Text variant="title3" color={tone}>{words[1]}</Text>
            </Text>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              {combined ? <Text variant="title1" color="textMuted">≈</Text> : null}
              <Amount testID={i === 0 ? "home-balance" : undefined} minor={t.netMinor} currencyCode={t.currencyCode} variant="money" />
            </View>
            {t.iOweMinor !== "0" || t.owedToMeMinor !== "0" ? (
              <View style={styles.tiles}>
                <Tile label="You owe" value={amountText(t.iOweMinor, t.currencyCode)} />
                <Tile label="Owed to you" value={amountText(t.owedToMeMinor, t.currencyCode)} />
              </View>
            ) : null}
            {combined ? <Text variant="caption" color="textFaint">Converted from {all.map((x) => x.currencyCode).join(", ")} at {ratesLabel(ratesAt)}</Text> : null}
          </View>
        );
      }) : (
        <Text variant="display" testID="home-balance">All <Text variant="display" color="textFaint">settled</Text></Text>
      )}
    </Animated.View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={[styles.tile, { backgroundColor: c.surface }]}>
      <Text variant="caption" color="textMuted">{label}</Text>
      <Text variant="title3" style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, padding: 20, gap: 12, overflow: "hidden" },
  halftone: { position: "absolute", left: 0, right: 0, bottom: 0 },
  tiles: { flexDirection: "row", gap: 8, marginTop: 10 },
  tile: { flex: 1, borderRadius: radius.lg - 6, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
});
